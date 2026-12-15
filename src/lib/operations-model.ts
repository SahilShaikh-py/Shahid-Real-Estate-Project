export const VERTICALS = ["Real estate", "MSME", "Agro produce"] as const;
export type Vertical = (typeof VERTICALS)[number];
export const ENTITY_TYPES = ["Proprietorship", "Partnership", "LLP", "Private limited", "Company", "Cooperative", "FPO"] as const;
export const COMMODITIES = ["All commodities", "Grains", "Pulses", "Fruits & vegetables", "Cotton", "Sugarcane", "Dairy", "Spices"] as const;
export const COLLATERALS = ["All collateral", "Property", "Plant & machinery", "Warehouse receipts", "Receivables", "Standing crop", "Unsecured"] as const;
export const LOAN_PURPOSES = [
  "Home purchase", "Construction", "Balance transfer",
  "Working capital", "Term loan", "Machinery purchase", "Business expansion", "Invoice financing",
  "Crop production", "Farm equipment", "Cold storage", "Warehouse receipt", "Produce marketing",
] as const;
export const PURPOSE_VERTICAL:Record<string,Vertical> = Object.fromEntries([
  ...["Home purchase","Construction","Balance transfer"].map(p=>[p,"Real estate"]),
  ...["Working capital","Term loan","Machinery purchase","Business expansion","Invoice financing"].map(p=>[p,"MSME"]),
  ...["Crop production","Farm equipment","Cold storage","Warehouse receipt","Produce marketing"].map(p=>[p,"Agro produce"]),
]);
export const VERTICAL_PURPOSES:Record<Vertical,string[]> = {
  "Real estate":["Home purchase","Construction","Balance transfer"],
  MSME:["Working capital","Term loan","Machinery purchase","Business expansion","Invoice financing"],
  "Agro produce":["Crop production","Farm equipment","Cold storage","Warehouse receipt","Produce marketing"],
};
export const VERTICAL_LABEL:Record<Vertical,string> = {"Real estate":"Property & home loans",MSME:"MSME business finance","Agro produce":"Agri produce finance"};
export const LOAN_TYPES = ["Cash Credit (CC)","Overdraft (OD)","Term Loan"] as const;
export const RECEIPT_METHODS = ["Bank transfer","UPI","Cheque","Cash","Card"] as const;
export const AGREEMENT_STATUSES = ["Active","Draft","Expired","Terminated"] as const;
export const TASK_CATEGORIES = ["Follow-up","Documentation","Site visit","Quotation","Application","Compliance","Collection","Other"] as const;
export const TASK_STATUSES = ["Pending","In progress","Completed","Cancelled"] as const;
export const QUOTATION_STATUSES = ["Draft","Shared","Accepted","Invoiced","Paid","Expired","Cancelled"] as const;
export const MAHARASHTRA_LOCATIONS = ["All Maharashtra","Mumbai","Mumbai Suburban","Pune","Thane","Raigad","Nashik","Nagpur","Palghar","Solapur","Aurangabad","Kolhapur"] as const;
export const PARTNER_TYPES = ["Channel Partner","Referral partner","DSA / loan partner","Developer partner","Agro aggregator"] as const;
export const formatVertical=(v:string)=>v==="Agro produce"?"Agro":v;
