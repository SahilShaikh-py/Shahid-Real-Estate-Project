import { db } from "@/db";
import {
  activities,
  audit,
  business,
  clients,
  leads,
  lenders,
  loanApplications,
  loanDocuments,
  members,
  permissions,
  properties,
  settings,
  visits,
} from "@/db/schema";
import { privateAccessEnabled, resolveViewer } from "@/lib/access";
import {
  capture,
  followupLead,
  receiveReply,
  sendWhatsApp,
} from "@/lib/automation";
import { COLORS, SOURCES, STAGES, money } from "@/lib/model";
import {
  adminPermission,
  defaultPermission,
  PERMISSION_KEYS,
  ROLES,
  type Permission,
} from "@/lib/permissions";
import {
  applyWhatsAppFromProfile,
  ASSIGNMENT_STRATEGIES,
  CLIENT_STATUS,
  CLIENT_TYPES,
  linkClientForLead,
} from "@/lib/business";
import { ensureWorkspace, getMember, loadWorkspace } from "@/lib/workspace";
import { and, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { DOC_STATUSES, emiFor, evaluateLender, formatRate, LENDER_TYPES, LOAN_DOC_CHECKLIST, LOAN_EMPLOYMENT, LOAN_STATUSES, matchLenders, principalFor } from "@/lib/loans";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

export const dynamic = "force-dynamic";
const text = (v: unknown, max = 5000) =>
  String(v ?? "")
    .trim()
    .slice(0, max);
const num = (v: unknown, max = 2000000000) =>
  Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
function demand(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export async function GET(req: NextRequest) {
  const id = await resolveViewer(req.cookies);
  if (id === null)
    return NextResponse.json(
      { error: "Please sign in to your private workspace." },
      { status: 401 },
    );
  return NextResponse.json(await loadWorkspace(id), {
    headers: { "Cache-Control": "no-store" },
  });
}
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    new URL(origin).host !== req.headers.get("host") &&
    new URL(origin).host !== req.headers.get("x-forwarded-host")
  )
    return NextResponse.json(
      { error: "This request must originate from your workspace." },
      { status: 403 },
    );
  try {
    const viewer = await resolveViewer(req.cookies);
    if (viewer === null)
      return NextResponse.json(
        { error: "Your session expired. Sign in again." },
        { status: 401 },
      );
    const { action, payload: p = {} } = await req.json();
    if (action === "view.switch" && privateAccessEnabled())
      return NextResponse.json(
        { error: "Live workspace accounts cannot switch identities." },
        { status: 403 },
      );
    await ensureWorkspace();
    const user = await getMember(viewer);
    const admin = user.role === "Admin";
    let id: number | undefined;
    let message = "Changes saved";
    let viewId = user.id;
    let perms: Permission = admin ? adminPermission() : defaultPermission(user.role);
    if (!admin) {
      const [stored] = await db.select().from(permissions).where(eq(permissions.role, user.role)).limit(1);
      if (stored) perms = stored;
    }
    const allow = (key: keyof Permission, what: string = String(key)) => demand(perms[key] === true, `Your ${user.role} access does not include: ${String(what)}. Ask an administrator.`);
    const log = async (actionName: string, detail: string) => {
      await db.insert(audit).values({ actorId: user.id, actorName: user.name, action: actionName, detail });
    };
    const findClient = async (value: unknown) => {
      const [client] = await db.select().from(clients).where(eq(clients.id, num(value))).limit(1);
      demand(client, "Master client not found.");
      demand(perms.viewAllClients || client.ownerId === user.id, "This client is outside your assigned book.");
      return client;
    };
    const findLoanClient = async (value: unknown) => {
      const client = await findClient(value);
      allow("manageLoans", "Manage loan applications");
      return client;
    };
    const loanFields = (input: Record<string, unknown>, existing?: typeof clients.$inferSelect) => {
      const employment = LOAN_EMPLOYMENT.includes(input.employmentType as never) ? (input.employmentType as string) : existing?.employmentType || "Salaried";
      return {
        loanRequired: input.loanRequired === true || input.loanRequired === "true",
        monthlyIncome: num(input.monthlyIncome, 100000000),
        coApplicantIncome: num(input.coApplicantIncome, 100000000),
        existingEmi: num(input.existingEmi, 100000000),
        employmentType: employment,
        creditScore: Math.max(300, Math.min(900, num(input.creditScore, 900) || existing?.creditScore || 750)),
        downPayment: num(input.downPayment),
        age: Math.max(18, Math.min(80, num(input.age, 80) || existing?.age || 32)),
        loanTenure: Math.max(12, Math.min(480, num(input.loanTenure, 480) || existing?.loanTenure || 240)),
        nri: input.nri === true || input.nri === "true",
        loanNotes: text(input.loanNotes ?? existing?.loanNotes, 1500),
      };
    };
    const ensureChecklist = async (clientId: number, applicationId: number | null = null) => {
      const existing = await db.select({ category: loanDocuments.category, applicationId: loanDocuments.applicationId }).from(loanDocuments).where(eq(loanDocuments.clientId, clientId));
      const seen = new Set(existing.filter((d) => d.applicationId === applicationId).map((d) => d.category));
      const missing = LOAN_DOC_CHECKLIST.filter((d) => !seen.has(d.category));
      if (missing.length) await db.insert(loanDocuments).values(missing.map((d) => ({ clientId, applicationId, category: d.category, name: d.name, status: "Pending" })));
    };
    const findLead = async (value: unknown) => {
      const [lead] = await db
        .select()
        .from(leads)
        .where(eq(leads.id, num(value)))
        .limit(1);
      demand(
        lead && (admin || lead.memberId === user.id),
        "Lead not available in this workspace view.",
      );
      return lead;
    };
    if (action === "view.switch") {
      const [member] = await db
        .select()
        .from(members)
        .where(eq(members.id, num(p.id)));
      demand(member, "Team member not found.");
      viewId = member.id;
      message = `${member.role} dashboard opened`;
    } else if (action === "lead.add") {
      demand(text(p.name, 120), "Enter a lead name.");
      const phone = text(p.phone, 30).replace(/[^+\d]/g, "");
      const email = text(p.email, 250);
      demand(phone || email, "Add a phone number or email address.");
      demand(
        !phone || /^\+?\d{7,16}$/.test(phone),
        "Enter a valid phone number including country code.",
      );
      demand(
        !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        "Enter a valid email address.",
      );
      const [lead] = await db
        .insert(leads)
        .values({
          name: text(p.name, 120),
          phone,
          email,
          source: [...SOURCES, "Referral", "Manual", "WhatsApp"].includes(
            p.source,
          )
            ? p.source
            : "Manual",
          memberId: admin && p.memberId ? num(p.memberId) : user.id,
          budget: num(p.budget),
          location: text(p.location, 100),
          beds: num(p.beds, 30),
          area: num(p.area, 1000000),
          consent: p.consent === true,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
        })
        .returning();
      await db
        .insert(activities)
        .values({
          leadId: lead.id,
          kind: "event",
          body: `Lead added by ${user.name}.`,
        });
      const [prefs] = await db.select().from(settings).limit(1);
      if (lead.consent && prefs.qualify && lead.phone)
        await sendWhatsApp(
          lead,
          `Hi ${lead.name.split(" ")[0]}, thank you for your enquiry! Tell us your preferred location, budget, and number of bedrooms to find your next home.`,
          "outbound",
          `welcome:${lead.id}`,
          process.env.WHATSAPP_WELCOME_TEMPLATE,
        );
      const master = await linkClientForLead({
        name: lead.name, email: lead.email, phone: lead.phone, source: lead.source,
        consent: lead.consent, ownerId: lead.memberId, location: lead.location,
        budget: lead.budget, beds: lead.beds, area: lead.area, color: lead.color,
      });
      if (master) await db.update(leads).set({ clientId: master.id }).where(eq(leads.id, lead.id));
      await log("Lead added", `${lead.name} added from ${lead.source}; master client #${master?.id ?? "new"} linked.`);
      id = lead.id;
      message = "Lead added to your inbox and linked to master clients";
    } else if (action === "lead.read") {
      const l = await findLead(p.id);
      await db.update(leads).set({ unread: false }).where(eq(leads.id, l.id));
    } else if (action === "lead.stage") {
      const l = await findLead(p.id);
      demand(STAGES.includes(p.stage), "Choose an available pipeline stage.");
      if (p.stage === "Deal closed") allow("closeDeals", "Close deals");
      await db.update(leads).set({ stage: p.stage }).where(eq(leads.id, l.id));
      await db
        .insert(activities)
        .values({
          leadId: l.id,
          kind: "event",
          body: `${user.name} moved this lead to ${p.stage}.`,
        });
      message = `Lead moved to ${p.stage}`;
    } else if (action === "lead.requirements") {
      const l = await findLead(p.id);
      await db
        .update(leads)
        .set({
          budget: num(p.budget),
          location: text(p.location, 100),
          beds: num(p.beds, 30),
          area: num(p.area, 1000000),
          consent: p.consent === true,
        })
        .where(eq(leads.id, l.id));
      await db
        .insert(activities)
        .values({
          leadId: l.id,
          kind: "event",
          body: "Property requirements updated. Inventory matches recalculated.",
        });
      message = "Requirements and matches updated";
    } else if (action === "lead.note") {
      const l = await findLead(p.id);
      demand(text(p.body), "Write a note before saving.");
      await db
        .insert(activities)
        .values({
          leadId: l.id,
          kind: p.kind === "call" ? "call" : "note",
          body: text(p.body),
        });
      if (p.kind === "call")
        await db
          .update(leads)
          .set({ lastContactAt: new Date().toISOString() })
          .where(eq(leads.id, l.id));
      message =
        p.kind === "call"
          ? "Call note saved"
          : "Note saved to the lead profile";
    } else if (action === "lead.message" || action === "lead.share") {
      allow("messageClients", "Message clients");
      const l = await findLead(p.id);
      demand(l.phone, "Add a phone number to use WhatsApp.");
      let body = text(p.body);
      if (action === "lead.share") {
        const [prop] = await db
          .select()
          .from(properties)
          .where(eq(properties.id, num(p.propertyId)));
        demand(prop?.available, "This property is not available.");
        body = `Hi ${l.name.split(" ")[0]}, take a look at ${prop.name}:\n${prop.beds} BHK · ${prop.area.toLocaleString()} sq ft · ${prop.location}, ${prop.city}\nPrice: ${money(prop.price)}\n\nWould you like to arrange a site visit?`;
      }
      demand(body, "Write a message before sending.");
      const status = await sendWhatsApp(l, body);
      message =
        status === "Sent"
          ? "WhatsApp message sent"
          : status === "Failed"
            ? "Provider rejected the message. See the activity log."
            : "WhatsApp draft saved to the lead profile";
    } else if (action === "lead.reply") {
      allow("messageClients", "Message clients");
      const l = await findLead(p.id);
      demand(l.demo, "Reply simulation is only available for sample leads.");
      demand(text(p.body), "Enter a sample reply.");
      await receiveReply(l, text(p.body), `test:${randomUUID()}`);
      message = "Sample reply processed and requirements updated";
    } else if (action === "lead.followup") {
      allow("messageClients", "Message clients");
      const l = await findLead(p.id);
      const status = await followupLead(l, true);
      message =
        status === "Draft"
          ? "Follow-up draft saved"
          : `Follow-up: ${status.toLowerCase()}`;
    } else if (action === "visit.book") {
      allow("bookVisits", "Book site visits");
      const l = await findLead(p.leadId);
      const [prop] = await db
        .select()
        .from(properties)
        .where(eq(properties.id, num(p.propertyId)));
      demand(prop?.available, "Choose an available property.");
      const date = new Date(p.scheduledAt);
      demand(
        Number.isFinite(+date) && +date > Date.now() - 60000,
        "Choose a visit time in the future.",
      );
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(851934)`);
        const day = date.toISOString();
        const conflict = await tx
          .select({ id: visits.id })
          .from(visits)
          .where(
            and(
              eq(visits.status, "Scheduled"),
              eq(visits.propertyId, prop.id),
              gte(
                visits.scheduledAt,
                new Date(+date - 29 * 60000).toISOString(),
              ),
              lt(
                visits.scheduledAt,
                new Date(+date + 30 * 60000).toISOString(),
              ),
            ),
          )
          .limit(1);
        demand(
          !conflict.length,
          "This property already has a visit in that time slot. Please choose another time.",
        );
        const [visit] = await tx
          .insert(visits)
          .values({
            leadId: l.id,
            propertyId: prop.id,
            scheduledAt: day,
            note: text(p.note, 1500),
          })
          .returning();
        id = visit.id;
        if (l.stage !== "Deal closed")
          await tx
            .update(leads)
            .set({ stage: "Site visit" })
            .where(eq(leads.id, l.id));
        await tx
          .insert(activities)
          .values({
            leadId: l.id,
            kind: "event",
            body: `Site visit booked at ${prop.name} for ${date.toLocaleString("en-US", { timeZone: "UTC" })} UTC.`,
          });
      });
      message = "Site visit booked successfully";
    } else if (action === "visit.status") {
      allow("bookVisits", "Book site visits");
      const [v] = await db
        .select()
        .from(visits)
        .where(eq(visits.id, num(p.id)));
      demand(v, "Site visit not found.");
      await findLead(v.leadId);
      demand(
        ["Completed", "Cancelled"].includes(p.status),
        "Invalid visit status.",
      );
      await db
        .update(visits)
        .set({ status: p.status })
        .where(eq(visits.id, v.id));
      await db
        .insert(activities)
        .values({
          leadId: v.leadId,
          kind: "event",
          body: `Site visit ${p.status.toLowerCase()} by ${user.name}.`,
        });
      message = `Visit ${p.status.toLowerCase()}`;
    } else if (action === "property.add") {
      allow("manageInventory", "Manage inventory");
      demand(
        text(p.name) && text(p.location) && num(p.price) && num(p.area),
        "Name, location, price, and area are required.",
      );
      await db
        .insert(properties)
        .values({
          name: text(p.name, 120),
          location: text(p.location, 100),
          city: text(p.city, 100) || "Bengaluru",
          type: ["Apartment", "Villa", "Townhouse"].includes(p.type)
            ? p.type
            : "Apartment",
          price: num(p.price),
          beds: num(p.beds, 30),
          baths: num(p.baths, 30),
          area: num(p.area, 1000000),
          image: `/images/${["palm-grove", "skyline", "cedar", "parkside", "olive", "brookfield"].includes(p.image) ? p.image : "cedar"}.jpg`,
          description: text(p.description, 1500),
        });
      message = "Property added to inventory";
    } else if (action === "member.add") {
      allow("manageTeam", "Manage team");
      demand(
        text(p.name) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(p.email)),
        "Enter a name and valid email.",
      );
      demand(
        ["Staff", "Channel Partner"].includes(p.role),
        "Choose a team role.",
      );
      const existing = await db
        .select()
        .from(members)
        .where(eq(members.email, text(p.email).toLowerCase()));
      demand(!existing.length, "A team member already uses this email.");
      await db
        .insert(members)
        .values({
          name: text(p.name, 120),
          email: text(p.email, 250).toLowerCase(),
          role: p.role,
          color: COLORS[Math.floor(Math.random() * 6)],
        });
      message = "Team member added";
    } else if (action === "settings.save") {
      allow("manageSettings", "Manage settings");
      const update: Partial<typeof settings.$inferInsert> = {};
      if (p.name !== undefined) {
        demand(text(p.name), "Enter a workspace name.");
        update.name = text(p.name, 60);
      }
      for (const key of ["qualify", "matching", "followup"] as const)
        if (typeof p[key] === "boolean") update[key] = p[key];
      if (p.followupDays !== undefined)
        update.followupDays = Math.max(1, Math.min(30, num(p.followupDays)));
      if (p.followupText !== undefined) {
        demand(text(p.followupText), "Enter a follow-up message.");
        update.followupText = text(p.followupText, 1000);
      }
      demand(Object.keys(update).length, "No settings to update.");
      await db.update(settings).set(update).where(eq(settings.id, 1));
      message = "Workspace settings saved";
    } else if (action === "integration.test") {
      allow("manageBusiness", "Manage business integrations");
      demand(
        [...SOURCES, "WhatsApp"].includes(p.source),
        "Unknown integration.",
      );
      const lead = await capture({
        name: "Jamie Taylor",
        email: "jamie.test@example.com",
        phone: "+15550109999",
        source: p.source,
        externalId: `test:${randomUUID()}`,
        demo: true,
        consent: true,
      });
      id = lead?.id;
      message = `Sample ${p.source} lead added to the inbox`;
    } else if (action === "client.add") {
      const name = text(p.name, 120);
      const phone = text(p.phone, 30).replace(/[^+\d]/g, "");
      const email = text(p.email, 250).toLowerCase();
      demand(name, "Enter the client’s name.");
      demand(phone || email, "Add a phone number or email address.");
      demand(!phone || /^\+?\d{7,16}$/.test(phone), "Enter a valid phone number including country code.");
      demand(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address.");
      const duplicateWhere = [phone ? eq(clients.phone, phone) : undefined, email ? eq(clients.email, email) : undefined].filter(Boolean);
      const duplicate = await db.select({ id: clients.id }).from(clients).where(or(...duplicateWhere)).limit(1);
      demand(!duplicate.length, "A master client already exists with that phone or email. Open their record instead.");
      let ownerId: number | null = user.id;
      if (p.ownerId !== undefined && p.ownerId !== null && p.ownerId !== "") {
        allow("assignClients", "Assign clients");
        ownerId = num(p.ownerId) || null;
      }
      const [client] = await db.insert(clients).values({
        name, phone, email,
        company: text(p.company, 120),
        clientType: CLIENT_TYPES.includes(p.clientType as never) ? (p.clientType as string) : "Buyer",
        status: "Active",
        source: text(p.source, 40) || "Manual",
        ownerId, createdById: user.id,
        budget: num(p.budget), location: text(p.location, 100),
        beds: num(p.beds, 30), area: num(p.area, 1000000),
        tags: text(p.tags, 400), notes: text(p.notes, 4000),
        consent: p.consent === true,
        score: Math.max(0, Math.min(100, num(p.score, 100))),
        ...loanFields(p),
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      }).returning();
      if (client.loanRequired) await ensureChecklist(client.id);
      const linkWhere = [phone ? eq(leads.phone, phone) : undefined, email ? eq(leads.email, email) : undefined].filter(Boolean);
      if (linkWhere.length) {
        await db.update(leads).set({ clientId: client.id }).where(or(...linkWhere));
      }
      await log("Master client created", `${client.name} added to the client directory.`);
      id = client.id;
      message = "Master client added";
    } else if (action === "client.update") {
      const client = await findClient(p.id);
      const ownerChanged = p.ownerId !== undefined && num(p.ownerId) !== (client.ownerId ?? 0);
      if (ownerChanged) allow("assignClients", "Assign clients");
      const email = text(p.email, 250).toLowerCase();
      const phone = text(p.phone, 30).replace(/[^+\d]/g, "");
      demand(text(p.name, 120), "Enter the client’s name.");
      demand(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address.");
      await db.update(clients).set({
        name: text(p.name, 120), email, phone: phone || client.phone,
        company: text(p.company, 120),
        clientType: CLIENT_TYPES.includes(p.clientType as never) ? (p.clientType as string) : client.clientType,
        status: CLIENT_STATUS.includes(p.status as never) ? (p.status as string) : client.status,
        budget: num(p.budget), location: text(p.location, 100),
        beds: num(p.beds, 30), area: num(p.area, 1000000),
        tags: text(p.tags, 400), notes: text(p.notes, 4000),
        consent: p.consent === true,
        score: Math.max(0, Math.min(100, num(p.score, 100))),
        ...loanFields(p, client),
        ownerId: ownerChanged ? (num(p.ownerId) || null) : client.ownerId,
        updatedAt: new Date().toISOString(),
      }).where(eq(clients.id, client.id));
      if (p.loanRequired === true || p.loanRequired === "true") await ensureChecklist(client.id);
      if (ownerChanged) {
        await db.update(leads).set({ memberId: num(p.ownerId) || user.id }).where(eq(leads.clientId, client.id));
      }
      await log("Master client updated", `${client.name}’s record and requirements were updated.`);
      message = "Master client updated";
    } else if (action === "client.assign") {
      allow("assignClients", "Assign clients");
      const client = await findClient(p.id);
      const ownerId = p.ownerId === null || p.ownerId === 0 || p.ownerId === "" ? null : num(p.ownerId);
      if (ownerId) {
        const [owner] = await db.select().from(members).where(and(eq(members.id, ownerId), eq(members.active, true))).limit(1);
        demand(owner, "Choose an active team member.");
      }
      await db.update(clients).set({ ownerId, updatedAt: new Date().toISOString() }).where(eq(clients.id, client.id));
      if (ownerId) await db.update(leads).set({ memberId: ownerId }).where(and(eq(leads.clientId, client.id), eq(leads.stage, "New")));
      const [owner] = ownerId ? await db.select().from(members).where(eq(members.id, ownerId)) : [];
      await log("Client reassigned", `${client.name} assigned to ${owner?.name ?? "the unassigned queue"}.`);
      message = owner ? `${client.name} assigned to ${owner.name}` : `${client.name} moved to the unassigned queue`;
    } else if (action === "client.bulkAssign") {
      allow("assignClients", "Assign clients");
      const ids = Array.isArray(p.ids) ? p.ids.slice(0, 100).map((v: unknown) => num(v)).filter(Boolean) : [];
      demand(ids.length, "Select at least one client.");
      const ownerId = p.ownerId === null || p.ownerId === 0 || p.ownerId === "" ? null : num(p.ownerId);
      if (ownerId) {
        const [owner] = await db.select().from(members).where(and(eq(members.id, ownerId), eq(members.active, true))).limit(1);
        demand(owner, "Choose an active team member.");
      }
      await db.update(clients).set({ ownerId, updatedAt: new Date().toISOString() }).where(inArray(clients.id, ids));
      if (ownerId) await db.update(leads).set({ memberId: ownerId }).where(and(inArray(leads.clientId, ids), eq(leads.stage, "New")));
      const [owner] = ownerId ? await db.select().from(members).where(eq(members.id, ownerId)) : [];
      await log("Clients bulk assigned", `${ids.length} client records assigned to ${owner?.name ?? "the unassigned queue"}.`);
      message = `${ids.length} client${ids.length === 1 ? "" : "s"} ${owner ? `assigned to ${owner.name}` : "unassigned"}`;
    } else if (action === "client.lead") {
      const client = await findClient(p.id);
      demand(client.phone || client.email, "Add a phone number or email before creating an enquiry.");
      const lead = await capture({
        name: client.name, email: client.email, phone: client.phone,
        source: client.source, externalId: `client:${client.id}:${randomUUID()}`,
        memberId: client.ownerId ?? user.id, consent: client.consent,
        location: client.location, budget: client.budget, beds: client.beds, area: client.area,
      });
      demand(lead, "Could not create an enquiry for this client.");
      await db.update(leads).set({ clientId: client.id }).where(eq(leads.id, lead.id));
      await log("Client enquiry created", `${client.name} moved into the lead pipeline.`);
      id = lead.id;
      message = "A new enquiry was opened for this client";
    } else if (action === "member.update") {
      allow("manageTeam", "Manage team");
      const [member] = await db.select().from(members).where(eq(members.id, num(p.id)));
      demand(member, "Team member not found.");
      const update: Partial<typeof members.$inferInsert> = {};
      if (p.role !== undefined) {
        demand(ROLES.includes(p.role as never), "Choose a valid role.");
        if (member.role === "Admin" && p.role !== "Admin") {
          const admins = await db.select().from(members).where(and(eq(members.role, "Admin"), eq(members.active, true)));
          demand(admins.length > 1, "Keep at least one active administrator in the workspace.");
        }
        update.role = p.role as string;
      }
      if (p.active !== undefined) {
        if (!p.active) {
          demand(member.id !== user.id, "You cannot deactivate your own account.");
          if (member.role === "Admin") {
            const admins = await db.select().from(members).where(and(eq(members.role, "Admin"), eq(members.active, true)));
            demand(admins.length > 1, "Keep at least one active administrator in the workspace.");
          }
        }
        update.active = p.active === true;
      }
      if (p.serviceAreas !== undefined) update.serviceAreas = text(p.serviceAreas, 400);
      if (p.phone !== undefined) update.phone = text(p.phone, 30);
      demand(Object.keys(update).length, "No team changes supplied.");
      await db.update(members).set(update).where(eq(members.id, member.id));
      await log("Team access updated", `${member.name}: ${Object.entries(update).map(([k, v]) => `${k}=${v}`).join(", ")}.`);
      message = `${member.name} updated`;
    } else if (action === "permissions.save") {
      allow("manageAccess", "Manage access");
      const matrix = p.matrix && typeof p.matrix === "object" ? p.matrix as Record<string, Record<string, unknown>> : {};
      demand(Object.keys(matrix).length, "No permissions supplied.");
      for (const role of ROLES) {
        const incoming = matrix[role];
        if (!incoming) continue;
        const values = role === "Admin"
          ? adminPermission(role)
          : { role, ...Object.fromEntries(PERMISSION_KEYS.map((k) => [k, incoming[k] === true])) } as Permission;
        await db.insert(permissions).values(values).onConflictDoUpdate({ target: permissions.role, set: Object.fromEntries(PERMISSION_KEYS.map((k) => [k, values[k]])) });
      }
      await log("Access policy updated", "Role permissions changed in the access control matrix.");
      message = "Access permissions saved";
    } else if (action === "business.save") {
      allow("manageBusiness", "Manage business profile");
      const name = text(p.name, 80);
      const phone = text(p.phone, 30);
      const whatsapp = text(p.whatsapp, 30).replace(/[^+\d]/g, "");
      const email = text(p.email, 250).toLowerCase();
      demand(name.length > 1, "Enter your business name.");
      demand(/^\+?\d{8,16}$/.test(whatsapp), "Enter a WhatsApp number with country code.");
      demand(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid business email.");
      demand(text(p.city, 80), "Enter your operating city.");
      demand(text(p.serviceAreas, 400), "Add at least one service area.");
      demand(ASSIGNMENT_STRATEGIES.includes(p.assignmentStrategy as never), "Choose a valid assignment strategy.");
      const profile = {
        name, legalName: text(p.legalName, 120), businessType: text(p.businessType, 80) || "Real estate agency",
        rera: text(p.rera, 80), phone, whatsapp, email, website: text(p.website, 200),
        address: text(p.address, 300), city: text(p.city, 80), serviceAreas: text(p.serviceAreas, 400),
        primaryFocus: text(p.primaryFocus, 120) || "Residential homes",
        about: text(p.about, 800), hours: text(p.hours, 120),
        assignmentStrategy: p.assignmentStrategy as string,
        autoAssign: p.autoAssign !== false,
      };
      const applied = await applyWhatsAppFromProfile(profile, user.name);
      await log("Business profile applied", `${name} saved. WhatsApp qualification, matching and follow-up auto-configured.`);
      message = `Business profile saved — WhatsApp auto-configured${applied.credentialsReady ? " and connected" : ". Add Meta credentials to send live messages"}`;
    } else if (action === "loan.profile") {
      const client = await findLoanClient(p.id);
      demand(client.loanRequired, "Turn on the home-loan option for this client first.");
      await db.update(clients).set({ ...loanFields(p, client), ...(p.budget !== undefined ? { budget: num(p.budget) } : {}), updatedAt: new Date().toISOString() }).where(eq(clients.id, client.id));
      await ensureChecklist(client.id);
      await log("Loan profile updated", `${client.name}’s income, credit, and down-payment inputs were updated.`);
      message = "Loan profile updated — lender matches recalculated";
    } else if (action === "loan.apply") {
      const client = await findLoanClient(p.clientId);
      demand(client.loanRequired, "The home-loan option is not enabled for this client.");
      const [lender] = await db.select().from(lenders).where(and(eq(lenders.id, num(p.lenderId)), eq(lenders.active, true)));
      demand(lender, "Choose an active lender.");
      const eligibility = evaluateLender(lender, client);
      demand(eligibility.eligible, eligibility.reasons[0] || "This client does not meet the lender’s current norms.");
      const requested = Math.min(eligibility.maxLoan, num(p.requestedAmount) || eligibility.recommendedAmount, client.budget);
      demand(requested > 0, "Add a property budget and down payment to size the loan.");
      const [application] = await db.insert(loanApplications).values({
        clientId: client.id, lenderId: lender.id,
        propertyId: p.propertyId ? num(p.propertyId) : null,
        status: "Documents pending", requestedAmount: requested,
        eligibleAmount: eligibility.maxLoan, tenureMonths: eligibility.tenure,
        rateBps: eligibility.rateBps, emi: emiFor(requested, eligibility.rateBps, eligibility.tenure),
        foir: eligibility.foir, ltv: eligibility.ltv, creditScore: client.creditScore,
        monthlyIncome: client.monthlyIncome + client.coApplicantIncome,
        employmentType: client.employmentType, downPayment: client.downPayment,
        eligibilityScore: eligibility.score, approvalDays: lender.approvalDays,
        notes: text(p.notes, 2000), createdById: user.id,
      }).returning();
      await ensureChecklist(client.id, application.id);
      await log("Loan application started", `${client.name} applied to ${lender.name} for ₹${(requested / 100000).toFixed(1)} lakh.`);
      id = application.id;
      message = `Application started with ${lender.name} — document checklist created`;
    } else if (action === "loan.update") {
      allow("manageLoans", "Manage loan applications");
      const [application] = await db.select().from(loanApplications).where(eq(loanApplications.id, num(p.id)));
      demand(application, "Loan application not found.");
      await findClient(application.clientId);
      const update: Partial<typeof loanApplications.$inferInsert> = { updatedAt: new Date().toISOString() };
      if (p.status !== undefined) {
        demand(LOAN_STATUSES.includes(p.status as never), "Choose a valid application status.");
        if (p.status === "Withdrawn") demand(user.role !== "Channel Partner", "Your role cannot withdraw applications.");
        update.status = p.status as string;
      }
      if (p.sanctionedAmount !== undefined) {
        const sanctioned = num(p.sanctionedAmount);
        demand(sanctioned <= application.eligibleAmount * 1.05, "Sanctioned amount cannot exceed the assessed eligibility.");
        update.sanctionedAmount = sanctioned;
      }
      if (p.rejectedReason !== undefined) update.rejectedReason = text(p.rejectedReason, 1000);
      if (p.notes !== undefined) update.notes = text(p.notes, 2000);
      if (p.eligibilityScore !== undefined) update.eligibilityScore = Math.max(0, Math.min(100, num(p.eligibilityScore, 100)));
      await db.update(loanApplications).set(update).where(eq(loanApplications.id, application.id));
      await log("Loan application updated", `Application #${application.id} set to ${update.status || "updated"}.`);
      message = update.status ? `Application marked ${update.status.toLowerCase()}` : "Application updated";
    } else if (action === "doc.upload") {
      const client = await findLoanClient(p.clientId);
      allow("viewDocuments", "Open document vault");
      const mime = text(p.mimeType, 100).toLowerCase();
      const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"];
      demand(allowed.includes(mime), "Upload a PDF, JPEG, PNG, WebP, or plain-text file.");
      const encoded = String(p.data || "");
      demand(encoded.length > 0 && /^[A-Za-z0-9+/=\r\n]+$/.test(encoded), "The uploaded file data is invalid.");
      const bytes = Math.floor((encoded.length * 3) / 4);
      demand(bytes <= 2.5 * 1024 * 1024, "Each document must be 2.5 MB or smaller.");
      const category = text(p.category, 60) || "Other";
      const name = text(p.name, 140) || category;
      const applicationId = p.applicationId ? num(p.applicationId) : null;
      if (applicationId) {
        const [application] = await db.select().from(loanApplications).where(and(eq(loanApplications.id, applicationId), eq(loanApplications.clientId, client.id)));
        demand(application, "Loan application not found for this client.");
      }
      const [existing] = await db.select().from(loanDocuments).where(and(eq(loanDocuments.clientId, client.id), eq(loanDocuments.category, category), applicationId ? eq(loanDocuments.applicationId, applicationId) : sql`${loanDocuments.applicationId} is null`)).limit(1);
      const payload = { clientId: client.id, applicationId, category, name, status: "Uploaded", fileName: text(p.fileName, 200), mimeType: mime, size: bytes, data: encoded, notes: text(p.notes, 1000), uploadedById: user.id, verifiedById: null, verifiedAt: null, updatedAt: new Date().toISOString() };
      if (existing) {
        await db.update(loanDocuments).set(payload).where(eq(loanDocuments.id, existing.id));
        id = existing.id;
      } else {
        const [created] = await db.insert(loanDocuments).values(payload).returning();
        id = created.id;
      }
      await log("Loan document uploaded", `${name} added to ${client.name}’s document vault.`);
      message = `${name} uploaded securely`;
    } else if (action === "doc.review") {
      allow("manageLoans", "Manage loan applications");
      allow("viewDocuments", "Open document vault");
      const [document] = await db.select().from(loanDocuments).where(eq(loanDocuments.id, num(p.id)));
      demand(document, "Document not found.");
      await findClient(document.clientId);
      demand(DOC_STATUSES.includes(p.status as never) && p.status !== "Pending", "Choose Uploaded, Verified, or Rejected.");
      if (p.status === "Verified" || p.status === "Rejected") demand(document.data, "There is no uploaded file to review.");
      await db.update(loanDocuments).set({ status: p.status as string, notes: text(p.notes ?? document.notes, 1000), verifiedById: p.status === "Uploaded" ? null : user.id, verifiedAt: p.status === "Uploaded" ? null : new Date().toISOString(), updatedAt: new Date().toISOString() }).where(eq(loanDocuments.id, document.id));
      await log("Loan document reviewed", `${document.name} marked ${String(p.status).toLowerCase()}.`);
      message = `Document marked ${String(p.status).toLowerCase()}`;
    } else if (action === "doc.delete") {
      const [document] = await db.select().from(loanDocuments).where(eq(loanDocuments.id, num(p.id)));
      demand(document, "Document not found.");
      await findLoanClient(document.clientId);
      await db.update(loanDocuments).set({ status: "Pending", fileName: "", mimeType: "", size: 0, data: "", verifiedAt: null, verifiedById: null, updatedAt: new Date().toISOString() }).where(eq(loanDocuments.id, document.id));
      await log("Loan document removed", `${document.name} cleared from the client’s vault.`);
      message = "Document removed from the vault";
    } else if (action === "lender.add" || action === "lender.update") {
      allow("manageBusiness", "Manage business profile");
      const name = text(p.name, 100);
      demand(name.length > 1, "Enter the lender’s name.");
      demand(LENDER_TYPES.includes(p.lenderType as never), "Choose a lender type.");
      demand(LOAN_EMPLOYMENT.every(() => true), "Invalid employment configuration.");
      const values = {
        name, lenderType: p.lenderType as string,
        minMonthlyIncome: num(p.minMonthlyIncome, 100000000),
        maxFoir: Math.max(20, Math.min(70, num(p.maxFoir, 70) || 50)),
        minCibil: Math.max(300, Math.min(900, num(p.minCibil, 900) || 700)),
        minAge: Math.max(18, Math.min(70, num(p.minAge, 70) || 21)),
        maxAgeAtMaturity: Math.max(45, Math.min(80, num(p.maxAgeAtMaturity, 80) || 65)),
        maxTenure: Math.max(60, Math.min(480, num(p.maxTenure, 480) || 360)),
        minTenure: 60,
        rateBps: Math.max(500, Math.min(2000, num(p.rateBps, 2000) || 850)),
        processingFeeBps: num(p.processingFeeBps, 1000),
        maxLtv: Math.max(40, Math.min(95, num(p.maxLtv, 95) || 85)),
        minPropertyValue: num(p.minPropertyValue),
        maxLoanAmount: num(p.maxLoanAmount) || 100000000,
        employmentTypes: Array.isArray(p.employmentTypes) ? p.employmentTypes.filter((v: unknown) => LOAN_EMPLOYMENT.includes(v as never)).join(",") || "Salaried" : "Salaried",
        nriAllowed: p.nriAllowed === true,
        approvalDays: Math.max(1, Math.min(60, num(p.approvalDays, 60) || 10)),
        active: p.active !== false,
        notes: text(p.notes, 1000),
        updatedAt: new Date().toISOString(),
      };
      demand(values.maxAgeAtMaturity > values.minAge, "Maturity age must be above the minimum applicant age.");
      if (action === "lender.update") {
        const [lender] = await db.select().from(lenders).where(eq(lenders.id, num(p.id)));
        demand(lender, "Lender not found.");
        await db.update(lenders).set(values).where(eq(lenders.id, lender.id));
        await log("Lender norms updated", `${name} lending policy updated.`);
        message = `${name} norms updated`;
      } else {
        const [created] = await db.insert(lenders).values({ ...values, color: COLORS[Math.floor(Math.random() * 5)], propertyTypes: "Apartment,Villa,Townhouse", minPropertyValue: values.minPropertyValue || 1000000 }).returning();
        id = created.id;
        await log("Lender added", `${name} added to the lender panel.`);
        message = `${name} added to lender norms`;
      }
    } else throw new Error("Unknown workspace action.");
    const res = NextResponse.json({
      ok: true,
      message,
      id,
      data: await loadWorkspace(viewId),
    });
    if (action === "view.switch")
      res.cookies.set("estateflow-view", String(viewId), {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
    return res;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error &&
          !/query:|constraint|insert into|select |postgres/i.test(error.message)
            ? error.message
            : "Could not save this change. Please check the details and try again.",
      },
      { status: 400 },
    );
  }
}
