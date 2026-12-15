import { db } from "@/db";
import {
  clients,
  financeEvents,
  loanProfiles,
  members,
  permissions,
} from "@/db/schema";
import { and, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { resolveViewer } from "./access";
import { EMPLOYMENTS, PROPERTY_TYPES, PURPOSES } from "./loan-model";
import { COLLATERALS, COMMODITIES, ENTITY_TYPES, LOAN_TYPES, VERTICALS } from "./operations-model";
import {
  adminPermission,
  defaultPermission,
  type Permission,
} from "./permissions";
import { ensureWorkspace } from "./workspace";
export class FinanceError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function requireCondition(
  ok: unknown,
  message: string,
  status = 400,
): asserts ok {
  if (!ok) throw new FinanceError(message, status);
}
export const clean = (v: unknown, max = 500) =>
  String(v ?? "")
    .trim()
    .slice(0, max);
export function numberInput(
  v: unknown,
  label: string,
  min = 0,
  max = 2000000000,
) {
  const n = v === "" || v === undefined || v === null ? 0 : Number(v);
  requireCondition(
    Number.isFinite(n) && n >= min && n <= max,
    `${label} must be between ${min.toLocaleString()} and ${max.toLocaleString()}.`,
  );
  return Math.round(n);
}
export function normalizeLoan(p: Record<string, unknown>) {
  const age = numberInput(p.age, "Age", 0, 80),
    creditScore = numberInput(p.creditScore, "Credit score", 0, 900);
  requireCondition(
    !age || age >= 18,
    "Applicant must be at least 18 years old.",
  );
  requireCondition(
    !creditScore || creditScore >= 300,
    "Enter a credit score from 300 to 900, or leave it blank.",
  );
  requireCondition(
    EMPLOYMENTS.includes(p.employment as never),
    "Choose an employment type.",
  );
  const vertical = VERTICALS.includes(p.vertical as never) ? String(p.vertical) : "Real estate";
  const business = vertical !== "Real estate";
  const loanMode = p.loanMode === "with-us" ? "with-us" : "standalone";
  const lastItrIncome = numberInput(p.lastItrIncome, "Last ITR income", 0, 2000000000);
  const agreementValue = numberInput(p.agreementValue, "Agreement value", 0, 2000000000);
  const loanType = clean(p.loanType, 40);
  const placeOfBusiness = clean(p.placeOfBusiness, 160);
  const propertyDetails = clean(p.propertyDetails, 1000);
  // Mandatory inputs depend on where the loan came from. Property and agreement
  // details are already on the deal when the loan is taken "with us".
  const missing: string[] = [];
  if (!creditScore) missing.push("Credit score (CIBIL)");
  if (!clean(p.employment)) missing.push("Type of employment");
  if (loanMode === "standalone" || business) {
    if (!numberInput(p.requestedAmount, "Loan requested", 0, 1000000000)) missing.push("Expected loan amount");
  }
  if (loanMode === "standalone" && !business) {
    if (!agreementValue) missing.push("Agreement value");
    if (!propertyDetails) missing.push("Property details");
  }
  if (business) {
    if (!LOAN_TYPES.includes(loanType as never)) missing.push("Type of loan");
    if (!placeOfBusiness) missing.push("Place of business");
    if (!agreementValue && !numberInput(p.propertyValue, "Collateral value", 0, 2000000000)) missing.push("Agreement / collateral value");
  }
  requireCondition(!missing.length, `Please complete the required details: ${missing.join(", ")}.`);
  if (!business)
    requireCondition(
      PROPERTY_TYPES.includes(p.propertyType as never),
      "Choose a property type.",
    );
  requireCondition(
    PURPOSES.includes(p.purpose as never),
    "Choose a loan purpose.",
  );
  // ITR income is annual; when monthly income is not given, derive it for eligibility checks.
  const monthlyIncome = numberInput(p.monthlyIncome, "Monthly income", 0, 20000000) || Math.min(20000000, Math.round(lastItrIncome / 12));
  const propertyValue = numberInput(p.propertyValue, "Property value", 0, 2000000000) || agreementValue;
  return {
    vertical,
    loanMode,
    lastItrIncome,
    agreementValue,
    propertyDetails,
    loanType: business ? loanType : "",
    placeOfBusiness: business ? placeOfBusiness : "",
    entityType: business && ENTITY_TYPES.includes(p.entityType as never) ? String(p.entityType) : "",
    businessName: business ? clean(p.businessName, 120) : "",
    annualTurnover: business ? numberInput(p.annualTurnover, "Annual turnover", 0, 2000000000) : 0,
    businessMonths: business ? numberInput(p.businessMonths, "Business vintage", 0, 720) : 0,
    commodity: vertical === "Agro produce" && COMMODITIES.includes(p.commodity as never) ? String(p.commodity) : "",
    collateralType: business && COLLATERALS.includes(p.collateralType as never) ? String(p.collateralType) : "",
    age,
    creditScore,
    employment: clean(p.employment),
    purpose: clean(p.purpose),
    propertyType: clean(p.propertyType),
    monthlyIncome,
    coApplicantIncome: numberInput(
      p.coApplicantIncome,
      "Co-applicant income",
      0,
      20000000,
    ),
    existingEmi: numberInput(p.existingEmi, "Existing EMI", 0, 20000000),
    employmentMonths: numberInput(
      p.employmentMonths,
      "Employment history",
      0,
      720,
    ),
    requestedAmount: numberInput(
      p.requestedAmount,
      "Loan requested",
      0,
      1000000000,
    ),
    propertyValue,
    tenureYears: numberInput(p.tenureYears || 20, "Loan tenure", 1, 30),
    city: clean(p.city, 80),
    consent: p.consent === true,
    notes: clean(p.notes, 2000),
  };
}
export async function saveLoanProfile(
  clientId: number,
  p: ReturnType<typeof normalizeLoan>,
  actor: { id: number; name: string },
) {
  const [profile] = await db
    .insert(loanProfiles)
    .values({ clientId, ...p })
    .onConflictDoUpdate({
      target: loanProfiles.clientId,
      set: { ...p, updatedAt: new Date().toISOString() },
    })
    .returning();
  await db
    .update(clients)
    .set({ homeLoan: true, updatedAt: new Date().toISOString() })
    .where(eq(clients.id, clientId));
  await financeEvent(
    clientId,
    actor,
    "profile",
    "Loan profile saved. Lender eligibility and document requirements recalculated.",
  );
  return profile;
}
export async function financeEvent(
  clientId: number | null,
  actor: { id: number; name: string },
  kind: string,
  body: string,
) {
  await db
    .insert(financeEvents)
    .values({ clientId, actorId: actor.id, actorName: actor.name, kind, body });
}
export async function financeContext(req: NextRequest) {
  const viewer = await resolveViewer(req.cookies);
  requireCondition(
    viewer !== null,
    "Sign in to access the financing workspace.",
    401,
  );
  await ensureWorkspace();
  const [user] = await db
    .select()
    .from(members)
    .where(
      and(
        viewer ? eq(members.id, viewer) : undefined,
        eq(members.active, true),
      ),
    )
    .orderBy(members.id)
    .limit(1);
  requireCondition(user, "This account is not active.", 403);
  const p =
    user.role === "Admin"
      ? adminPermission()
      : (
          await db
            .select()
            .from(permissions)
            .where(eq(permissions.role, user.role))
            .limit(1)
        )[0] || defaultPermission(user.role);
  const allow = (key: keyof Permission) =>
    requireCondition(
      p[key] === true,
      `Your ${user.role} role does not have ${String(key)} permission.`,
      403,
    );
  const loanAccess = () => {
    allow("viewLoans");
    allow("viewFinancials");
  };
  const client = async (id: number) => {
    const [record] = await db
      .select()
      .from(clients)
      .where(eq(clients.id, id))
      .limit(1);
    requireCondition(record, "Client not found.", 404);
    requireCondition(
      p.viewAllClients || record.ownerId === user.id,
      "This client is outside your assigned book.",
      403,
    );
    return record;
  };
  return { user, p, allow, loanAccess, client };
}
export function guardOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  requireCondition(
    !origin ||
      [req.headers.get("host"), req.headers.get("x-forwarded-host")].includes(
        new URL(origin).host,
      ),
    "Invalid request origin.",
    403,
  );
}
export function financeFailure(error: unknown) {
  if (error instanceof FinanceError)
    return Response.json({ error: error.message }, { status: error.status });
  console.error(
    "Finance action failed:",
    error instanceof Error ? error.name : "Unknown error",
  );
  return Response.json(
    { error: "Could not save this change. Check the details and try again." },
    { status: 500 },
  );
}
