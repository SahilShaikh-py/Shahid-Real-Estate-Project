import { db } from "@/db";
import { activities, leads, members, properties, settings } from "@/db/schema";
import { and, asc, desc, eq, gte, ne } from "drizzle-orm";
import { getBusiness, linkClientForLead, nextOwner } from "./business";
import { DAY, due, matches, money, type Lead } from "./model";
import { ensureWorkspace } from "./workspace";

export const graphVersion = () => process.env.META_GRAPH_VERSION || "v23.0";
export async function sendWhatsApp(
  lead: Lead,
  body: string,
  kind = "outbound",
  dedupe?: string,
  template?: string,
) {
  const [record] = await db
    .insert(activities)
    .values({
      leadId: lead.id,
      kind,
      body,
      status: "Preparing",
      externalId: dedupe,
    })
    .onConflictDoNothing()
    .returning();
  if (!record) return "Already processed";
  let status = "Draft";
  const withinSession =
    !!lead.lastInboundAt && Date.now() - Date.parse(lead.lastInboundAt) < DAY;
  if (
    !lead.demo &&
    lead.phone &&
    (lead.consent || withinSession) &&
    process.env.WHATSAPP_TOKEN &&
    process.env.WHATSAPP_PHONE_ID &&
    (withinSession || template)
  ) {
    try {
      const message = withinSession
        ? { type: "text", text: { body } }
        : {
            type: "template",
            template: {
              name: template,
              language: {
                code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en_US",
              },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: lead.name.split(" ")[0] }],
                },
              ],
            },
          };
      const res = await fetch(
        `https://graph.facebook.com/${graphVersion()}/${process.env.WHATSAPP_PHONE_ID}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: lead.phone.replace(/\D/g, ""),
            ...message,
          }),
          signal: AbortSignal.timeout(15000),
        },
      );
      status = res.ok ? "Sent" : "Failed";
    } catch {
      status = "Failed";
    }
  }
  await db
    .update(activities)
    .set({ status })
    .where(eq(activities.id, record.id));
  if (status === "Sent")
    await db
      .update(leads)
      .set({ lastContactAt: new Date().toISOString() })
      .where(eq(leads.id, lead.id));
  return status;
}
export async function receiveReply(
  lead: Lead,
  body: string,
  externalId: string,
) {
  const [saved] = await db
    .insert(activities)
    .values({
      leadId: lead.id,
      kind: "inbound",
      body,
      externalId,
      status: "Received",
    })
    .onConflictDoNothing()
    .returning();
  if (!saved) return "Already processed";
  const [prefs] = await db.select().from(settings).limit(1);
  const stamp = new Date().toISOString();
  if (/^(stop|unsubscribe|opt out)\b/i.test(body.trim())) {
    await db
      .update(leads)
      .set({ consent: false, lastInboundAt: stamp })
      .where(eq(leads.id, lead.id));
    await db.insert(activities).values({
      leadId: lead.id,
      kind: "event",
      body: "Contact opted out. Automated follow-ups are disabled for this lead.",
    });
    return "Opt-out saved";
  }
  const updates: Partial<Lead> = {
    lastInboundAt: stamp,
    unread: true,
    lastFollowupAt: null,
  };
  if (/^(yes|start|opt in)\b/i.test(body.trim())) updates.consent = true;
  if (!prefs.qualify) {
    await db.update(leads).set(updates).where(eq(leads.id, lead.id));
    return "Reply recorded";
  }
  const catalog = await db.select().from(properties);
  const budget = body.match(
    /(?:₹\s*|rs\.?\s*|inr\s*)?(\d+(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|l\b)/i,
  );
  const rawBudget = body.match(/(?:budget[\s:₹]*(?:is\s+)?|₹\s*)([\d,]{5,})/i);
  if (budget)
    updates.budget = Math.min(
      2000000000,
      Math.round(Number(budget[1]) * (/^c/i.test(budget[2]) ? 1e7 : 1e5)),
    );
  else if (rawBudget)
    updates.budget = Math.min(
      2000000000,
      Number(rawBudget[1].replaceAll(",", "")),
    );
  const area = body.match(/([\d,]+)\s*(?:sq\.?\s*ft|square feet|sqft)/i);
  if (area)
    updates.area = Math.min(1000000, Number(area[1].replaceAll(",", "")));
  const rooms = body.match(/(\d+)\s*(?:bhk|bed(?:room)?s?)/i);
  if (rooms) updates.beds = Math.min(30, Number(rooms[1]));
  const place = [...new Set(catalog.flatMap((p) => [p.location, p.city]))].find(
    (p) => body.toLowerCase().includes(p.toLowerCase()),
  );
  const namedPlace = body.match(
    /(?:location\s*:\s*|located in\s+|looking in\s+)([A-Za-z][A-Za-z\s-]{1,45})(?:[,.!\n]|$)/i,
  );
  if (place || namedPlace) updates.location = place || namedPlace![1].trim();
  const profile = { ...lead, ...updates };
  if (
    profile.budget &&
    profile.location &&
    profile.beds &&
    lead.stage === "New"
  )
    updates.stage = "Interested";
  const [updated] = await db
    .update(leads)
    .set(updates)
    .where(eq(leads.id, lead.id))
    .returning();
  let response = "";
  if (!updated.budget)
    response = `Thanks, ${lead.name.split(" ")[0]}! What budget do you have in mind? For example, ₹90 lakh or ₹1.5 crore.`;
  else if (!updated.location)
    response = `Got it — ${money(updated.budget)}. Which neighborhood would you prefer? Reply with “Location: Whitefield”, for example.`;
  else if (!updated.beds)
    response = `How many bedrooms do you need in ${updated.location}? You can also add a minimum area, like “3 BHK, 1500 sqft”.`;
  else if (prefs.matching) {
    const found = matches(updated, catalog).slice(0, 3);
    response = found.length
      ? `Here are homes that match your requirements:\n\n${found.map((p, i) => `${i + 1}. ${p.name} — ${money(p.price)}\n${p.beds} BHK · ${p.area.toLocaleString()} sq ft · ${p.location}`).join("\n\n")}\n\nWhich home would you like to visit? Your advisor can arrange a convenient time.`
      : "Your requirements are saved. We don’t have an exact match right now; your advisor will help you explore alternatives.";
  } else
    response =
      "Your property requirements are saved. Your advisor will be in touch with the next steps.";
  return sendWhatsApp(updated, response, "outbound", `reply:${externalId}`);
}
export async function followupLead(lead: Lead, manual = false) {
  const [prefs] = await db.select().from(settings).limit(1);
  if (!prefs.followup && !manual) return "Paused";
  if (!due(lead, prefs.followupDays)) return "Not due";
  const anchor = Math.max(
    Date.parse(lead.lastContactAt || lead.createdAt),
    Date.parse(lead.lastInboundAt || lead.createdAt),
  );
  const status = await sendWhatsApp(
    lead,
    prefs.followupText.replaceAll("{name}", lead.name.split(" ")[0]),
    "followup",
    `followup:${lead.id}:${anchor}`,
    process.env.WHATSAPP_FOLLOWUP_TEMPLATE,
  );
  if (status !== "Failed")
    await db
      .update(leads)
      .set({ lastFollowupAt: new Date().toISOString() })
      .where(eq(leads.id, lead.id));
  return status;
}
export async function runFollowups() {
  await ensureWorkspace();
  const [prefs] = await db.select().from(settings).limit(1);
  if (!prefs.followup) return { processed: 0 };
  const candidates = await db
    .select()
    .from(leads)
    .where(
      and(
        eq(leads.consent, true),
        eq(leads.demo, false),
        ne(leads.stage, "Deal closed"),
      ),
    );
  let processed = 0;
  for (const lead of candidates
    .filter((l) => due(l, prefs.followupDays))
    .slice(0, 40)) {
    await followupLead(lead);
    processed++;
  }
  return { processed };
}
export async function capture(input: {
  name: string;
  email?: string;
  phone?: string;
  source: string;
  externalId: string;
  memberId?: number;
  consent?: boolean;
  demo?: boolean;
  location?: string;
  budget?: number;
  beds?: number;
  area?: number;
}) {
  await ensureWorkspace();
  const profile = await getBusiness();
  const owner = input.memberId
    ? (
        await db
          .select()
          .from(members)
          .where(eq(members.id, input.memberId))
          .limit(1)
      )[0]
    : await nextOwner(input.location || "");
  const [placeholder] = await db
    .select({ id: members.id })
    .from(members)
    .orderBy(asc(members.id))
    .limit(1);
  const memberId = owner?.id || placeholder?.id;
  if (!memberId) return null;
  const phone = (input.phone || "").replace(/[^+\d]/g, "").slice(0, 20);
  const email = (input.email || "").slice(0, 250);
  const master = await linkClientForLead({
    name: input.name,
    email,
    phone,
    source: input.source,
    consent: input.consent,
    ownerId: owner?.id ?? memberId,
    location: input.location,
    budget: input.budget,
    beds: input.beds,
    area: input.area,
    demo: input.demo,
  });
  // A repeat enquiry from the same person must not open a second pipeline card.
  if (master?.id) {
    const [open] = await db
      .select()
      .from(leads)
      .where(and(eq(leads.clientId, master.id), ne(leads.stage, "Deal closed"), gte(leads.createdAt, new Date(Date.now() - 30 * DAY).toISOString())))
      .orderBy(desc(leads.createdAt))
      .limit(1);
    if (open) {
      const stamp = new Date().toISOString();
      const [dup] = await db
        .select({ id: activities.id })
        .from(activities)
        .where(and(eq(activities.leadId, open.id), eq(activities.externalId, `repeat:${input.externalId}`)))
        .limit(1);
      if (!dup) {
        await db.update(leads).set({ unread: true, lastInboundAt: stamp }).where(eq(leads.id, open.id));
        await db.insert(activities).values({
          leadId: open.id,
          kind: "event",
          externalId: `repeat:${input.externalId}`,
          body: `Repeat enquiry from ${input.source}. Merged into this lead instead of creating a duplicate.`,
        });
      }
      return null;
    }
  }
  const [lead] = await db
    .insert(leads)
    .values({
      ...input,
      name: input.name.slice(0, 120),
      email,
      phone,
      memberId,
      clientId: master?.id ?? null,
      consent: input.consent === true,
    })
    .onConflictDoNothing()
    .returning();
  if (!lead) return null;
  await db.insert(activities).values({
    leadId: lead.id,
    kind: "event",
    body: `Lead captured from ${input.source}. Matched to master client #${master?.id ?? "new"}.`,
  });
  const [prefs] = await db.select().from(settings).limit(1);
  if (prefs.qualify && lead.consent && lead.phone)
    await sendWhatsApp(
      lead,
      (
        profile?.whatsappWelcome ||
        `Hi {name}, thanks for your property enquiry at ${profile?.name || "our agency"}! What budget, preferred location, and home size do you have in mind?`
      ).replaceAll("{name}", lead.name.split(" ")[0]),
      "outbound",
      `welcome:${lead.id}`,
      process.env.WHATSAPP_WELCOME_TEMPLATE,
    );
  return lead;
}
