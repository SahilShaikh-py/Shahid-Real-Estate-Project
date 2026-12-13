import { db } from "@/db";
import {
  activities,
  audit,
  business,
  clients,
  integrations,
  leads,
  lenders,
  loanApplications,
  loanDocuments,
  members,
  migrations,
  permissions,
  properties,
  settings,
  visits,
} from "@/db/schema";
import { adminPermission, defaultPermission, ROLES } from "./permissions";
import { businessCompletion, CLIENT_STATUS, CLIENT_TYPES } from "./business";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { accounts, privateAccessEnabled } from "./access";
import { COLORS, DAY, SOURCES, type Workspace } from "./model";
import { LOAN_DOC_CHECKLIST } from "./loans";

let ready: Promise<void> | undefined;
export function ensureWorkspace() {
  if (!ready)
    ready = seed()
      .then(() => ensureExtras())
      .catch((error) => {
        ready = undefined;
        throw error;
      });
  return ready;
}
async function ensureExtras() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(851936)`);
    const [permCount] = await tx.select({ total: sql<number>`count(*)::int` }).from(permissions);
    if (!permCount?.total) {
      await tx.insert(permissions).values(ROLES.map((role) => defaultPermission(role)));
    }
    if (!(await tx.select({ id: business.id }).from(business).limit(1)).length) {
      const [prefs] = await tx.select().from(settings).limit(1);
      await tx.insert(business).values(privateAccessEnabled() ? { id: 1, name: prefs?.name || "" } : {
        id: 1,
        name: "Horizon Realty",
        legalName: "Horizon Realty LLP",
        businessType: "Real estate agency",
        phone: "+91 80 4123 8890",
        whatsapp: "+91 98450 22118",
        email: "hello@horizonrealty.example",
        website: "",
        address: "12 Lavelle Road, Ashok Nagar",
        city: "Bengaluru",
        serviceAreas: "Whitefield, Hebbal, Sarjapur, Devanahalli, Indiranagar",
        primaryFocus: "Residential homes",
        about: "A boutique Bengaluru agency helping families find considered, well-connected homes.",
        hours: "Mon–Sat, 9:30 AM – 7:00 PM",
        assignmentStrategy: "Round robin",
        autoAssign: true,
        whatsappStatus: "Not configured",
      });
    }
    if (!(await tx.select({ source: integrations.source }).from(integrations).limit(1)).length) {
      const ready = !!process.env.LEAD_WEBHOOK_SECRET;
      await tx.insert(integrations).values([
        { source: "WhatsApp", status: "Not connected", detail: "Add your business details to auto-configure WhatsApp." },
        { source: "Meta Ads", status: "Not connected", detail: "Connect Meta lead forms from the Integrations page." },
        { source: "Google Ads", status: process.env.GOOGLE_LEAD_KEY ? "Connected" : "Not connected", detail: "Use a lead form webhook with your Google lead key." },
        { source: "Website", status: ready ? "Connected" : "Not connected", detail: "Send server-side form submissions with a Bearer secret." },
        { source: "Property portal", status: ready ? "Connected" : "Not connected", detail: "Connect a portal delivery adapter." },
      ]);
    }
    if (privateAccessEnabled()) return;
    if ((await tx.select({ id: clients.id }).from(clients).limit(1)).length) return;
    const team = await tx.select().from(members).orderBy(members.id);
    const sourceLeads = await tx.select().from(leads).orderBy(desc(leads.createdAt)).limit(64);
    const tagSets = [["Premium buyer", "NRI"], ["First-home buyer"], ["Investor", "Rental yield"], ["Relocation"], ["Repeat client"], []];
    const notes = [
      "Prefers a quiet neighborhood with easy access to schools.",
      "Wants a move-in-ready home. Can visit on weekends.",
      "Investor looking for strong rental demand and clear title.",
      "Relocating to the city next quarter. Prioritize connectivity.",
    ];
    const now = Date.now();
    const rows = sourceLeads.map((lead, i) => {
      const owner = i % 9 === 4 ? null : team[i % team.length];
      return {
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        clientType: CLIENT_TYPES[i % 7 === 0 ? 1 : i % 5 === 0 ? 2 : i % 11 === 0 ? 3 : 0],
        status: CLIENT_STATUS[i % 19 === 0 ? 2 : i % 4 === 0 ? 1 : 0],
        source: lead.source,
        ownerId: owner?.id ?? null,
        createdById: team[0].id,
        budget: lead.budget,
        location: lead.location,
        beds: lead.beds,
        area: lead.area,
        tags: tagSets[i % tagSets.length].join(", "),
        notes: i % 3 === 0 ? notes[i % notes.length] : "",
        consent: lead.consent,
        score: 46 + ((i * 17) % 53),
        color: lead.color,
        demo: true,
        lastContactAt: lead.lastContactAt,
        createdAt: new Date(Date.parse(lead.createdAt) - (i % 5) * 1000).toISOString(),
        updatedAt: new Date(now - i * 1800000).toISOString(),
      };
    });
    const saved = await tx.insert(clients).values(rows).returning({ id: clients.id });
    // Keep the sample book predominantly active, with a realistic unassigned queue.
    await tx.execute(sql`update crm_clients set status = 'Active' where demo = true and id % 4 not in (1, 2)`);
    for (let i = 0; i < Math.min(saved.length, sourceLeads.length); i++) {
      await tx.update(leads).set({ clientId: saved[i].id }).where(eq(leads.id, sourceLeads[i].id));
    }
    await tx.insert(audit).values([
      { actorId: team[0].id, actorName: team[0].name, action: "Business workspace created", detail: "Master client directory initialized with 64 relationships.", createdAt: new Date(now - 6 * 86400000).toISOString() },
      { actorId: team[1].id, actorName: team[1].name, action: "Clients assigned", detail: "Assigned newly captured buyers to the advisory team.", createdAt: new Date(now - 2 * 86400000).toISOString() },
      { actorId: team[0].id, actorName: team[0].name, action: "Access policy reviewed", detail: "Staff and Channel Partner restrictions confirmed.", createdAt: new Date(now - 86400000).toISOString() },
    ]);
  });
  await ensureLoanWorkspace();
}
/**
 * Loan configuration and demonstration data. Guarded by a migration marker so
 * administrator changes to permissions are never overwritten on restart.
 */
async function ensureLoanWorkspace() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(851937)`);
    const applied = await tx.select({ key: migrations.key }).from(migrations).where(eq(migrations.key, "loan_permissions_v1")).limit(1);
    if (!applied.length) {
      await tx.execute(sql`update crm_permissions set manage_loans = true, view_documents = true where role = 'Admin'`);
      await tx.execute(sql`update crm_permissions set manage_loans = true, view_documents = true where role = 'Staff'`);
      await tx.execute(sql`update crm_permissions set manage_loans = false, view_documents = false where role = 'Channel Partner'`);
      await tx.insert(migrations).values({ key: "loan_permissions_v1" });
    }
    const lenderCount = await tx.select({ total: sql<number>`count(*)::int` }).from(lenders);
    if (!lenderCount[0]?.total) {
      await tx.insert(lenders).values([
        { name: "HDFC Bank", lenderType: "Bank", color: "#1c5f9e", minMonthlyIncome: 40000, maxFoir: 55, minCibil: 720, maxAgeAtMaturity: 65, minTenure: 60, maxTenure: 360, rateBps: 835, processingFeeBps: 50, maxLtv: 85, minPropertyValue: 2000000, maxLoanAmount: 100000000, employmentTypes: "Salaried,Self-employed", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: true, approvalDays: 8, notes: "Wide property approval list and a dedicated relationship manager for prime buyers." },
        { name: "State Bank of India", lenderType: "Bank", color: "#3b5a9b", minMonthlyIncome: 25000, maxFoir: 50, minCibil: 700, maxAgeAtMaturity: 70, minTenure: 60, maxTenure: 360, rateBps: 825, processingFeeBps: 35, maxLtv: 90, minPropertyValue: 1000000, maxLoanAmount: 75000000, employmentTypes: "Salaried", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: false, approvalDays: 14, notes: "Competitive floating rate for salaried applicants; longer maturity age supports younger buyers." },
        { name: "ICICI Bank", lenderType: "Bank", color: "#b45a2b", minMonthlyIncome: 50000, maxFoir: 55, minCibil: 730, maxAgeAtMaturity: 67, minTenure: 60, maxTenure: 360, rateBps: 840, processingFeeBps: 50, maxLtv: 85, minPropertyValue: 2500000, maxLoanAmount: 100000000, employmentTypes: "Salaried,Self-employed,Business owner", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: true, approvalDays: 7, notes: "Fast digital sanction with support for business-owner income assessment." },
        { name: "Axis Bank", lenderType: "Bank", color: "#8a2f52", minMonthlyIncome: 35000, maxFoir: 52, minCibil: 710, maxAgeAtMaturity: 65, minTenure: 60, maxTenure: 360, rateBps: 855, processingFeeBps: 45, maxLtv: 85, minPropertyValue: 1800000, maxLoanAmount: 75000000, employmentTypes: "Salaried,Self-employed", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: false, approvalDays: 9, notes: "Balanced policy with co-applicant income considered for eligibility." },
        { name: "Kotak Mahindra Bank", lenderType: "Bank", color: "#c4382f", minMonthlyIncome: 45000, maxFoir: 55, minCibil: 740, maxAgeAtMaturity: 65, minTenure: 60, maxTenure: 300, rateBps: 845, processingFeeBps: 40, maxLtv: 85, minPropertyValue: 2500000, maxLoanAmount: 90000000, employmentTypes: "Salaried,Self-employed,Business owner", propertyTypes: "Apartment,Villa", nriAllowed: true, approvalDays: 6, notes: "Premium service for business owners; quicker sanction on completed projects." },
        { name: "Bajaj Housing Finance", lenderType: "NBFC", color: "#0d6e78", minMonthlyIncome: 30000, maxFoir: 58, minCibil: 690, maxAgeAtMaturity: 70, minTenure: 60, maxTenure: 360, rateBps: 865, processingFeeBps: 60, maxLtv: 90, minPropertyValue: 1200000, maxLoanAmount: 80000000, employmentTypes: "Salaried,Self-employed,Business owner", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: true, approvalDays: 5, notes: "More flexible credit floor and faster processing for self-employed applicants." },
        { name: "LIC Housing Finance", lenderType: "Housing finance", color: "#2d7c5c", minMonthlyIncome: 28000, maxFoir: 50, minCibil: 700, maxAgeAtMaturity: 70, minTenure: 60, maxTenure: 360, rateBps: 850, processingFeeBps: 25, maxLtv: 90, minPropertyValue: 1200000, maxLoanAmount: 75000000, employmentTypes: "Salaried,Self-employed", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: false, approvalDays: 15, notes: "Low processing fee with strong tenure flexibility for self-employed buyers." },
        { name: "Aditya Birla Housing", lenderType: "NBFC", color: "#6a529b", minMonthlyIncome: 35000, maxFoir: 54, minCibil: 720, maxAgeAtMaturity: 68, minTenure: 60, maxTenure: 300, rateBps: 855, processingFeeBps: 55, maxLtv: 85, minPropertyValue: 2000000, maxLoanAmount: 70000000, employmentTypes: "Salaried,Self-employed,Business owner", propertyTypes: "Apartment,Villa,Townhouse", nriAllowed: true, approvalDays: 7, notes: "Works well for higher-value properties and NRI applicants." },
      ]);
    }
    const demoDone = await tx.select({ key: migrations.key }).from(migrations).where(eq(migrations.key, "loan_demo_v1")).limit(1);
    if (demoDone.length) return;
    const roster = await tx.select().from(clients).orderBy(clients.id).limit(48);
    if (!roster.length) { await tx.insert(migrations).values({ key: "loan_demo_v1" }); return; }
    const selected = roster.filter((_, i) => i % 5 !== 4).slice(0, 30);
    for (let i = 0; i < selected.length; i++) {
      const c = selected[i];
      const income = Math.max(90000, Math.round((c.budget * 0.011 * [1.15, 1, 0.92, 0.82][i % 4]) / 1000) * 1000);
      await tx.update(clients).set({
        loanRequired: true,
        monthlyIncome: income,
        coApplicantIncome: i % 4 === 0 ? Math.round((income * 0.35) / 1000) * 1000 : 0,
        existingEmi: i % 5 === 0 ? Math.round((income * 0.06) / 1000) * 1000 : 0,
        employmentType: i % 6 === 0 ? "Self-employed" : i % 11 === 0 ? "Business owner" : "Salaried",
        creditScore: 665 + ((c.id * 13) % 146),
        downPayment: Math.round((c.budget * (0.16 + (i % 4) * 0.03)) / 100000) * 100000,
        age: 27 + ((c.id * 5) % 26),
        loanTenure: [240, 300, 360, 180][i % 4],
        nri: i % 13 === 0,
        loanNotes: i % 4 === 0 ? "Co-applicant spouse will join the application." : "",
      }).where(eq(clients.id, c.id));
      await tx.insert(loanDocuments).values(LOAN_DOC_CHECKLIST.map((d, n) => ({
        clientId: c.id, category: d.category, name: d.name,
        status: n === 0 || (i % 4 === 0 && n < 3) ? "Verified" : n < 2 || (i % 3 === 0 && n < 4) ? "Uploaded" : "Pending",
        fileName: n < 2 || (i % 4 === 0 && n < 3) ? "sample-document.txt" : "",
        mimeType: n < 2 || (i % 4 === 0 && n < 3) ? "text/plain" : "",
        size: n < 2 || (i % 4 === 0 && n < 3) ? 78 : 0,
        data: n < 2 || (i % 4 === 0 && n < 3) ? Buffer.from("EstateFlow sample loan document. Contains no personal data.").toString("base64") : "",
        notes: n === 0 ? "Sample document included with the demonstration workspace." : "",
        uploadedById: n < 2 ? roster[0]?.ownerId ?? null : null,
        verifiedById: n === 0 ? roster[0]?.ownerId ?? null : null,
        verifiedAt: n === 0 ? new Date().toISOString() : null,
      })));
      if (i < 9) {
        const allLenders = await tx.select().from(lenders);
        const lender = allLenders[i % allLenders.length];
        const amount = Math.round((c.budget - (c.downPayment || 0)) / 100000) * 100000;
        const rate = lender.rateBps;
        const tenure = c.loanTenure;
        const r = rate / 120000;
        const emi = Math.round((amount * r * Math.pow(1 + r, tenure)) / (Math.pow(1 + r, tenure) - 1));
        const status = ["Documents pending", "Submitted", "Under review", "Sanctioned", "Documents pending", "Disbursed", "Under review", "Documents pending", "Submitted"][i];
        const [application] = await tx.insert(loanApplications).values({
          clientId: c.id, lenderId: lender.id, status,
          requestedAmount: amount, eligibleAmount: amount, tenureMonths: tenure,
          rateBps: rate, emi, foir: 0, ltv: Math.round((amount / Math.max(1, c.budget)) * 100),
          creditScore: c.creditScore, monthlyIncome: c.monthlyIncome + c.coApplicantIncome,
          employmentType: c.employmentType, downPayment: c.downPayment,
          eligibilityScore: 60 + i * 3, approvalDays: lender.approvalDays,
          sanctionedAmount: ["Sanctioned", "Disbursed"].includes(status) ? amount : 0,
          notes: i === 0 ? "Awaiting latest bank statement from the client." : "",
          createdById: c.ownerId, createdAt: new Date(Date.now() - (i + 2) * 86400000).toISOString(),
        }).returning();
        await tx.update(loanDocuments).set({ applicationId: application.id }).where(and(eq(loanDocuments.clientId, c.id), sql`${loanDocuments.applicationId} is null`));
      }
    }
    await tx.insert(migrations).values({ key: "loan_demo_v1" });
    await tx.insert(audit).values({ actorName: "System", action: "Home-loan desk enabled", detail: "Illustrative lender norms and 30 loan-ready client profiles configured." });
  });
}
async function seed() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(851933)`);
    if ((await tx.select({ id: settings.id }).from(settings).limit(1)).length)
      return;
    await tx.insert(settings).values({ id: 1 });
    if (privateAccessEnabled()) {
      const roster = accounts()
        .map((a) => ({ name: a.name, email: a.email, role: a.role }))
        .sort(
          (a, b) => Number(b.role === "Admin") - Number(a.role === "Admin"),
        );
      await tx
        .insert(members)
        .values(
          roster.length
            ? roster
            : [
                {
                  name: "Workspace administrator",
                  email: "admin@estateflow.local",
                  role: "Admin",
                },
              ],
        );
      return;
    }
    const team = await tx
      .insert(members)
      .values([
        {
          name: "Alex Morgan",
          email: "alex@horizon.example",
          role: "Admin",
          color: "sage",
        },
        {
          name: "Priya Sharma",
          email: "priya@horizon.example",
          role: "Staff",
          color: "violet",
        },
        {
          name: "Daniel Carter",
          email: "daniel@horizon.example",
          role: "Channel Partner",
          color: "blue",
        },
        {
          name: "Maya Patel",
          email: "maya@horizon.example",
          role: "Staff",
          color: "peach",
        },
      ])
      .returning();
    const inventory = await tx
      .insert(properties)
      .values([
        {
          name: "Palm Grove Villas",
          location: "Whitefield",
          city: "Bengaluru",
          price: 18500000,
          beds: 3,
          baths: 3,
          area: 2450,
          type: "Villa",
          image: "/images/palm-grove.jpg",
          description:
            "A light-filled contemporary villa with a private pool, landscaped gardens, and generous indoor-outdoor living spaces.",
        },
        {
          name: "Skyline Residences",
          location: "Hebbal",
          price: 9800000,
          beds: 2,
          baths: 2,
          area: 1420,
          type: "Apartment",
          image: "/images/skyline.jpg",
          description:
            "Elevated city living with open terraces, a residents’ clubhouse, and easy access to the airport road.",
        },
        {
          name: "The Cedar House",
          location: "Sarjapur",
          price: 14200000,
          beds: 3,
          baths: 3,
          area: 1980,
          type: "Townhouse",
          image: "/images/cedar.jpg",
          description:
            "Thoughtfully designed family homes in a quiet, tree-lined community close to the city’s technology corridor.",
        },
        {
          name: "Parkside Heights",
          location: "Whitefield",
          price: 7800000,
          beds: 2,
          baths: 2,
          area: 1280,
          type: "Apartment",
          image: "/images/parkside.jpg",
          description:
            "A modern apartment with park views, seamless metro connectivity, and a welcoming neighborhood.",
        },
        {
          name: "Olive Garden Estate",
          location: "Devanahalli",
          price: 24500000,
          beds: 4,
          baths: 4,
          area: 3200,
          type: "Villa",
          image: "/images/olive.jpg",
          description:
            "An expansive garden residence with a pool and private entertaining terrace in North Bengaluru.",
        },
        {
          name: "Brookfield Avenue",
          location: "Indiranagar",
          price: 11500000,
          beds: 3,
          baths: 2,
          area: 1675,
          type: "Apartment",
          image: "/images/brookfield.jpg",
          description:
            "A bright urban retreat with spacious balconies, premium finishes, and walkable cafés and shops.",
        },
      ])
      .returning();
    const now = new Date();
    const first = [
      "Aarav",
      "Sophia",
      "Rohan",
      "Ananya",
      "Ethan",
      "Isha",
      "Vikram",
      "Olivia",
      "Arjun",
      "Maya",
      "Daniel",
      "Diya",
      "Rehan",
      "Emma",
      "Karan",
      "Sara",
      "Neel",
      "Ava",
      "Aditya",
      "Liam",
      "Nisha",
      "Kabir",
      "Sarah",
      "Jay",
    ];
    const last = [
      "Mehta",
      "Wilson",
      "Kapoor",
      "Shah",
      "Brooks",
      "Patel",
      "Desai",
      "Bennett",
      "Rao",
      "Sullivan",
      "Singh",
      "Reed",
      "Joshi",
      "Taylor",
      "Verma",
      "Hayes",
      "Gupta",
      "Clark",
      "Iyer",
      "Parker",
      "Malik",
      "Lewis",
      "Roy",
      "Martin",
      "Nair",
      "Morris",
      "Kumar",
      "Collins",
      "Sharma",
      "Ellis",
      "Das",
      "Jain",
    ];
    const counts = [108, 148, 124, 202, 220, 248];
    let seq = 0;
    for (let m = 0; m < 6; m++) {
      const month = new Date(now.getFullYear(), now.getMonth() - (5 - m), 1);
      const end =
        m === 5
          ? now.getTime()
          : +new Date(month.getFullYear(), month.getMonth() + 1, 1) - 1;
      const total = counts[m];
      const rows: (typeof leads.$inferInsert)[] = [];
      const share = [0.44, 0.28, 0.18, 0.1];
      for (let i = 0; i < total; i++, seq++) {
        const person = m === 5 && i < 8 ? i : seq;
        const name = `${first[person % first.length]} ${last[(Math.floor(person / first.length) + person) % last.length]}`;
        const p = inventory[(i * 5 + m) % inventory.length];
        const stageValue = (i * 73) % total;
        const stage =
          stageValue < Math.round(total * 0.05)
            ? "Deal closed"
            : stageValue < Math.round(total * 0.18)
              ? "Site visit"
              : stageValue < Math.round(total * 0.53)
                ? "Interested"
                : "New";
        const progress = (i + 0.3) / total;
        const split = [0.61, 0.42, 0.54, 0.38, 0.59, 0.61][m];
        const weighted =
          progress < split
            ? (0.5 * progress) / split
            : 0.5 + (0.5 * (progress - split)) / (1 - split);
        const createdAt = new Date(
          Math.max(+month, end - weighted * (end - +month)),
        ).toISOString();
        const src = ((i * 47 + 11) % 100) / 100;
        const source =
          SOURCES[
            src < share[0]
              ? 0
              : src < share[0] + share[1]
                ? 1
                : src < 0.9
                  ? 2
                  : 3
          ];
        const contact =
          m === 5 && i >= 12 && i < 22
            ? new Date(+now - DAY * 3).toISOString()
            : createdAt;
        rows.push({
          name,
          email: `${name.toLowerCase().replace(" ", ".")}${seq}@example.com`,
          phone: `+155501${String(seq).padStart(5, "0")}`,
          source: m === 5 && i < 5 ? SOURCES[[0, 1, 2, 3, 0][i]] : source,
          stage:
            m === 5 && i < 5
              ? ["New", "Interested", "Site visit", "New", "Interested"][i]
              : stage,
          budget: p.price + 1500000,
          location: p.location,
          beds: p.beds,
          area: p.area - 200,
          memberId: team[i % team.length].id,
          color: COLORS[person % COLORS.length],
          unread: m === 5 && i < 24,
          consent: true,
          demo: true,
          createdAt,
          lastContactAt: contact,
          lastInboundAt: contact,
          lastFollowupAt:
            m === 5 && i < 22 ? null : new Date(+now - 60000).toISOString(),
        });
      }
      const inserted = await tx.insert(leads).values(rows).returning();
      if (m === 5) {
        const upcoming = new Date(now);
        upcoming.setHours(now.getHours() + 2, 30, 0, 0);
        const vrows = Array.from({ length: 32 }, (_, i) => {
          const date = new Date(+upcoming + (i * DAY) / (i < 3 ? 1 : 2));
          if (i > 5)
            date.setTime(+now - (i - 5) * Math.min(DAY, (+now - +month) / 30));
          return {
            leadId: inserted[i === 0 ? 2 : i + 3].id,
            propertyId: inventory[i % inventory.length].id,
            scheduledAt: date.toISOString(),
            status: i < 6 ? "Scheduled" : "Completed",
            note:
              i === 0
                ? "Meet at the main entrance. Ask for the sales lounge."
                : "",
          };
        });
        await tx.insert(visits).values(vrows);
        await tx.insert(activities).values(
          inserted.slice(0, 20).flatMap((l, i) => [
            {
              leadId: l.id,
              kind: "event",
              body: `Lead captured from ${l.source}.`,
              createdAt: l.createdAt,
            },
            {
              leadId: l.id,
              kind: "note",
              body:
                i % 2
                  ? "Looking for a well-connected home with natural light. Prefers a weekend visit."
                  : "Interested in a move-in-ready home. Share options that match the saved requirements.",
              createdAt: new Date(
                Math.min(+now, Date.parse(l.createdAt) + 120000),
              ).toISOString(),
            },
          ]),
        );
      }
    }
  });
}
export async function loadWorkspace(memberId?: number): Promise<Workspace> {
  await ensureWorkspace();
  const team = await db.select().from(members).orderBy(members.id);
  const currentMember = team.find((m) => m.id === memberId) || team[0];
  const [roleRows, profile, integrationRows] = await Promise.all([
    db.select().from(permissions),
    db.select().from(business).where(eq(business.id, 1)),
    db.select().from(integrations),
  ]);
  const fallback = currentMember.role === "Admin" ? adminPermission() : defaultPermission(currentMember.role);
  const perms = roleRows.find((r) => r.role === currentMember.role) || fallback;
  const scoped = currentMember.role !== "Admin";
  const list = await db
    .select()
    .from(leads)
    .where(scoped ? eq(leads.memberId, currentMember.id) : undefined)
    .orderBy(desc(leads.createdAt), desc(leads.id));
  const ids = list.map((l) => l.id);
  const [inventory, calendar, history, prefs, clientList, auditLog, lenderList] = await Promise.all([
    db.select().from(properties).orderBy(properties.id),
    db.select().from(visits).where(scoped ? inArray(visits.leadId, ids) : undefined).orderBy(visits.scheduledAt),
    db.select().from(activities).where(scoped ? inArray(activities.leadId, ids) : undefined).orderBy(desc(activities.createdAt)).limit(3000),
    db.select().from(settings).where(eq(settings.id, 1)),
    db.select().from(clients).where(perms.viewAllClients ? undefined : eq(clients.ownerId, currentMember.id)).orderBy(desc(clients.updatedAt)),
    perms.manageAccess ? db.select().from(audit).orderBy(desc(audit.createdAt)).limit(120) : Promise.resolve([] as (typeof audit.$inferSelect)[]),
    db.select().from(lenders).orderBy(lenders.id),
  ]);
  const visibleClientIds = clientList.map((c) => c.id);
  const [loanApps, loanDocs] = await Promise.all([
    perms.manageLoans
      ? db.select().from(loanApplications).where(scoped && !perms.viewAllClients ? inArray(loanApplications.clientId, visibleClientIds) : undefined).orderBy(desc(loanApplications.updatedAt))
      : Promise.resolve([] as (typeof loanApplications.$inferSelect)[]),
    perms.viewDocuments
      ? db.select({ id: loanDocuments.id, clientId: loanDocuments.clientId, applicationId: loanDocuments.applicationId, category: loanDocuments.category, name: loanDocuments.name, status: loanDocuments.status, fileName: loanDocuments.fileName, mimeType: loanDocuments.mimeType, size: loanDocuments.size, notes: loanDocuments.notes, uploadedById: loanDocuments.uploadedById, verifiedById: loanDocuments.verifiedById, verifiedAt: loanDocuments.verifiedAt, createdAt: loanDocuments.createdAt, updatedAt: loanDocuments.updatedAt }).from(loanDocuments).where(scoped && !perms.viewAllClients ? inArray(loanDocuments.clientId, visibleClientIds) : undefined).orderBy(desc(loanDocuments.updatedAt))
      : Promise.resolve([] as Omit<typeof loanDocuments.$inferSelect, "data">[]),
  ]);
  const base = profile[0];
  return {
    privateAccess: privateAccessEnabled(),
    leads: list,
    clients: clientList,
    properties: inventory,
    visits: calendar,
    activities: history,
    members: team,
    currentMember,
    settings: prefs[0],
    permissions: perms,
    permissionsByRole: roleRows.length ? roleRows : [fallback],
    lenders: lenderList,
    loanApplications: loanApps,
    loanDocuments: loanDocs,
    business: { ...(base as typeof business.$inferSelect), completion: businessCompletion(base) },
    integrations: integrationRows,
    audit: auditLog,
    now: new Date().toISOString(),
    connections: {
      "Meta Ads": !!(process.env.META_ACCESS_TOKEN && process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
      "Google Ads": !!process.env.GOOGLE_LEAD_KEY,
      Website: !!process.env.LEAD_WEBHOOK_SECRET,
      "Property portal": !!process.env.LEAD_WEBHOOK_SECRET,
      WhatsApp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
    },
  };
}
export async function getMember(memberId?: number) {
  const team = await db.select().from(members).orderBy(members.id);
  return team.find((m) => m.id === memberId) || team[0];
}
export async function eligibleLeads() {
  return db
    .select()
    .from(leads)
    .where(and(eq(leads.consent, true), ne(leads.stage, "Deal closed")));
}
