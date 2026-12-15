import { db } from "@/db";
import {
  audit,
  lenders,
  loanApplications,
  loanProfiles,
  vaultDocuments,
} from "@/db/schema";
import {
  clean,
  financeContext,
  financeEvent,
  financeFailure,
  guardOrigin,
  normalizeLoan,
  numberInput,
  requireCondition,
  saveLoanProfile,
} from "@/lib/finance-service";
import { documentColumns } from "@/lib/finance-store";
import { evaluateLender } from "@/lib/loan-eligibility";
import {
  APPLICATION_STAGES,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  EMPLOYMENTS,
  PROPERTY_TYPES,
  PURPOSES,
  csvList,
  docReadiness,
} from "@/lib/loan-model";
import { VERTICALS } from "@/lib/operations-model";
import { loadWorkspace } from "@/lib/workspace";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
export async function POST(req: NextRequest) {
  try {
    guardOrigin(req);
    const ctx = await financeContext(req);
    const { action, payload: p = {} } = await req.json();
    let id: number | undefined;
    let message = "Changes saved";
    if (action === "loan.save") {
      ctx.loanAccess();
      ctx.allow("manageLoans");
      const c = await ctx.client(numberInput(p.clientId, "Client", 1));
      const saved = await saveLoanProfile(c.id, normalizeLoan(p), ctx.user);
      id = saved.id;
      message = "Loan profile saved — lender matches recalculated";
    } else if (action === "lender.save") {
      ctx.allow("manageLenders");
      const name = clean(p.name, 100);
      requireCondition(name.length > 1, "Enter the lender’s name.");
      const employments = csvList(clean(p.employments, 200)),
        propertyTypes = csvList(clean(p.propertyTypes, 200)),
        docs = csvList(clean(p.requiredDocuments, 500));
      const purposes = csvList(clean(p.purposes, 200));
      requireCondition(
        purposes.length && purposes.every((v) => PURPOSES.includes(v as never)),
        "Select supported loan purposes.",
      );
      requireCondition(
        employments.length &&
          employments.every((v) => EMPLOYMENTS.includes(v as never)),
        "Select supported employment types.",
      );
      requireCondition(
        propertyTypes.length &&
          propertyTypes.every((v) => PROPERTY_TYPES.includes(v as never)),
        "Select supported property types.",
      );
      requireCondition(
        docs.length && docs.every((v) => DOCUMENT_TYPES.includes(v as never)),
        "Select valid required document categories.",
      );
      const values = {
        name,
        purposes: purposes.join(", "),
        kind: ["Bank", "Housing finance", "NBFC", "Financer"].includes(p.kind)
          ? p.kind
          : "Bank",
        product: clean(p.product, 120) || "Home loan",
        rateBps: numberInput(
          Number(p.rate) * 100,
          "Interest rate (basis points)",
          100,
          3000,
        ),
        feeBps: numberInput(
          Number(p.fee) * 100,
          "Processing fee (basis points)",
          0,
          500,
        ),
        minCreditScore: numberInput(
          p.minCreditScore,
          "Minimum credit score",
          300,
          900,
        ),
        minMonthlyIncome: numberInput(
          p.minMonthlyIncome,
          "Minimum income",
          1000,
          20000000,
        ),
        maxFoir: numberInput(p.maxFoir, "Maximum FOIR", 10, 80),
        maxLtv: numberInput(p.maxLtv, "Maximum LTV", 10, 95),
        minAge: numberInput(p.minAge, "Minimum age", 18, 60),
        maxAgeAtMaturity: numberInput(
          p.maxAgeAtMaturity,
          "Maturity age",
          21,
          85,
        ),
        minEmploymentMonths: numberInput(
          p.minEmploymentMonths,
          "Work history",
          0,
          120,
        ),
        maxTenureYears: numberInput(p.maxTenureYears, "Maximum tenure", 1, 35),
        minAmount: numberInput(
          p.minAmount,
          "Minimum amount",
          50000,
          1000000000,
        ),
        maxAmount: numberInput(
          p.maxAmount,
          "Maximum amount",
          50000,
          2000000000,
        ),
        employments: employments.join(", "),
        propertyTypes: propertyTypes.join(", "),
        requiredDocuments: docs.join(", "),
        cities: clean(p.cities, 400) || "All cities",
        contactName: clean(p.contactName, 100),
        contactEmail: clean(p.contactEmail, 200),
        turnaroundDays: numberInput(p.turnaroundDays, "Turnaround", 1, 90),
        notes: clean(p.notes, 2000),
        active: p.active !== false,
        reviewedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      requireCondition(
        values.maxAmount >= values.minAmount,
        "Maximum loan must be at least the minimum.",
      );
      requireCondition(
        values.maxAgeAtMaturity > values.minAge,
        "Maturity age must exceed minimum applicant age.",
      );
      requireCondition(
        !values.contactEmail ||
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.contactEmail),
        "Enter a valid lender contact email.",
      );
      if (p.id) {
        const [existing] = await db
          .select()
          .from(lenders)
          .where(eq(lenders.id, numberInput(p.id, "Lender", 1)));
        requireCondition(existing, "Lender not found.", 404);
        await db.update(lenders).set(values).where(eq(lenders.id, existing.id));
        id = existing.id;
      } else {
        const [created] = await db.insert(lenders).values(values).returning();
        id = created.id;
      }
      await db
        .insert(audit)
        .values({
          actorId: ctx.user.id,
          actorName: ctx.user.name,
          action: "Lender norms updated",
          detail: `${values.name}: eligibility norms updated. Client matches recalculate from the current policy.`,
        });
      message = "Lender policy saved — matches now use these norms";
    } else if (action === "lender.toggle") {
      ctx.allow("manageLenders");
      const lenderId = numberInput(p.id, "Lender", 1);
      await db
        .update(lenders)
        .set({ active: p.active === true, updatedAt: new Date().toISOString() })
        .where(eq(lenders.id, lenderId));
      message = p.active
        ? "Lender activated for matching"
        : "Lender paused — excluded from new matches";
    } else if (action === "loan.application.create") {
      ctx.loanAccess();
      ctx.allow("manageLoans");
      const c = await ctx.client(numberInput(p.clientId, "Client", 1));
      const [profile] = await db
        .select()
        .from(loanProfiles)
        .where(eq(loanProfiles.clientId, c.id));
      const [lender] = await db
        .select()
        .from(lenders)
        .where(eq(lenders.id, numberInput(p.lenderId, "Lender", 1)));
      requireCondition(
        c.homeLoan && profile,
        "Complete the client’s loan intake first.",
      );
      requireCondition(
        profile.consent,
        "Record the client’s consent before creating an application.",
      );
      requireCondition(lender?.active, "This lender is not currently active.");
      const match = evaluateLender(profile, lender);
      requireCondition(
        match.status === "Strong match",
        "Complete the intake and resolve any failed policy checks before creating a lender application.",
      );
      const [app] = await db
        .insert(loanApplications)
        .values({
          clientId: c.id,
          lenderId: lender.id,
          requestedAmount: profile.requestedAmount,
          rateBps: lender.rateBps,
          tenureYears: profile.tenureYears,
          createdById: ctx.user.id,
        })
        .onConflictDoNothing()
        .returning();
      requireCondition(
        app,
        "This client already has an application with this lender. Open Applications to update it.",
        409,
      );
      id = app.id;
      await financeEvent(
        c.id,
        ctx.user,
        "application",
        `A local application draft was opened for ${lender.name}. Nothing has been sent to the lender.`,
      );
      message = "Application draft created — no lender submission made";
    } else if (action === "loan.application.update") {
      ctx.loanAccess();
      ctx.allow("manageLoans");
      const [app] = await db
        .select()
        .from(loanApplications)
        .where(eq(loanApplications.id, numberInput(p.id, "Application", 1)));
      requireCondition(app, "Application not found.", 404);
      const c = await ctx.client(app.clientId);
      requireCondition(
        APPLICATION_STAGES.includes(p.status),
        "Choose a valid application stage.",
      );
      const transitions: Record<string, string[]> = {
        Draft: ["Documents pending", "Ready for submission", "Withdrawn"],
        "Documents pending": ["Draft", "Ready for submission", "Withdrawn"],
        "Ready for submission": ["Documents pending", "Submitted", "Withdrawn"],
        Submitted: ["Under review", "Declined", "Withdrawn"],
        "Under review": [
          "Documents pending",
          "Sanctioned",
          "Declined",
          "Withdrawn",
        ],
        Sanctioned: ["Disbursed", "Withdrawn"],
        Disbursed: [],
        Declined: ["Draft"],
        Withdrawn: ["Draft"],
      };
      requireCondition(
        p.status === app.status || transitions[app.status]?.includes(p.status),
        "That stage change is not available. Follow the application workflow.",
      );
      const [profile] = await db
        .select()
        .from(loanProfiles)
        .where(eq(loanProfiles.clientId, c.id));
      const [lender] = await db
        .select()
        .from(lenders)
        .where(eq(lenders.id, app.lenderId));
      requireCondition(
        profile && lender,
        "Loan intake or lender policy missing.",
      );
      if (["Ready for submission", "Submitted"].includes(p.status)) {
        requireCondition(
          lender.active,
          "Reactivate this lender before preparing a submission.",
        );
        requireCondition(
          evaluateLender(profile, lender).status === "Strong match",
          "Resolve missing information or failed lender checks before submission.",
        );
        const docs = await db
          .select(documentColumns)
          .from(vaultDocuments)
          .where(eq(vaultDocuments.clientId, c.id));
        requireCondition(
          docReadiness(
            profile,
            docs.filter((d) => c.demo || !d.demo),
            lender,
          ).complete,
          "Every required document must be verified and unexpired before marking this application ready or submitted.",
        );
        requireCondition(
          profile.requestedAmount === app.requestedAmount &&
            profile.tenureYears === app.tenureYears &&
            lender.rateBps === app.rateBps,
          "This draft’s financing snapshot has changed. Save it as Draft first to refresh its amount, rate and tenure.",
        );
      }
      const reference = clean(p.reference, 120);
      if (
        ["Submitted", "Under review", "Sanctioned", "Disbursed"].includes(
          p.status,
        )
      )
        requireCondition(
          reference,
          "Add the actual lender’s reference number for this stage.",
        );
      const sanctioned = numberInput(
        p.sanctionedAmount,
        "Sanctioned amount",
        0,
        app.requestedAmount,
      );
      if (["Sanctioned", "Disbursed"].includes(p.status))
        requireCondition(
          sanctioned > 0,
          "Record a sanctioned amount before this stage.",
        );
      const snapshot =
        p.status === "Draft"
          ? {
              requestedAmount: profile.requestedAmount,
              rateBps: lender.rateBps,
              tenureYears: profile.tenureYears,
            }
          : {};
      await db
        .update(loanApplications)
        .set({
          ...snapshot,
          status: p.status,
          reference,
          notes: clean(p.notes, 3000),
          sanctionedAmount: sanctioned,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(loanApplications.id, app.id));
      await financeEvent(
        c.id,
        ctx.user,
        "application",
        `${lender.name} application updated from ${app.status} to ${p.status}. Advisor-tracked status; no automatic bank submission.`,
      );
      message = "Application tracking updated";
    } else if (action === "document.review" || action === "document.delete") {
      ctx.allow("viewVault");
      ctx.allow("reviewDocuments");
      const [doc] = await db
        .select(documentColumns)
        .from(vaultDocuments)
        .where(eq(vaultDocuments.id, numberInput(p.id, "Document", 1)));
      requireCondition(doc, "Document not found.", 404);
      await ctx.client(doc.clientId);
      if (action === "document.delete") {
        await db.delete(vaultDocuments).where(eq(vaultDocuments.id, doc.id));
        await financeEvent(
          doc.clientId,
          ctx.user,
          "document",
          `${doc.category} file removed from the vault.`,
        );
        message = "Document permanently deleted";
      } else {
        requireCondition(
          DOCUMENT_STATUSES.includes(p.status),
          "Choose a valid review outcome.",
        );
        const note = clean(p.note, 1500);
        requireCondition(
          p.status !== "Needs correction" || note,
          "Add a note explaining the correction needed.",
        );
        requireCondition(
          p.status !== "Verified" ||
            !doc.expiresAt ||
            Date.parse(doc.expiresAt) > Date.now(),
          "An expired document cannot be verified. Upload an updated copy.",
        );
        await db
          .update(vaultDocuments)
          .set({
            status: p.status,
            note,
            reviewedById: ctx.user.id,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(vaultDocuments.id, doc.id));
        await financeEvent(
          doc.clientId,
          ctx.user,
          "document",
          `${doc.category} marked ${p.status.toLowerCase()}.`,
        );
        message = "Document review saved";
      }
    } else throw new Error("Unknown finance action");
    return Response.json({
      ok: true,
      id,
      message,
      data: await loadWorkspace(ctx.user.id),
    });
  } catch (error) {
    return financeFailure(error);
  }
}
