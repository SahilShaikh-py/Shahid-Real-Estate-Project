import { db } from "@/db";
import {
  clients,
  financeEvents,
  lenders,
  loanApplications,
  loanProfiles,
  members,
  permissions,
  settings,
  vaultDocuments,
} from "@/db/schema";
import { desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { privateAccessEnabled } from "./access";
import type { FinanceData } from "./loan-model";
import { requiredDocs } from "./loan-model";
import {
  adminPermission,
  defaultPermission,
  type Permission,
} from "./permissions";
import { checksum, samplePdf, vaultConfigured } from "./vault";

export const documentColumns = (() => {
  const { payload, checksum: hash, ...safe } = getTableColumns(vaultDocuments);
  void payload;
  void hash;
  return safe;
})();
export async function ensureFinance() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(851947)`);
    const [state] = await tx.select().from(settings).where(eq(settings.id, 1));
    if (state?.financeInitialized) return;
    for (const role of ["Admin", "Staff", "Channel Partner"]) {
      const p = role === "Admin" ? adminPermission() : defaultPermission(role);
      await tx
        .update(permissions)
        .set({
          viewLoans: p.viewLoans,
          manageLoans: p.manageLoans,
          manageLenders: p.manageLenders,
          viewVault: p.viewVault,
          uploadDocuments: p.uploadDocuments,
          reviewDocuments: p.reviewDocuments,
        })
        .where(eq(permissions.role, role));
    }
    if (!privateAccessEnabled()) {
      const rows = await tx
        .insert(lenders)
        .values([
          {
            name: "Evergreen Bank",
            kind: "Bank",
            product: "Evergreen Home Advantage",
            color: "sage",
            demo: true,
            rateBps: 835,
            minCreditScore: 750,
            minMonthlyIncome: 35000,
            maxFoir: 55,
            maxLtv: 80,
            maxAgeAtMaturity: 65,
            feeBps: 35,
            turnaroundDays: 5,
            cities: "All cities",
            notes:
              "Illustrative policy. Salaried and professional borrowers; subject to legal and technical checks.",
          },
          {
            name: "Crestline Housing",
            kind: "Housing finance",
            product: "Crestline Flexi Home",
            color: "violet",
            demo: true,
            rateBps: 865,
            minCreditScore: 700,
            minMonthlyIncome: 25000,
            maxFoir: 60,
            maxLtv: 85,
            maxAgeAtMaturity: 70,
            feeBps: 50,
            turnaroundDays: 7,
            employments: "Salaried, Self-employed, Professional",
            notes:
              "Illustrative flexible underwriting. Actual sanction remains at the lender’s discretion.",
          },
          {
            name: "Northstar Bank",
            kind: "Bank",
            product: "Northstar Prime Living",
            color: "blue",
            demo: true,
            rateBps: 825,
            minCreditScore: 780,
            minMonthlyIncome: 60000,
            maxFoir: 50,
            maxLtv: 75,
            maxAgeAtMaturity: 65,
            feeBps: 25,
            turnaroundDays: 6,
            employments: "Salaried, Professional",
            minEmploymentMonths: 24,
            notes:
              "Illustrative premium borrower policy with lower maximum loan-to-value.",
          },
          {
            name: "Meridian Finance",
            kind: "NBFC",
            product: "Meridian Smart Home",
            color: "peach",
            demo: true,
            rateBps: 925,
            minCreditScore: 650,
            minMonthlyIncome: 22000,
            maxFoir: 65,
            maxLtv: 80,
            maxAgeAtMaturity: 70,
            feeBps: 100,
            turnaroundDays: 4,
            minEmploymentMonths: 6,
            notes:
              "Illustrative alternative financing policy, not a live offer.",
          },
          {
            name: "Civic Home Finance",
            kind: "Housing finance",
            product: "Civic First Home",
            color: "sand",
            demo: true,
            rateBps: 875,
            minCreditScore: 700,
            minMonthlyIncome: 30000,
            maxFoir: 55,
            maxLtv: 90,
            maxAgeAtMaturity: 65,
            feeBps: 50,
            turnaroundDays: 8,
            maxAmount: 7500000,
            cities: "Bengaluru, Hyderabad, Chennai, Pune",
            notes: "Illustrative first-home policy for smaller loan requests.",
          },
        ])
        .returning();
      const roster = await tx.select().from(members).orderBy(members.id);
      const book = await tx
        .select()
        .from(clients)
        .where(eq(clients.demo, true))
        .orderBy(clients.id)
        .limit(18);
      for (let i = 0; i < book.length; i++) {
        const client = book[i];
        const value = client.budget || 10000000;
        const amount =
          Math.round(
            (value * [0.7, 0.75, 0.8, 0.65, 0.9, 0.7][i % 6]) / 100000,
          ) * 100000;
        const profile = {
          clientId: client.id,
          requestedAmount: amount,
          propertyValue: value,
          monthlyIncome: Math.round(amount / 70 / 5000) * 5000 + 25000,
          coApplicantIncome: i % 5 === 0 ? 40000 : 0,
          existingEmi: [10000, 15000, 0, 8000][i % 4],
          creditScore: [782, 754, 718, 801, 689, 762][i % 6],
          age: [32, 29, 36, 41, 34, 30][i % 6],
          employment: i % 4 === 2 ? "Self-employed" : "Salaried",
          employmentMonths: 36 + i * 5,
          city: "Bengaluru",
          propertyType: "Apartment",
          tenureYears: i % 5 === 0 ? 25 : 20,
          consent: true,
          notes:
            "Sample financing case. Figures and documents are illustrative only.",
        };
        const [saved] = await tx
          .insert(loanProfiles)
          .values(profile)
          .returning();
        await tx
          .update(clients)
          .set({ homeLoan: true })
          .where(eq(clients.id, client.id));
        const categories = requiredDocs(saved);
        const count =
          i < 3
            ? categories.length
            : i < 9
              ? Math.max(2, categories.length - 2)
              : i % 3;
        for (let n = 0; n < count; n++) {
          const bytes = samplePdf(categories[n]);
          await tx
            .insert(vaultDocuments)
            .values({
              clientId: client.id,
              category: categories[n],
              name: `Sample - ${categories[n]}.pdf`,
              mimeType: "application/pdf",
              size: bytes.length,
              payload: bytes.toString("base64"),
              encrypted: false,
              checksum: checksum(bytes),
              demo: true,
              status:
                i < 3 || n < 2
                  ? "Verified"
                  : i === 5 && n === 2
                    ? "Needs correction"
                    : "Pending review",
              note:
                i === 5 && n === 2
                  ? "Sample review: upload a clearer, complete copy."
                  : "Sample file — no personal information.",
              uploadedById: client.ownerId || roster[0]?.id,
              reviewedById: i < 3 ? roster[0]?.id : null,
            });
        }
        if (i < 6)
          await tx
            .insert(loanApplications)
            .values({
              clientId: client.id,
              lenderId: rows[i % 3].id,
              status: [
                "Under review",
                "Sanctioned",
                "Submitted",
                "Documents pending",
                "Draft",
                "Documents pending",
              ][i],
              reference: i < 3 ? `DEMO-HL-${2026001 + i}` : "",
              requestedAmount: amount,
              sanctionedAmount: i === 1 ? amount : 0,
              rateBps: rows[i % 3].rateBps,
              tenureYears: saved.tenureYears,
              createdById: roster[0]?.id,
              notes:
                "Illustrative application tracked locally. No bank submission has been made.",
            });
        await tx
          .insert(financeEvents)
          .values({
            clientId: client.id,
            actorId: roster[0]?.id,
            actorName: roster[0]?.name || "System",
            kind: "profile",
            body: "Sample loan profile created; lender matches and document checklist generated.",
          });
      }
    }
    await tx
      .update(settings)
      .set({ financeInitialized: true })
      .where(eq(settings.id, 1));
  });
}
export async function loadFinance(
  clientIds: number[],
  p: Permission,
): Promise<FinanceData> {
  const canLoans = p.viewLoans && p.viewFinancials;
  const docsQuery = p.viewVault
    ? db
        .select(documentColumns)
        .from(vaultDocuments)
        .where(inArray(vaultDocuments.clientId, clientIds))
        .orderBy(desc(vaultDocuments.createdAt))
    : Promise.resolve([]);
  const [profiles, bankRows, applications, documents, events] =
    await Promise.all([
      canLoans
        ? db
            .select()
            .from(loanProfiles)
            .where(inArray(loanProfiles.clientId, clientIds))
        : Promise.resolve([]),
      canLoans || p.manageLenders
        ? db.select().from(lenders).orderBy(lenders.id)
        : Promise.resolve([]),
      canLoans
        ? db
            .select()
            .from(loanApplications)
            .where(inArray(loanApplications.clientId, clientIds))
            .orderBy(desc(loanApplications.updatedAt))
        : Promise.resolve([]),
      docsQuery,
      canLoans || p.viewVault
        ? db
            .select()
            .from(financeEvents)
            .where(inArray(financeEvents.clientId, clientIds))
            .orderBy(desc(financeEvents.createdAt))
            .limit(180)
        : Promise.resolve([]),
    ]);
  return {
    profiles,
    lenders: bankRows,
    applications,
    documents,
    events,
    vaultReady: vaultConfigured() && privateAccessEnabled(),
    privateWorkspace: privateAccessEnabled(),
  };
}
