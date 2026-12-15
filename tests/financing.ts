import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  amortization,
  emi,
  evaluateLender,
  principalForEmi,
} from "@/lib/loan-eligibility";
import {
  docReadiness,
  requiredDocs,
  type Lender,
  type LoanProfile,
  type VaultDocument,
} from "@/lib/loan-model";
import {
  checksum,
  decryptFile,
  detectMime,
  encryptFile,
  samplePdf,
} from "@/lib/vault";
const date = new Date().toISOString();
const lender: Lender = {
  id: 1,
  name: "Test lender",
  kind: "Bank",
  product: "Fixture",
  verticals: "Real estate",
  purposes: "Home purchase",
  minAnnualTurnover: 0,
  minBusinessMonths: 0,
  commodities: "All commodities",
  collateralTypes: "All collateral",
  color: "sage",
  active: true,
  demo: true,
  rateBps: 835,
  minCreditScore: 750,
  minMonthlyIncome: 35000,
  maxFoir: 55,
  maxLtv: 80,
  minAge: 21,
  maxAgeAtMaturity: 65,
  minEmploymentMonths: 12,
  maxTenureYears: 30,
  minAmount: 500000,
  maxAmount: 50000000,
  feeBps: 35,
  employments: "Salaried, Self-employed",
  propertyTypes: "Apartment, Villa",
  cities: "Bengaluru, Pune",
  requiredDocuments:
    "Identity proof, PAN card, Bank statement, Property papers",
  contactName: "",
  contactEmail: "",
  turnaroundDays: 7,
  notes: "",
  reviewedAt: date,
  updatedAt: date,
};
const profile: LoanProfile = {
  id: 1,
  clientId: 1,
  vertical: "Real estate",
  entityType: "",
  businessName: "",
  annualTurnover: 0,
  businessMonths: 0,
  commodity: "",
  collateralType: "",
  purpose: "Home purchase",
  employment: "Salaried",
  monthlyIncome: 160000,
  coApplicantIncome: 0,
  existingEmi: 10000,
  creditScore: 790,
  age: 32,
  employmentMonths: 36,
  requestedAmount: 6000000,
  propertyValue: 8000000,
  tenureYears: 20,
  city: "Bengaluru",
  propertyType: "Apartment",
  consent: true,
  notes: "",
  loanMode: "standalone",
  lastItrIncome: 0,
  agreementValue: 0,
  propertyDetails: "",
  loanType: "",
  placeOfBusiness: "",
  createdAt: date,
  updatedAt: date,
};
assert(Math.abs(emi(6000000, 8.5, 20) - 52069.393999) < 1);
assert.equal(emi(120000, 0, 10), 1000);
assert.equal(emi(6000000, 8, 0), 0);
assert(
  Math.abs(principalForEmi(emi(6000000, 8.35, 20), 8.35, 20) - 6000000) < 0.001,
);
const amort = amortization(6000000, 8.5, 20);
assert.equal(amort.rows.length, 20);
assert(amort.rows.at(-1)!.balance < 0.01);
assert(Math.abs(amort.totalPayment - amort.payment * 240) < 0.01);
console.log("PASS: reducing-balance EMI, inverse capacity and amortization");
const match = evaluateLender(profile, lender);
assert.equal(match.status, "Strong match");
assert.equal(match.ltv, 75);
assert.equal(match.fee, 21000);
assert(match.maxLoan >= profile.requestedAmount);
assert.equal(
  evaluateLender({ ...profile, creditScore: 0 }, lender).status,
  "Needs information",
);
assert.equal(
  evaluateLender({ ...profile, consent: false }, lender).status,
  "Needs information",
);
assert.equal(
  evaluateLender({ ...profile, monthlyIncome: 0, coApplicantIncome: 0 }, lender)
    .status,
  "Needs information",
);
for (const changed of [
  { creditScore: 650 },
  { existingEmi: 160000 },
  { propertyValue: 4000000 },
  { age: 60 },
  { city: "Delhi" },
  { employment: "Unlisted" },
  { employmentMonths: 6 },
  { purpose: "Construction" },
  { requestedAmount: 100000 },
])
  assert.equal(
    evaluateLender({ ...profile, ...changed }, lender).status,
    "Outside norms",
  );
assert.equal(
  evaluateLender({ ...profile, requestedAmount: 6400000 }, lender).status,
  "Strong match",
);
assert.equal(
  evaluateLender({ ...profile, requestedAmount: 6400001 }, lender).status,
  "Outside norms",
);
assert.equal(
  evaluateLender({ ...profile, existingEmi: 200000 }, lender).maxLoan,
  0,
);
console.log(
  "PASS: explainable lender matches, missing data, age, FOIR, LTV, geography and policy boundaries",
);
const types = requiredDocs(profile, lender);
assert(types.includes("Salary slips"));
assert(types.includes("Employment proof"));
assert(
  requiredDocs({ ...profile, employment: "Self-employed" }, lender).includes(
    "ITR",
  ),
);
assert(
  requiredDocs({ ...profile, coApplicantIncome: 20000 }, lender).includes(
    "Co-applicant income",
  ),
);
const docs: VaultDocument[] = types.map((category, i) => ({
  id: i + 1,
  clientId: 1,
  category,
  name: "sample.pdf",
  mimeType: "application/pdf",
  size: 100,
  encrypted: false,
  demo: true,
  status: "Verified",
  note: "",
  expiresAt: null,
  uploadedById: 1,
  reviewedById: 1,
  createdAt: date,
  updatedAt: date,
}));
assert(docReadiness(profile, docs, lender).complete);
assert(
  !docReadiness(
    profile,
    docs.map((d, i) => (i ? d : { ...d, status: "Needs correction" })),
    lender,
  ).complete,
);
assert(
  !docReadiness(
    profile,
    docs.map((d, i) => (i ? d : { ...d, expiresAt: "2020-01-01T00:00:00Z" })),
    lender,
  ).complete,
);
console.log(
  "PASS: employment-aware document checklist, correction state, and expired file exclusion",
);
const old = process.env.CRM_VAULT_KEY;
process.env.CRM_VAULT_KEY = randomBytes(32).toString("hex");
try {
  const file = samplePdf("Identity proof");
  assert.equal(detectMime(file), "application/pdf");
  assert.equal(detectMime(Buffer.from("<svg></svg>")), null);
  const encrypted = encryptFile(file);
  assert(!encrypted.includes("SAMPLE"));
  assert(decryptFile(encrypted).equals(file));
  assert.equal(checksum(decryptFile(encrypted)), checksum(file));
  const parts = encrypted.split(".");
  parts[2] = randomBytes(16).toString("base64");
  assert.throws(() => decryptFile(parts.join(".")));
} finally {
  if (old === undefined) delete process.env.CRM_VAULT_KEY;
  else process.env.CRM_VAULT_KEY = old;
}
console.log(
  "PASS: real sample PDF, MIME signature checks, AES-256-GCM roundtrip and tamper rejection",
);
