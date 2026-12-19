import { db } from "@/db";
import {
  activities, aiBriefs, automationLog, clients, commissions, leads, loanProfiles, members,
  partnerAgreements, partnerProfiles, properties, quotations, receipts, tasks, vaultDocuments, visits,
} from "@/db/schema";
import { and, desc, eq, gte, inArray, isNotNull, lt, ne, sql } from "drizzle-orm";
import { askClaude, parseJson } from "./ai";
import { sendWhatsApp } from "./automation";
import { documentColumns } from "./finance-store";
import { docReadiness, type LoanProfile, type VaultDocument } from "./loan-model";
import { money, type Lead } from "./model";
import { ensureWorkspace } from "./workspace";

const DAY = 86400000;
const isoWeek = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${Math.ceil(((+t - +y) / DAY + 1) / 7)}`;
};

/** Run `work` at most once per dedupe key, ever. This is what keeps every rule idempotent across cron, worker and manual runs. */
async function once(rule: string, key: string, entityType: string, entityId: number | null, detail: string, work: () => Promise<void>) {
  const [row] = await db.insert(automationLog).values({ rule, dedupeKey: key, entityType, entityId, detail }).onConflictDoNothing().returning();
  if (!row) return false;
  try {
    await work();
  } catch {
    await db.update(automationLog).set({ status: "Failed" }).where(eq(automationLog.id, row.id));
  }
  return true;
}
const clientMap = async () => new Map((await db.select().from(clients)).map((c) => [c.id, c]));
async function fallbackAssignee() {
  const [admin] = await db.select({ id: members.id }).from(members).where(and(eq(members.role, "Admin"), eq(members.active, true))).orderBy(members.id).limit(1);
  return admin?.id ?? null;
}
async function addTask(title: string, assigneeId: number | null, clientId: number | null, note: string, category = "Follow-up", priority = "Normal", dueInDays = 0) {
  await db.insert(tasks).values({
    title, category, priority, assigneeId: assigneeId ?? (await fallbackAssignee()), clientId, relatedType: "Automation", note,
    dueAt: new Date(Date.now() + dueInDays * DAY + 3600000).toISOString(),
  });
}
/** Message the client on their latest lead thread. Without consent or credentials this is saved as a draft, never sent. */
async function messageClient(clientId: number, body: string, dedupe: string) {
  const [lead] = await db.select().from(leads).where(eq(leads.clientId, clientId)).orderBy(desc(leads.createdAt)).limit(1);
  if (lead) await sendWhatsApp(lead as Lead, body, "followup", dedupe, process.env.WHATSAPP_FOLLOWUP_TEMPLATE);
}

// ---------- Lead intelligence ----------
type Ctx = { visitCount: number; hasLoan: boolean; hasQuote: boolean };
export function scoreLead(l: Lead, c: Ctx) {
  let s = 10;
  if (l.budget > 0) s += 20;
  if (l.location) s += 10;
  if (l.beds) s += 5;
  if (l.consent) s += 5;
  s += l.stage === "Site visit" ? 30 : l.stage === "Interested" ? 15 : l.stage === "Deal closed" ? 40 : 0;
  const inbound = l.lastInboundAt ? (Date.now() - Date.parse(l.lastInboundAt)) / DAY : 99;
  s += inbound < 2 ? 15 : inbound < 7 ? 8 : 0;
  if (c.visitCount) s += 10;
  if (c.hasLoan) s += 5;
  if (c.hasQuote) s += 10;
  const silent = (Date.now() - Math.max(Date.parse(l.lastContactAt || l.createdAt), l.lastInboundAt ? Date.parse(l.lastInboundAt) : 0)) / DAY;
  s -= silent >= 14 ? 25 : silent >= 7 ? 15 : 0;
  const score = Math.max(0, Math.min(100, Math.round(s)));
  return { score, temperature: score >= 65 ? "Hot" : score >= 35 ? "Warm" : "Cold", silent: Math.floor(silent) };
}
function ruleAdvice(l: Lead, r: { silent: number }, c: Ctx) {
  const first = l.name.split(" ")[0];
  let next = "Call the lead and confirm budget, location and timeline.";
  if (l.stage === "New" && !l.budget) next = "Ask for budget, preferred location and home size on WhatsApp.";
  else if (l.stage === "Interested" && !c.visitCount) next = "Propose two site-visit slots this week for the best-matching property.";
  else if (l.stage === "Site visit" && !c.hasQuote) next = "Share a cost-sheet quotation and ask about loan requirements.";
  else if (c.hasQuote && l.stage !== "Deal closed") next = "Follow up on the quotation and offer a loan-eligibility check.";
  if (r.silent >= 7) next = `No contact for ${r.silent} days. Re-engage with a fresh property suggestion.`;
  return { next, draft: `Hi ${first}, this is a quick follow-up on your property search${l.location ? ` in ${l.location}` : ""}. Would you like me to share a few options that fit your budget and fix a visit time?` };
}
async function leadContext(leadId: number) {
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId));
  if (!lead) return null;
  const clientId = lead.clientId;
  const [visitRows, loan, quoteRows] = await Promise.all([
    db.select({ id: visits.id }).from(visits).where(eq(visits.leadId, lead.id)),
    clientId ? db.select({ id: loanProfiles.id }).from(loanProfiles).where(eq(loanProfiles.clientId, clientId)).limit(1) : Promise.resolve([]),
    clientId ? db.select({ id: quotations.id, status: quotations.status, ref: quotations.reference }).from(quotations).where(eq(quotations.clientId, clientId)) : Promise.resolve([]),
  ]);
  const ctx: Ctx = { visitCount: visitRows.length, hasLoan: loan.length > 0, hasQuote: quoteRows.length > 0 };
  return { lead: lead as Lead, ctx, quoteRows };
}
/** Rule-based brief for every lead; Claude, when configured and requested, rewrites the narrative fields only. */
export async function generateBrief(leadId: number, useAi: boolean) {
  const c = await leadContext(leadId);
  if (!c) return null;
  const { lead, ctx } = c;
  const r = scoreLead(lead, ctx);
  const advice = ruleAdvice(lead, r, ctx);
  let summary = `${lead.stage} stage · ${r.temperature.toLowerCase()} lead (${r.score}/100). Budget ${lead.budget ? money(lead.budget) : "unknown"}, ${lead.location || "no location yet"}, ${lead.beds ? `${lead.beds} BHK` : "size not set"}. ${r.silent ? `Silent for ${r.silent} days.` : "Recently active."}`;
  let nextAction = advice.next, draft = advice.draft, source = "rules";
  if (useAi) {
    const notes = await db.select({ kind: activities.kind, body: activities.body }).from(activities).where(eq(activities.leadId, lead.id)).orderBy(desc(activities.createdAt)).limit(12);
    const out = parseJson<{ summary?: string; nextAction?: string; draftMessage?: string }>(
      await askClaude(
        "You are a sales copilot for an Indian real-estate and home-loan advisory firm. Reply ONLY with JSON: {\"summary\": string (max 45 words), \"nextAction\": string (one concrete step, max 25 words), \"draftMessage\": string (friendly WhatsApp message under 60 words, no promises about price or loan approval)}. Never invent facts that are not in the data.",
        JSON.stringify({ lead: { name: lead.name, stage: lead.stage, budget: lead.budget, location: lead.location, beds: lead.beds, silentDays: r.silent, score: r.score }, visits: ctx.visitCount, hasLoanProfile: ctx.hasLoan, quotations: c.quoteRows.map((q) => q.status), recentActivity: notes.reverse() }),
      ),
    );
    if (out?.summary) {
      summary = out.summary.slice(0, 600);
      nextAction = (out.nextAction || nextAction).slice(0, 300);
      draft = (out.draftMessage || draft).slice(0, 800);
      source = "claude";
    }
  }
  const values = { score: r.score, temperature: r.temperature, summary, nextAction, draftMessage: draft, source, updatedAt: new Date().toISOString() };
  await db.insert(aiBriefs).values({ leadId, ...values }).onConflictDoUpdate({ target: aiBriefs.leadId, set: values });
  return values;
}

// ---------- Deal & money workflow ----------
export async function createCommission(quoteId: number) {
  const [q] = await db.select().from(quotations).where(eq(quotations.id, quoteId));
  if (!q || q.status !== "Paid") return false;
  const [client] = await db.select().from(clients).where(eq(clients.id, q.clientId));
  const memberId = client?.ownerId ?? q.createdById;
  if (!memberId || !q.propertyValue) return false;
  const [property] = q.propertyId ? await db.select().from(properties).where(eq(properties.id, q.propertyId)) : [];
  const developer = property?.developer?.trim() || "";
  const agreements = await db.select().from(partnerAgreements).where(and(eq(partnerAgreements.memberId, memberId), eq(partnerAgreements.status, "Active")));
  const agreement = developer ? agreements.find((a) => a.developerName.toLowerCase() === developer.toLowerCase()) : undefined;
  const [profile] = await db.select().from(partnerProfiles).where(eq(partnerProfiles.memberId, memberId));
  const rateBps = agreement?.commissionBps ?? profile?.commissionBps ?? 0;
  if (!rateBps) return false;
  const [row] = await db.insert(commissions).values({
    quotationId: q.id, memberId, agreementId: agreement?.id ?? null, developerName: developer || agreement?.developerName || "",
    rateBps, baseAmount: q.propertyValue, amount: Math.round((q.propertyValue * rateBps) / 10000),
  }).onConflictDoNothing().returning();
  return !!row;
}
/** Full payment is the one event that closes the deal and earns the commission, whichever path got there. */
export async function settleQuotation(quoteId: number) {
  const [q] = await db.select().from(quotations).where(eq(quotations.id, quoteId));
  if (!q || q.status !== "Paid") return;
  await once("deal-close", `close:${q.id}`, "quotation", q.id, `${q.reference} fully paid. Linked leads moved to Deal closed.`, async () => {
    const open = await db.select().from(leads).where(and(eq(leads.clientId, q.clientId), ne(leads.stage, "Deal closed")));
    for (const l of open) {
      await db.update(leads).set({ stage: "Deal closed" }).where(eq(leads.id, l.id));
      await db.insert(activities).values({ leadId: l.id, kind: "event", body: `Automation: ${q.reference} was paid in full, so this deal was closed.` });
    }
  });
  await once("commission", `commission:${q.id}`, "quotation", q.id, `Commission computed for ${q.reference}.`, async () => {
    await createCommission(q.id);
  });
}

// ---------- Rules ----------
async function expireQuotations() {
  const rows = await db.update(quotations).set({ status: "Expired", updatedAt: new Date().toISOString() })
    .where(and(inArray(quotations.status, ["Draft", "Shared"]), isNotNull(quotations.validUntil), lt(quotations.validUntil, new Date().toISOString()))).returning({ id: quotations.id });
  return rows.length;
}
export async function invoiceDrafts() {
  let n = 0;
  const byId = await clientMap();
  for (const q of await db.select().from(quotations).where(eq(quotations.status, "Accepted"))) {
    const client = byId.get(q.clientId);
    const done = await once("invoice-draft", `invdraft:${q.id}`, "quotation", q.id, `Task created to invoice ${q.reference}.`, async () => {
      await addTask(`Generate invoice for ${client?.name || "client"} (${q.reference})`, client?.ownerId ?? q.createdById, q.clientId, `Quotation accepted for ${money(q.grandTotal)}. Raise the invoice from Invoicing.`, "Quotation", "High", 1);
    });
    if (done) n++;
  }
  return n;
}
async function paymentReminders() {
  let n = 0;
  const byId = await clientMap();
  const paidBy = new Map((await db.select({ id: receipts.quotationId, t: sql<number>`sum(${receipts.amount})::int` }).from(receipts).groupBy(receipts.quotationId)).map((r) => [r.id, r.t]));
  for (const q of await db.select().from(quotations).where(eq(quotations.status, "Invoiced"))) {
    const age = Math.floor((Date.now() - Date.parse(q.updatedAt)) / DAY);
    const tier = age >= 15 ? 15 : age >= 7 ? 7 : 0;
    if (!tier) continue;
    const due = q.grandTotal - (paidBy.get(q.id) || 0);
    if (due <= 0) continue;
    const client = byId.get(q.clientId);
    const done = await once("payment-reminder", `payrem:${q.id}:${tier}`, "quotation", q.id, `${tier}-day reminder for ${q.invoiceNumber}, ${money(due)} due.`, async () => {
      await addTask(`Collect ${money(due)} from ${client?.name || "client"} (${q.invoiceNumber})`, client?.ownerId ?? q.createdById, q.clientId, `Invoice is ${age} days old with a balance of ${money(due)}.`, "Collection", tier === 15 ? "High" : "Normal", 0);
      await messageClient(q.clientId, `Hi ${client?.name.split(" ")[0] || ""}, a gentle reminder that ${money(due)} is pending against invoice ${q.invoiceNumber}. Please share the payment reference once done. Thank you!`, `payrem:${q.id}:${tier}`);
    });
    if (done) n++;
  }
  return n;
}
async function loanDocReminders() {
  let n = 0;
  const week = Math.floor(Date.now() / (3 * DAY));
  const profiles = await db.select().from(loanProfiles).where(eq(loanProfiles.consent, true));
  const byId = await clientMap();
  const allDocs = (await db.select(documentColumns).from(vaultDocuments)) as VaultDocument[];
  for (const profile of profiles) {
    const docs = allDocs.filter((d) => d.clientId === profile.clientId);
    const ready = docReadiness(profile as LoanProfile, docs);
    if (ready.complete) continue;
    const client = byId.get(profile.clientId);
    if (!client || !client.homeLoan) continue;
    const missing = ready.items.filter((i) => !i.ready).map((i) => i.category);
    const done = await once("loan-documents", `docs:${client.id}:${week}`, "client", client.id, `${missing.length} loan documents pending.`, async () => {
      await addTask(`Collect loan documents from ${client.name}`, client.ownerId, client.id, `Pending: ${missing.join(", ")}.`, "Documentation", "Normal", 1);
      await messageClient(client.id, `Hi ${client.name.split(" ")[0]}, to move your loan file forward we still need: ${missing.slice(0, 6).join(", ")}. You can send them here or upload them securely.`, `docs:${client.id}:${week}`);
    });
    if (done) n++;
  }
  return n;
}
async function coldLeads() {
  let n = 0;
  const week = isoWeek();
  const rows = await db.select().from(leads).where(and(ne(leads.stage, "Deal closed"), eq(leads.demo, false))).limit(300);
  for (const l of rows) {
    const last = Math.max(Date.parse(l.lastContactAt || l.createdAt), l.lastInboundAt ? Date.parse(l.lastInboundAt) : 0);
    if (Date.now() - last < 7 * DAY) continue;
    const done = await once("cold-lead", `cold:${l.id}:${week}`, "lead", l.id, `${l.name} silent for 7+ days.`, async () => {
      await addTask(`Reactivate ${l.name}`, l.memberId, l.clientId, "No contact for over a week. Send a fresh property suggestion or call.", "Follow-up", "Normal", 0);
    });
    if (done) n++;
    if (n >= 30) break;
  }
  return n;
}
async function firstResponseSla() {
  let n = 0;
  const rows = await db.select().from(leads).where(and(eq(leads.stage, "New"), eq(leads.unread, true), sql`${leads.lastContactAt} is null`, lt(leads.createdAt, new Date(Date.now() - 30 * 60000).toISOString()), gte(leads.createdAt, new Date(Date.now() - DAY).toISOString()))).limit(30);
  for (const l of rows) {
    const done = await once("first-response", `sla:${l.id}`, "lead", l.id, `${l.name} waited 30+ minutes.`, async () => {
      await addTask(`Respond now: ${l.name} (${l.source})`, l.memberId, l.clientId, "New lead has had no response for over 30 minutes.", "Follow-up", "High", 0);
    });
    if (done) n++;
  }
  return n;
}
async function settlePaid() {
  const paid = await db.select({ id: quotations.id }).from(quotations).where(eq(quotations.status, "Paid"));
  for (const q of paid) await settleQuotation(q.id);
  return paid.length;
}
async function refreshScores() {
  const rows = (await db.select().from(leads).where(ne(leads.stage, "Deal closed")).limit(200)) as Lead[];
  const [visitRows, loanRows, quoteRows, briefRows] = await Promise.all([
    db.select({ leadId: visits.leadId }).from(visits),
    db.select({ clientId: loanProfiles.clientId }).from(loanProfiles),
    db.select({ clientId: quotations.clientId }).from(quotations),
    db.select().from(aiBriefs),
  ]);
  const visited = new Set(visitRows.map((v) => v.leadId)), loans = new Set(loanRows.map((l) => l.clientId)), quoted = new Set(quoteRows.map((q) => q.clientId));
  const existing = new Map(briefRows.map((b) => [b.leadId, b]));
  const fresh: (typeof aiBriefs.$inferInsert)[] = [];
  for (const l of rows) {
    const ctx: Ctx = { visitCount: visited.has(l.id) ? 1 : 0, hasLoan: !!l.clientId && loans.has(l.clientId), hasQuote: !!l.clientId && quoted.has(l.clientId) };
    const r = scoreLead(l, ctx);
    const old = existing.get(l.id);
    if (old?.source === "claude") {
      if (old.score !== r.score) await db.update(aiBriefs).set({ score: r.score, temperature: r.temperature }).where(eq(aiBriefs.leadId, l.id));
      continue;
    }
    const advice = ruleAdvice(l, r, ctx);
    fresh.push({
      leadId: l.id, score: r.score, temperature: r.temperature, source: "rules", nextAction: advice.next, draftMessage: advice.draft,
      summary: `${l.stage} stage · ${r.temperature.toLowerCase()} lead (${r.score}/100). Budget ${l.budget ? money(l.budget) : "unknown"}, ${l.location || "no location yet"}, ${l.beds ? `${l.beds} BHK` : "size not set"}. ${r.silent ? `Silent for ${r.silent} days.` : "Recently active."}`,
    });
  }
  for (let i = 0; i < fresh.length; i += 100) {
    await db.insert(aiBriefs).values(fresh.slice(i, i + 100)).onConflictDoUpdate({
      target: aiBriefs.leadId,
      set: { score: sql`excluded.score`, temperature: sql`excluded.temperature`, summary: sql`excluded.summary`, nextAction: sql`excluded.next_action`, draftMessage: sql`excluded.draft_message`, source: sql`excluded.source`, updatedAt: new Date().toISOString() },
    });
  }
  return rows.length;
}
export async function weeklyReport(force = false) {
  const week = isoWeek();
  const key = force ? `weekly:${week}:${Date.now()}` : `weekly:${week}`;
  let text = "";
  const done = await once("weekly-report", key, "report", null, "", async () => {
    const since = new Date(Date.now() - 7 * DAY).toISOString();
    const [newLeads, paidQuotes, invoiced, collected, overdue, payable] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(leads).where(gte(leads.createdAt, since)),
      db.select().from(quotations).where(and(eq(quotations.status, "Paid"), gte(quotations.updatedAt, since))),
      db.select().from(quotations).where(and(eq(quotations.status, "Invoiced"))),
      db.select({ t: sql<number>`coalesce(sum(${receipts.amount}),0)::int` }).from(receipts).where(gte(receipts.receivedAt, since)),
      db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(inArray(tasks.status, ["Pending", "In progress"]), lt(tasks.dueAt, new Date().toISOString()))),
      db.select({ t: sql<number>`coalesce(sum(${commissions.amount}),0)::int` }).from(commissions).where(eq(commissions.status, "Payable")),
    ]);
    const facts = { newLeads: newLeads[0].n, dealsPaid: paidQuotes.length, paidValue: paidQuotes.reduce((n, q) => n + q.grandTotal, 0), openInvoices: invoiced.length, outstanding: invoiced.reduce((n, q) => n + q.grandTotal, 0), collected: collected[0].t, overdueTasks: overdue[0].n, commissionPayable: payable[0].t };
    text = `Last 7 days: ${facts.newLeads} new leads, ${facts.dealsPaid} deals fully paid (${money(facts.paidValue)}), ${money(facts.collected)} collected. ${facts.openInvoices} invoices open worth ${money(facts.outstanding)}. ${facts.overdueTasks} overdue tasks. Commission payable: ${money(facts.commissionPayable)}.`;
    const ai = await askClaude("You write a short weekly business brief for the owner of an Indian real-estate advisory firm. Use only the numbers given, in 3 to 4 plain sentences, then one line starting with 'Focus:' naming the single most important thing to do this week.", JSON.stringify(facts), 300);
    if (ai) text = `${ai}\n\n${text}`;
    await db.update(automationLog).set({ detail: text }).where(eq(automationLog.dedupeKey, key));
  });
  return done ? text : null;
}

const RULES: [string, () => Promise<number>][] = [
  ["Quotation expiry", expireQuotations],
  ["Invoice draft task", invoiceDrafts],
  ["Payment reminders", paymentReminders],
  ["Deal close & commission", settlePaid],
  ["Loan document reminders", loanDocReminders],
  ["First-response SLA", firstResponseSla],
  ["Cold-lead reactivation", coldLeads],
  ["Lead scoring", refreshScores],
];
export async function runWorkflows() {
  await ensureWorkspace();
  const result: Record<string, number> = {};
  for (const [name, fn] of RULES) {
    // Hosted Postgres occasionally drops an idle connection; every rule is idempotent, so one retry is safe.
    for (let attempt = 0; attempt < 2; attempt++) {
      try { result[name] = await fn(); break; } catch { result[name] = -1; await new Promise((r) => setTimeout(r, 700)); }
    }
  }
  try { result["Weekly report"] = (await weeklyReport()) ? 1 : 0; } catch { result["Weekly report"] = -1; }
  return result;
}
export const RULE_NAMES = [...RULES.map(([n]) => n), "Weekly report"];
