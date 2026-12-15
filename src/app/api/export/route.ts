import { db } from "@/db";
import { clients, leads, members, permissions } from "@/db/schema";
import { resolveViewer } from "@/lib/access";
import { money } from "@/lib/model";
import { adminPermission, defaultPermission } from "@/lib/permissions";
import { desc, eq } from "drizzle-orm";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
const csv = (rows: (string | number)[][]) =>
  rows
    .map((r) =>
      r.map((c) => `"${String(c ?? "").replaceAll('"', '""')}"`).join(","),
    )
    .join("\r\n");

export async function GET(req: NextRequest) {
  const viewer = await resolveViewer(req.cookies);
  if (viewer === null)
    return Response.json({ error: "Please sign in." }, { status: 401 });
  const [user] = await db
    .select()
    .from(members)
    .where(eq(members.id, viewer))
    .limit(1);
  if (!user)
    return Response.json({ error: "Account not found." }, { status: 403 });
  const perms =
    user.role === "Admin"
      ? adminPermission()
      : (
          await db
            .select()
            .from(permissions)
            .where(eq(permissions.role, user.role))
            .limit(1)
        )[0] || defaultPermission(user.role);
  if (!perms.exportData)
    return Response.json(
      { error: `Your ${user.role} access does not include data export.` },
      { status: 403 },
    );
  const type =
    req.nextUrl.searchParams.get("type") === "leads" ? "leads" : "clients";
  const stamp = new Date().toISOString().slice(0, 10);
  let rows: (string | number)[][];
  if (type === "leads") {
    const data = await db
      .select()
      .from(leads)
      .where(user.role === "Admin" ? undefined : eq(leads.memberId, user.id))
      .orderBy(desc(leads.createdAt));
    rows = [
      [
        "Lead",
        "Phone",
        "Email",
        "Source",
        "Stage",
        "Budget (INR)",
        "Location",
        "Beds",
        "Created",
      ],
      ...data.map((l) => [
        l.name,
        l.phone,
        l.email,
        l.source,
        l.stage,
        l.budget,
        l.location,
        l.beds,
        l.createdAt,
      ]),
    ];
  } else {
    const data = await db
      .select()
      .from(clients)
      .where(perms.viewAllClients ? undefined : eq(clients.ownerId, user.id))
      .orderBy(desc(clients.updatedAt));
    const roster = await db
      .select({ id: members.id, name: members.name })
      .from(members);
    rows = [
      [
        "Client",
        "Type",
        "Status",
        "Phone",
        "Email",
        "Company",
        "Owner",
        "Budget",
        "Location",
        "Beds",
        "Area (sqft)",
        "Tags",
        "Score",
        "Consent",
        "Updated",
      ],
      ...data.map((c) => [
        c.name,
        c.clientType,
        c.status,
        c.phone,
        c.email,
        c.company,
        roster.find((m) => m.id === c.ownerId)?.name || "Unassigned",
        money(c.budget),
        c.location,
        c.beds,
        c.area,
        c.tags,
        c.score,
        c.consent ? "Yes" : "No",
        c.updatedAt,
      ]),
    ];
  }
  return new Response("\ufeff" + csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="estateflow-${type}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
