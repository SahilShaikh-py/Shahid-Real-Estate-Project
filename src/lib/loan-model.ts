import { VERTICAL_PURPOSES, type Vertical } from "./operations-model";
import type {
  financeEvents,
  lenders,
  loanApplications,
  loanProfiles,
  vaultDocuments,
} from "@/db/schema";
export type LoanProfile = typeof loanProfiles.$inferSelect;
export type Lender = typeof lenders.$inferSelect;
export type LoanApplication = typeof loanApplications.$inferSelect;
export type VaultDocument = Omit<
  typeof vaultDocuments.$inferSelect,
  "payload" | "checksum"
>;
export type FinanceEvent = typeof financeEvents.$inferSelect;
export type FinanceData = {
  profiles: LoanProfile[];
  lenders: Lender[];
  applications: LoanApplication[];
  documents: VaultDocument[];
  events: FinanceEvent[];
  vaultReady: boolean;
  privateWorkspace: boolean;
};
export const EMPLOYMENTS = [
  "Salaried",
  "Self-employed",
  "Professional",
] as const;
import { LOAN_PURPOSES } from "./operations-model";
export const PURPOSES = LOAN_PURPOSES;
export const PROPERTY_TYPES = [
  "Apartment",
  "Villa",
  "Townhouse",
  "Plot + construction",
] as const;
export const DOCUMENT_TYPES = [
  "Identity proof",
  "PAN card",
  "Address proof",
  "Salary slips",
  "Bank statement",
  "ITR",
  "Employment proof",
  "Property papers",
  "Co-applicant income",
  "GST registration",
  "Business registration",
  "Financial statements",
  "Warehouse receipt",
  "Produce records",
  "Collateral papers",
  "Invoice / purchase order",
] as const;
export const APPLICATION_STAGES = [
  "Draft",
  "Documents pending",
  "Ready for submission",
  "Submitted",
  "Under review",
  "Sanctioned",
  "Disbursed",
  "Declined",
  "Withdrawn",
] as const;
export const DOCUMENT_STATUSES = [
  "Pending review",
  "Verified",
  "Needs correction",
] as const;
export const csvList = (s: string) =>
  s
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
export const inList = (list: string, value: string) =>
  csvList(list).some((v) => v.toLowerCase() === value.toLowerCase());
export const rateLabel = (bps: number) => `${(bps / 100).toFixed(2)}%`;
export const rupees = (n: number) =>
  `₹${Math.round(n).toLocaleString("en-IN")}`;
export const fileSize = (n: number) =>
  n >= 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
export function requiredDocs(
  profile?: Pick<LoanProfile, "employment" | "coApplicantIncome" | "vertical" | "commodity" | "collateralType">,
  lender?: Pick<Lender, "requiredDocuments">,
) {
  const base = csvList(
    lender?.requiredDocuments ||
      "Identity proof, PAN card, Address proof, Bank statement, Property papers",
  );
  if (profile?.vertical === "MSME" || profile?.vertical === "Agro produce") {
    base.push("GST registration", "Business registration", "Financial statements", "ITR", "Bank statement");
    if (profile.vertical === "Agro produce") base.push(profile.commodity ? "Produce records" : "Warehouse receipt");
    if (profile.collateralType && profile.collateralType !== "Unsecured") base.push("Collateral papers");
  } else if (profile?.employment === "Salaried")
    base.push("Salary slips", "Employment proof");
  else if (profile) base.push("ITR");
  if (profile && profile.coApplicantIncome > 0)
    base.push("Co-applicant income");
  return [...new Set(base)];
}
export function docReadiness(
  profile: LoanProfile | undefined,
  docs: VaultDocument[],
  lender?: Lender,
) {
  const categories = requiredDocs(profile, lender);
  const items = categories.map((category) => {
    const documents = docs.filter((d) => d.category === category);
    const verified = documents.find(
      (d) =>
        d.status === "Verified" &&
        (!d.expiresAt || Date.parse(d.expiresAt) > Date.now()),
    );
    const latest = [...documents].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )[0];
    return { category, document: verified || latest, ready: !!verified };
  });
  const verified = items.filter((i) => i.ready).length;
  return {
    items,
    verified,
    total: items.length,
    percent: Math.round((verified / Math.max(1, items.length)) * 100),
    complete: verified === items.length,
  };
}
export function profileStrength(p?: LoanProfile) {
  if (!p) return 0;
  const business=p.vertical==="MSME"||p.vertical==="Agro produce";
  const fields=business?[
    p.monthlyIncome>0,p.annualTurnover>0,p.creditScore>0,p.requestedAmount>0,
    p.businessMonths>0,!!p.businessName,!!p.city,p.consent,
  ]:[
    p.monthlyIncome>0,p.age>0,p.creditScore>0,p.requestedAmount>0,
    p.propertyValue>0,!!p.city,p.employmentMonths>0,p.consent,
  ];
  return Math.round(fields.filter(Boolean).length/8*100);
}
export const verticalOf=(purpose:string):Vertical=>(Object.entries(VERTICAL_PURPOSES).find(([,v])=>v.includes(purpose))?.[0] as Vertical)||"Real estate";
