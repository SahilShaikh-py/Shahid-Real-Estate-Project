import { db } from "@/db";
import {
  business,
  clients,
  integrations,
  members,
  settings,
} from "@/db/schema";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";

export const ASSIGNMENT_STRATEGIES = [
  "Round robin",
  "Location match",
  "Manual queue",
] as const;
export const CLIENT_TYPES = ["Buyer", "Investor", "Tenant", "Seller"] as const;
export const CLIENT_STATUS = ["Active", "Nurturing", "Archived"] as const;

export async function getBusiness() {
  const [row] = await db
    .select()
    .from(business)
    .where(eq(business.id, 1))
    .limit(1);
  return row;
}
export function businessCompletion(b: Awaited<ReturnType<typeof getBusiness>>) {
  if (!b) return 0;
  const checks = [
    b.name,
    b.legalName,
    b.phone,
    b.whatsapp,
    b.email,
    b.address,
    b.city,
    b.serviceAreas,
    b.primaryFocus,
    b.hours,
    b.about,
  ];
  const done = checks.filter((v) => String(v || "").trim().length > 1).length;
  return Math.round((done / checks.length) * 100);
}
export function whatsappConfigFrom(b: {
  name: string;
  city: string;
  serviceAreas: string;
  primaryFocus: string;
  followupDays?: number;
}) {
  const areas = b.serviceAreas
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  const areaText =
    areas.length > 1
      ? `${areas.slice(0, -1).join(", ")} or ${areas.at(-1)}`
      : areas[0] || b.city || "your preferred area";
  return {
    welcome: `Hi {name}! Thank you for contacting ${b.name}. To help find the right ${b.primaryFocus.toLowerCase()}, could you share your budget, preferred area (${areaText}), and required bedrooms?`,
    followup: `Hi {name}, ${b.name} here. Are you still exploring homes in ${b.city || "the city"}? Reply with your ideal area or budget and we’ll shortlist matching properties for you.`,
  };
}
export function enrichedBusiness(
  b: NonNullable<Awaited<ReturnType<typeof getBusiness>>>,
) {
  return { ...b, completion: businessCompletion(b) };
}
export async function applyWhatsAppFromProfile(
  profile: Omit<typeof business.$inferInsert, "id">,
  actorName: string,
) {
  const existing = await getBusiness();
  const verifyToken =
    existing?.whatsappVerifyToken || randomBytes(18).toString("hex");
  const copy = whatsappConfigFrom({
    name: profile.name || "our team",
    city: profile.city || "",
    serviceAreas: profile.serviceAreas || "",
    primaryFocus: profile.primaryFocus || "home",
  });
  const credentialsReady = !!(
    process.env.WHATSAPP_TOKEN &&
    process.env.WHATSAPP_PHONE_ID &&
    process.env.META_APP_SECRET &&
    process.env.META_VERIFY_TOKEN
  );
  const [saved] = await db
    .insert(business)
    .values({
      ...profile,
      id: 1,
      whatsappVerifyToken: verifyToken,
      whatsappWelcome: copy.welcome,
      whatsappFollowup: copy.followup,
      whatsappStatus: credentialsReady ? "Connected" : "Auto-configured",
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: business.id,
      set: {
        ...profile,
        whatsappVerifyToken: verifyToken,
        whatsappWelcome: copy.welcome,
        whatsappFollowup: copy.followup,
        whatsappStatus: credentialsReady ? "Connected" : "Auto-configured",
        updatedAt: new Date().toISOString(),
      },
    })
    .returning();
  const status = credentialsReady ? "Connected" : "Ready for credentials";
  for (const [source, detail] of [
    [
      "WhatsApp",
      `Auto-applied from ${saved.name}'s business profile. Qualification, matching and follow-up enabled.`,
    ],
    [
      "Meta Ads",
      `Page and verify token configured for ${saved.name}. Add the Meta app credentials to receive live leads.`,
    ],
  ] as const) {
    await db
      .insert(integrations)
      .values({
        source,
        status,
        detail,
        verifyToken,
        updatedAt: new Date().toISOString(),
      })
      .onConflictDoUpdate({
        target: integrations.source,
        set: {
          status,
          detail,
          verifyToken,
          updatedAt: new Date().toISOString(),
        },
      });
  }
  await db
    .update(settings)
    .set({
      name: saved.name,
      followup: true,
      qualify: true,
      matching: true,
      followupText: copy.followup,
    })
    .where(eq(settings.id, 1));
  return {
    business: saved,
    verifyToken,
    credentialsReady,
    welcome: copy.welcome,
    followup: copy.followup,
  };
}
export async function linkClientForLead(input: {
  name: string;
  email?: string;
  phone?: string;
  source?: string;
  consent?: boolean;
  ownerId?: number | null;
  location?: string;
  budget?: number;
  beds?: number;
  area?: number;
  color?: string;
  demo?: boolean;
}) {
  const phone = (input.phone || "").replace(/[^+\d]/g, "");
  const email = (input.email || "").trim().toLowerCase();
  const matches: (typeof clients.$inferSelect)[] = [];
  if (phone)
    matches.push(
      ...(await db
        .select()
        .from(clients)
        .where(eq(clients.phone, phone))
        .limit(1)),
    );
  if (!matches.length && email)
    matches.push(
      ...(await db
        .select()
        .from(clients)
        .where(eq(clients.email, email))
        .limit(1)),
    );
  const found = matches[0];
  if (found) {
    const [updated] = await db
      .update(clients)
      .set({
        name: found.name || input.name,
        email: found.email || email,
        phone: found.phone || phone,
        consent: found.consent || !!input.consent,
        budget: found.budget || Math.max(0, Number(input.budget) || 0),
        location: found.location || input.location || "",
        beds: found.beds || Math.max(0, Number(input.beds) || 0),
        area: found.area || Math.max(0, Number(input.area) || 0),
        lastContactAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(clients.id, found.id))
      .returning();
    return updated;
  }
  const [created] = await db
    .insert(clients)
    .values({
      name: input.name.slice(0, 120),
      email: email.slice(0, 250),
      phone: phone.slice(0, 20),
      source: input.source || "Manual",
      ownerId: input.ownerId ?? null,
      createdById: input.ownerId ?? null,
      consent: !!input.consent,
      location: input.location || "",
      budget: Math.max(0, Number(input.budget) || 0),
      beds: Math.max(0, Number(input.beds) || 0),
      area: Math.max(0, Number(input.area) || 0),
      color: input.color || "sage",
      demo: !!input.demo,
      score: 52,
      lastContactAt: new Date().toISOString(),
    })
    .returning();
  return created;
}

export async function assignableTeam(location = "") {
  const roster = await db
    .select()
    .from(members)
    .where(and(eq(members.active, true), ne(members.role, "")));
  const advisors = roster.filter((m) => m.role !== "Admin");
  if (!advisors.length) return roster.slice(0, 1);
  const b = await getBusiness();
  if (b?.assignmentStrategy === "Manual queue") return [];
  if (b?.assignmentStrategy === "Location match" && location) {
    const local = advisors.filter((m) =>
      m.serviceAreas.toLowerCase().includes(location.toLowerCase()),
    );
    if (local.length) return local;
  }
  const load = await db.execute(
    sql`select member_id, count(*)::int as total from crm_leads where stage != 'Deal closed' group by member_id`,
  );
  const counts = new Map(
    (load.rows as { member_id: number; total: number }[]).map((r) => [
      r.member_id,
      Number(r.total),
    ]),
  );
  return [...advisors].sort(
    (a, b) => (counts.get(a.id) || 0) - (counts.get(b.id) || 0) || a.id - b.id,
  );
}
export async function nextOwner(location = "") {
  const b = await getBusiness();
  const team = await assignableTeam(location);
  if (!b?.autoAssign && b) {
    const [admin] = await db
      .select()
      .from(members)
      .where(eq(members.role, "Admin"))
      .orderBy(asc(members.id))
      .limit(1);
    return admin;
  }
  return (
    team[0] ||
    (await db.select().from(members).orderBy(asc(members.id)).limit(1))[0]
  );
}
