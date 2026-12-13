import { db } from "@/db";
import { leads } from "@/db/schema";
import { capture, graphVersion, receiveReply } from "@/lib/automation";
import { ensureWorkspace } from "@/lib/workspace";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ source: string }> };
const same = (a: string | null | undefined, b: string | undefined) =>
  !!a &&
  !!b &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
export async function GET(req: NextRequest, ctx: RouteContext) {
  const { source } = await ctx.params;
  const q = req.nextUrl.searchParams;
  if (
    ["meta", "whatsapp"].includes(source) &&
    q.get("hub.mode") === "subscribe" &&
    same(q.get("hub.verify_token"), process.env.META_VERIFY_TOKEN)
  )
    return new Response(q.get("hub.challenge") || "");
  return Response.json(
    { error: "Webhook verification failed." },
    { status: 403 },
  );
}
export async function POST(req: NextRequest, ctx: RouteContext) {
  const { source } = await ctx.params;
  const raw = await req.text();
  if (raw.length > 256000)
    return Response.json({ error: "Payload too large" }, { status: 413 });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const deny = () =>
    Response.json(
      { error: "Invalid or unconfigured webhook credentials" },
      { status: 401 },
    );
  try {
    if (source === "google") {
      if (!same(body.google_key, process.env.GOOGLE_LEAD_KEY)) return deny();
      if (!body.lead_id || !Array.isArray(body.user_column_data))
        return Response.json(
          { error: "Missing lead details" },
          { status: 400 },
        );
      const fields = Object.fromEntries(
        body.user_column_data.map(
          (x: { column_id: string; string_value: string }) => [
            x.column_id,
            x.string_value,
          ],
        ),
      );
      await capture({
        name:
          fields.FULL_NAME ||
          [fields.FIRST_NAME, fields.LAST_NAME].filter(Boolean).join(" ") ||
          "Google Ads enquiry",
        phone: fields.PHONE_NUMBER,
        email: fields.EMAIL,
        source: "Google Ads",
        externalId: `google:${body.lead_id}`,
        demo: body.is_test === true,
        consent: fields.WHATSAPP_OPT_IN === "true",
      });
    } else if (["meta", "whatsapp"].includes(source)) {
      if (
        !process.env.META_APP_SECRET ||
        !same(
          req.headers.get("x-hub-signature-256"),
          `sha256=${createHmac("sha256", process.env.META_APP_SECRET).update(raw).digest("hex")}`,
        )
      )
        return deny();
      for (const entry of body.entry || [])
        for (const change of entry.changes || []) {
          if (source === "meta" && change.field === "leadgen") {
            const id = String(change.value.leadgen_id);
            if (!/^\d+$/.test(id) || !process.env.META_ACCESS_TOKEN)
              return Response.json(
                { error: "Lead retrieval is not configured" },
                { status: 503 },
              );
            const res = await fetch(
              `https://graph.facebook.com/${graphVersion()}/${id}?fields=field_data`,
              {
                headers: {
                  Authorization: `Bearer ${process.env.META_ACCESS_TOKEN}`,
                },
                signal: AbortSignal.timeout(15000),
              },
            );
            if (!res.ok)
              return Response.json(
                { error: "Meta lead retrieval unavailable" },
                { status: 502 },
              );
            const data = await res.json();
            const f = Object.fromEntries(
              (data.field_data || []).map(
                (x: { name: string; values: string[] }) => [
                  x.name,
                  x.values[0],
                ],
              ),
            );
            await capture({
              name:
                f.full_name ||
                [f.first_name, f.last_name].filter(Boolean).join(" ") ||
                "Meta enquiry",
              email: f.email,
              phone: f.phone_number,
              source: "Meta Ads",
              externalId: `meta:${id}`,
              consent: f.whatsapp_opt_in === "yes",
            });
          }
          if (source === "whatsapp" && change.field === "messages") {
            await ensureWorkspace();
            for (const msg of change.value.messages || []) {
              if (!msg.text?.body || !/^\d{6,16}$/.test(msg.from)) continue;
              const phone = `+${msg.from}`;
              let [lead] = await db
                .select()
                .from(leads)
                .where(eq(leads.phone, phone))
                .limit(1);
              if (!lead)
                lead = (await capture({
                  name:
                    change.value.contacts?.find(
                      (c: { wa_id: string }) => c.wa_id === msg.from,
                    )?.profile?.name || "WhatsApp enquiry",
                  phone,
                  source: msg.referral ? "Meta Ads" : "WhatsApp",
                  externalId: `whatsapp:${phone}`,
                }))!;
              if (!lead)
                [lead] = await db
                  .select()
                  .from(leads)
                  .where(eq(leads.phone, phone))
                  .limit(1);
              if (lead)
                await receiveReply(
                  lead,
                  String(msg.text.body).slice(0, 5000),
                  `wa:${msg.id}`,
                );
            }
          }
        }
    } else if (["website", "portal"].includes(source)) {
      if (
        !same(
          req.headers.get("authorization"),
          process.env.LEAD_WEBHOOK_SECRET
            ? `Bearer ${process.env.LEAD_WEBHOOK_SECRET}`
            : undefined,
        )
      )
        return deny();
      if (
        typeof body.name !== "string" ||
        !body.name.trim() ||
        (!body.phone && !body.email)
      )
        return Response.json(
          { error: "A name and phone number or email are required" },
          { status: 400 },
        );
      await capture({
        name: body.name.trim(),
        email: String(body.email || ""),
        phone: String(body.phone || ""),
        location: String(body.location || "").slice(0, 100),
        budget: Math.max(
          0,
          Math.min(2000000000, Math.floor(Number(body.budget) || 0)),
        ),
        source: source === "website" ? "Website" : "Property portal",
        externalId: `${source}:${String(body.id || randomUUID()).slice(0, 200)}`,
        consent: body.whatsapp_opt_in === true,
      });
    } else return Response.json({ error: "Unknown source" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    console.error(
      "Incoming lead processing failed",
      error instanceof Error ? error.name : "Error",
    );
    return Response.json(
      { error: "Could not process the incoming lead. Retry later." },
      { status: 503 },
    );
  }
}
