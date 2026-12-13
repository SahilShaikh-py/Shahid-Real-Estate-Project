import type { clients, lenders, loanApplications, loanDocuments } from "@/db/schema";

export type Lender = typeof lenders.$inferSelect;
export type LoanClient = typeof clients.$inferSelect;
export type LoanApplication = typeof loanApplications.$inferSelect;
export type LoanDocument = typeof loanDocuments.$inferSelect;

export const LOAN_EMPLOYMENT = ["Salaried", "Self-employed", "Business owner"] as const;
export const LENDER_TYPES = ["Bank", "NBFC", "Housing finance"] as const;
export const LOAN_STATUSES = ["Documents pending", "Submitted", "Under review", "Sanctioned", "Disbursed", "Rejected", "Withdrawn"] as const;
export const DOC_STATUSES = ["Pending", "Uploaded", "Verified", "Rejected"] as const;
export const LOAN_DOC_CHECKLIST = [
  { category: "Identity", name: "PAN card" },
  { category: "Identity", name: "Aadhaar card" },
  { category: "Income", name: "Salary slips — last 3 months" },
  { category: "Income", name: "Bank statement — last 6 months" },
  { category: "Income", name: "ITR — last 2 years" },
  { category: "Employment", name: "Employment or business proof" },
  { category: "Property", name: "Agreement to sale / allotment letter" },
] as const;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const ratePct = (bps: number) => bps / 100;
export const formatRate = (bps: number) => `${(bps / 100).toFixed(2)}%`;
/** Standard monthly instalment for a fully amortising loan. */
export function emiFor(principal: number, rateBps: number, months: number) {
  if (!principal || !months) return 0;
  const r = ratePct(rateBps) / 12 / 100;
  if (!r) return Math.round(principal / months);
  return Math.round((principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
}
/** Largest principal serviceable by a given EMI. */
export function principalFor(emi: number, rateBps: number, months: number) {
  if (!emi || !months) return 0;
  const r = ratePct(rateBps) / 12 / 100;
  if (!r) return Math.round(emi * months);
  return Math.round((emi * (Math.pow(1 + r, months) - 1)) / (r * Math.pow(1 + r, months)));
}
/** Loan-to-value ceiling from the loan amount tiers used in Indian retail housing finance. */
export function ltvCeiling(propertyValue: number) {
  if (!propertyValue) return 80;
  if (propertyValue <= 3000000) return 90;
  if (propertyValue <= 7500000) return 80;
  return 75;
}
export type Eligibility = {
  lender: Lender;
  eligible: boolean;
  reasons: string[];
  warnings: string[];
  maxLoan: number;
  maxEmi: number;
  recommendedAmount: number;
  recommendedEmi: number;
  tenure: number;
  rateBps: number;
  ltv: number;
  ltvCap: number;
  foir: number;
  processingFee: number;
  score: number;
  badges: string[];
  creditGap: number;
};

/**
 * Deterministically evaluate a lender's published norms against a client.
 * Figures are indicative only; final sanction always rests with the lender.
 */
export function evaluateLender(lender: Lender, client: LoanClient): Eligibility {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const income = Math.max(0, client.monthlyIncome) + Math.max(0, client.coApplicantIncome);
  const propertyValue = Math.max(0, client.budget);
  const downPayment = Math.max(0, client.downPayment);
  const age = Math.max(18, client.age || 32);
  const remainingAge = lender.maxAgeAtMaturity - age;
  const tenure = clamp(Math.min(client.loanTenure || lender.maxTenure, lender.maxTenure, remainingAge * 12), lender.minTenure, lender.maxTenure);
  const supportedEmployment = lender.employmentTypes.split(",").map((s) => s.trim().toLowerCase());
  const employmentOk = supportedEmployment.includes(client.employmentType.toLowerCase());
  if (!employmentOk) reasons.push(`${lender.name} does not currently accept ${client.employmentType.toLowerCase()} applicants.`);
  if (client.nri && !lender.nriAllowed) reasons.push("This lender does not support NRI applications.");
  if (income < lender.minMonthlyIncome) reasons.push(`Minimum monthly income is ₹${lender.minMonthlyIncome.toLocaleString("en-IN")}.`);
  if (client.creditScore < lender.minCibil) reasons.push(`Credit score is below the ${lender.minCibil} CIBIL floor.`);
  if (age < lender.minAge) reasons.push(`Minimum applicant age is ${lender.minAge}.`);
  if (remainingAge <= 0) reasons.push(`Loan must mature by age ${lender.maxAgeAtMaturity}.`);
  if (propertyValue && propertyValue < lender.minPropertyValue) reasons.push(`Property value is below ₹${(lender.minPropertyValue / 100000).toFixed(0)} lakh.`);
  const propertyOk = !client.beds || lender.propertyTypes.length > 0;
  if (!propertyOk) reasons.push("Property type is not on the lender’s approved list.");
  const foir = income ? Math.round(((client.existingEmi + Math.min(client.existingEmi, 0)) / income) * 100) : 0;
  const availableEmi = Math.max(0, Math.round((income * lender.maxFoir) / 100) - client.existingEmi);
  const incomeCap = principalFor(availableEmi, lender.rateBps, tenure);
  const ltvCap = ltvCeiling(propertyValue);
  const ltvLoanCap = propertyValue ? Math.round((propertyValue * Math.min(lender.maxLtv, ltvCap)) / 100) : 0;
  const downPaymentCap = propertyValue ? Math.max(0, propertyValue - downPayment) : 0;
  let maxLoan = Math.min(
    incomeCap || lender.maxLoanAmount,
    ltvLoanCap || lender.maxLoanAmount,
    downPaymentCap || lender.maxLoanAmount,
    lender.maxLoanAmount,
  );
  maxLoan = Math.max(0, Math.round(maxLoan / 10000) * 10000);
  const needed = propertyValue ? Math.max(0, propertyValue - downPayment) : 0;
  if (needed && maxLoan < needed) warnings.push(`Eligible loan of ₹${(maxLoan / 100000).toFixed(1)} lakh covers ${Math.round((maxLoan / needed) * 100)}% of the ₹${(needed / 100000).toFixed(1)} lakh needed. Increase the down payment by about ₹${((needed - maxLoan) / 100000).toFixed(1)} lakh or add a co-applicant.`);
  if (availableEmi <= 0) reasons.push("Existing EMIs consume the lender’s FOIR limit.");
  const eligible = reasons.length === 0 && maxLoan > 0;
  const recommendedAmount = eligible ? Math.min(maxLoan, needed || maxLoan) : 0;
  const effectiveFoir = income ? Math.round(((client.existingEmi + emiFor(recommendedAmount, lender.rateBps, tenure)) / income) * 100) : 0;
  const effectiveLtv = propertyValue ? Math.round((recommendedAmount / propertyValue) * 100) : 0;
  const processingFee = Math.round((recommendedAmount * lender.processingFeeBps) / 10000);
  const creditGap = client.creditScore - lender.minCibil;
  let score = 0;
  if (eligible) {
    score = 52;
    score += clamp(Math.round((900 - lender.rateBps) / 12), 0, 16);
    score += clamp(Math.round((maxLoan - needed) / Math.max(1, needed) * 26), 0, 16);
    score += clamp(Math.round(creditGap / 8), 0, 8);
    score += lender.approvalDays <= 7 ? 5 : lender.approvalDays <= 12 ? 3 : 1;
    score += lender.processingFeeBps <= 25 ? 3 : 1;
    score = clamp(score, 1, 99);
  }
  return {
    lender, eligible, reasons: [...new Set(reasons)], warnings: [...new Set(warnings)],
    maxLoan, maxEmi: availableEmi, recommendedAmount,
    recommendedEmi: emiFor(recommendedAmount, lender.rateBps, tenure),
    tenure, rateBps: lender.rateBps, ltv: effectiveLtv, ltvCap: Math.min(lender.maxLtv, ltvCap), foir: effectiveFoir,
    processingFee, score, badges: [], creditGap,
  };
}
export function matchLenders(lenders: Lender[], client: LoanClient) {
  const results = lenders.filter((l) => l.active).map((l) => ({ ...evaluateLender(l, client), badges: [] as string[] }));
  const eligible = results.filter((r) => r.eligible).sort((a, b) => b.score - a.score);
  if (eligible.length) {
    eligible[0].badges = ["Best overall"];
    const cheapest = [...eligible].sort((a, b) => a.rateBps - b.rateBps)[0];
    const fastest = [...eligible].sort((a, b) => a.lender.approvalDays - b.lender.approvalDays)[0];
    const highest = [...eligible].sort((a, b) => b.maxLoan - a.maxLoan)[0];
    if (cheapest && !cheapest.badges.includes("Best overall")) cheapest.badges.push("Lowest rate");
    if (fastest && !fastest.badges.includes("Best overall")) fastest.badges.push("Fastest approval");
    if (highest && highest !== eligible[0]) highest.badges.push("Highest eligibility");
  }
  return [...eligible, ...results.filter((r) => !r.eligible).sort((a, b) => b.maxLoan - a.maxLoan)];
}
export function loanReadiness(client: LoanClient) {
  const checks = [client.monthlyIncome > 0, client.creditScore >= 600, client.employmentType.length > 0, client.downPayment > 0, client.age > 0, client.loanTenure > 0];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
export function documentProgress(docs: { status: string; applicationId?: number | null }[], applicationId?: number) {
  const list = applicationId ? docs.filter((d) => d.applicationId === applicationId) : docs;
  const required = Math.max(LOAN_DOC_CHECKLIST.length, list.length);
  const verified = list.filter((d) => d.status === "Verified").length;
  const uploaded = list.filter((d) => d.status === "Uploaded" || d.status === "Verified").length;
  return { required, verified, uploaded, pct: required ? Math.round((verified / required) * 100) : 0, pending: Math.max(0, required - uploaded) };
}
export function checklistFor(client: LoanClient, appId?: number | null): Omit<typeof loanDocuments.$inferInsert, "clientId">[] {
  return LOAN_DOC_CHECKLIST.map((item) => ({ category: item.category, name: item.name, status: "Pending", applicationId: appId ?? null }));
}
