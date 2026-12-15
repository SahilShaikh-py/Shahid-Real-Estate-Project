import { inList, rupees, type Lender, type LoanProfile } from "./loan-model";
export type NormCheck = {
  label: string;
  actual: string;
  required: string;
  pass: boolean | null;
};
export type LenderMatch = {
  lender: Lender;
  status: "Strong match" | "Needs information" | "Outside norms";
  score: number;
  emi: number;
  maxLoan: number;
  ltv: number;
  foir: number;
  assessedYears: number;
  fee: number;
  checks: NormCheck[];
  blockers: string[];
  missing: string[];
};
export function emi(principal: number, annualPercent: number, years: number) {
  if (
    !Number.isFinite(principal) ||
    !Number.isFinite(annualPercent) ||
    !Number.isFinite(years) ||
    principal <= 0 ||
    years <= 0 ||
    annualPercent < 0
  )
    return 0;
  const n = Math.round(years * 12),
    r = annualPercent / 1200;
  return r === 0 ? principal / n : (principal * r) / (1 - Math.pow(1 + r, -n));
}
export function principalForEmi(
  monthly: number,
  annualPercent: number,
  years: number,
) {
  if (monthly <= 0 || years <= 0) return 0;
  const r = annualPercent / 1200,
    n = Math.round(years * 12);
  return r === 0 ? monthly * n : (monthly * (1 - Math.pow(1 + r, -n))) / r;
}
const amount = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export function evaluateLender(p: LoanProfile, l: Lender): LenderMatch {
  const income = p.monthlyIncome + p.coApplicantIncome;
  const allowedYears = Math.max(
    0,
    Math.min(
      l.maxTenureYears,
      p.age ? l.maxAgeAtMaturity - p.age : l.maxTenureYears,
    ),
  );
  const assessedYears = Math.max(0, Math.min(p.tenureYears, allowedYears));
  const payment = emi(p.requestedAmount, l.rateBps / 100, assessedYears);
  const foir = income ? ((payment + p.existingEmi) / income) * 100 : 0;
  const ltv = p.propertyValue ? (p.requestedAmount / p.propertyValue) * 100 : 0;
  const affordable = Math.max(0, (income * l.maxFoir) / 100 - p.existingEmi);
  const maxLoan = Math.max(
    0,
    Math.floor(
      Math.min(
        l.maxAmount,
        p.propertyValue ? (p.propertyValue * l.maxLtv) / 100 : 0,
        principalForEmi(affordable, l.rateBps / 100, assessedYears),
      ),
    ),
  );
  const business=p.vertical==="MSME"||p.vertical==="Agro produce";
  const checks: NormCheck[] = [
    { label: "Assessment consent", actual: p.consent ? "On file" : "Not provided", required: "Client consent required", pass: p.consent ? true : null },
    { label: "Lending vertical", actual: p.vertical, required: l.verticals, pass: inList(l.verticals,p.vertical) },
    { label: "Credit score", actual: p.creditScore ? String(p.creditScore) : "Not provided", required: `${l.minCreditScore}+`, pass: p.creditScore ? p.creditScore >= l.minCreditScore : null },
    { label: business ? "Monthly cash flow" : "Net monthly income", actual: income ? amount(income) : "Not provided", required: `${amount(l.minMonthlyIncome)} minimum (combined)`, pass: income ? income >= l.minMonthlyIncome : null },
    { label: "Loan purpose", actual: p.purpose, required: l.purposes, pass: inList(l.purposes,p.purpose) },
    { label: "Employment / entity", actual: business ? p.employment : p.employment, required: l.employments, pass: !!p.employment && inList(l.employments,p.employment) },
    { label: "Loan tenure", actual: `${p.tenureYears} years requested`, required: `Up to ${allowedYears} years`, pass: allowedYears>0 && p.tenureYears<=allowedYears },
    { label: "Requested amount", actual: p.requestedAmount ? amount(p.requestedAmount) : "Not provided", required: `${amount(l.minAmount)} – ${amount(l.maxAmount)}`, pass: p.requestedAmount ? p.requestedAmount >= l.minAmount && p.requestedAmount <= l.maxAmount : null },
    { label: "Loan-to-value (LTV)", actual: p.propertyValue && p.requestedAmount ? `${ltv.toFixed(1)}%` : business?"Facility size not provided":"Property value or loan missing", required: `Up to ${l.maxLtv}%`, pass: p.propertyValue && p.requestedAmount ? ltv <= l.maxLtv + 0.00001 : business ? true : null },
    { label: "Obligations / income (FOIR)", actual: income && p.requestedAmount && assessedYears ? `${foir.toFixed(1)}%` : "Income, amount or age missing", required: `Up to ${l.maxFoir}% including existing EMIs`, pass: income && p.requestedAmount && assessedYears ? foir <= l.maxFoir + 0.00001 : null },
  ];
  if(business) {
    checks.push(
      {label:"Annual turnover",actual:p.annualTurnover?amount(p.annualTurnover):"Not provided",required:`${amount(l.minAnnualTurnover)} minimum`,pass:!l.minAnnualTurnover?true:p.annualTurnover?p.annualTurnover>=l.minAnnualTurnover:null},
      {label:"Business vintage",actual:p.businessMonths?`${p.businessMonths} months`:"Not provided",required:`${l.minBusinessMonths} months minimum`,pass:!l.minBusinessMonths?true:p.businessMonths?p.businessMonths>=l.minBusinessMonths:null},
      {label:"Commodity",actual:p.commodity||"Not provided",required:l.commodities,pass:p.vertical!=="Agro produce"?true:!p.commodity?null:inList(l.commodities,"All commodities")||inList(l.commodities,p.commodity)},
      {label:"Collateral",actual:p.collateralType||"Not provided",required:l.collateralTypes,pass:inList(l.collateralTypes,"All collateral")||(p.collateralType?inList(l.collateralTypes,p.collateralType):null)},
      {label:"Operating city",actual:p.city||"Not provided",required:l.cities,pass:!p.city?null:inList(l.cities,"All cities")||inList(l.cities,p.city)},
    );
  } else {
    checks.push(
      {label:"Work history",actual:p.employmentMonths?`${p.employmentMonths} months`:"Not provided",required:`${l.minEmploymentMonths} months minimum`,pass:l.minEmploymentMonths===0?true:p.employmentMonths?p.employmentMonths>=l.minEmploymentMonths:null},
      {label:"Applicant age",actual:p.age?`${p.age} years`:"Not provided",required:`At least ${l.minAge}; by ${l.maxAgeAtMaturity} at maturity`,pass:p.age?p.age>=l.minAge&&p.age<l.maxAgeAtMaturity:null},
      {label:"Property city",actual:p.city||"Not provided",required:l.cities,pass:!p.city?null:inList(l.cities,"All cities")||inList(l.cities,p.city)},
      {label:"Property type",actual:p.propertyType,required:l.propertyTypes,pass:inList(l.propertyTypes,p.propertyType)},
    );
  }
  const blockers = checks.filter((c) => c.pass === false).map((c) => c.label);
  const missing = checks.filter((c) => c.pass === null).map((c) => c.label);
  const score = Math.round(
    (checks.filter((c) => c.pass === true).length / checks.length) * 100,
  );
  return {
    lender: l,
    status: blockers.length
      ? "Outside norms"
      : missing.length
        ? "Needs information"
        : "Strong match",
    score,
    emi: payment,
    maxLoan,
    ltv,
    foir,
    assessedYears,
    fee: Math.round((p.requestedAmount * l.feeBps) / 10000),
    checks,
    blockers,
    missing,
  };
}
export function lenderMatches(p: LoanProfile, lenders: Lender[]) {
  const order = {
    "Strong match": 0,
    "Needs information": 1,
    "Outside norms": 2,
  };
  return lenders
    .filter((l) => l.active)
    .map((l) => evaluateLender(p, l))
    .sort(
      (a, b) =>
        order[a.status] - order[b.status] ||
        b.score - a.score ||
        a.lender.rateBps - b.lender.rateBps,
    );
}
export function amortization(principal: number, rate: number, years: number) {
  let balance = principal;
  const payment = emi(principal, rate, years),
    r = rate / 1200;
  const rows: {
    year: number;
    opening: number;
    principal: number;
    interest: number;
    balance: number;
  }[] = [];
  for (let year = 1; year <= years && balance > 0.01; year++) {
    const opening = balance;
    let paidPrincipal = 0,
      paidInterest = 0;
    for (let month = 0; month < 12 && balance > 0.01; month++) {
      const interest = balance * r,
        paid = Math.min(balance, Math.max(0, payment - interest));
      balance = Math.max(0, balance - paid);
      paidPrincipal += paid;
      paidInterest += interest;
    }
    rows.push({
      year,
      opening,
      principal: paidPrincipal,
      interest: paidInterest,
      balance,
    });
  }
  return {
    payment,
    totalInterest: rows.reduce((n, r) => n + r.interest, 0),
    totalPayment: principal + rows.reduce((n, r) => n + r.interest, 0),
    rows,
  };
}
