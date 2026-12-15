import type { Lender, LoanProfile } from "./loan-model";
import type { Property } from "./model";
import type { Vertical } from "./operations-model";

export type QuoteLine = { category:string; label:string; detail:string; amount:number; gstBps:number; sortOrder:number };
export type QuoteCalculation = { lines:QuoteLine[]; subtotal:number; taxTotal:number; grandTotal:number; cashRequirement:number; propertyValue:number; loanAmount:number; assumptions:string[] };
const round=(n:number)=>Math.round(n);
const basisPoints=(percent:number)=>Math.round(percent*100);
export const STATE_CHARGES:Record<string,{stamp:number;registration:number;metroSurcharge:number;label:string}> = {
  Maharashtra:{stamp:6,registration:1,metroSurcharge:1,label:"Maharashtra (illustrative: 6% stamp duty + 1% metro surcharge + 1% registration, subject to current ready-reckoner rates and concessions)"},
  Karnataka:{stamp:5,registration:1,metroSurcharge:0,label:"Karnataka (illustrative: 5% stamp duty + 1% registration, subject to current guidance values)"},
  Default:{stamp:6,registration:1,metroSurcharge:0,label:"Illustrative default (6% stamp duty + 1% registration; verify locally)"},
};
export function stateCharges(state:string){return STATE_CHARGES[state]||STATE_CHARGES.Default;}
export function buildQuotation(input:{
  vertical:Vertical; property?:Property; state?:string; lender?:Lender; profile?:LoanProfile;
  loanAmount?:number; advisoryFeeBps?:number; legalFee?:number; valuationFee?:number; includeBrokerage?:boolean;
}):QuoteCalculation {
  const {vertical,property,lender,profile}=input;
  const value=property?.price||profile?.propertyValue||0;
  const loan=Math.min(value||0,Math.max(0,input.loanAmount||profile?.requestedAmount||0));
  const lines:QuoteLine[]=[];let order=0;
  const add=(category:string,label:string,detail:string,amount:number,gstBps=0)=>{if(amount>0)lines.push({category,label,detail,amount:round(amount),gstBps,sortOrder:order++});};
  const assumptions:string[]=[];
  if(vertical==="Real estate") {
    const state=stateCharges(input.state||"Maharashtra");
    add("Property","Property consideration",property?`${property.name} · ${property.location}`:profile?.city||"Selected property",value);
    if(value) {add("Statutory","Stamp duty",`${state.stamp}% of consideration`,value*state.stamp/100);if(state.metroSurcharge)add("Statutory","Metro / local surcharge",`${state.metroSurcharge}% of consideration`,value*state.metroSurcharge/100);add("Statutory","Registration charges",`${state.registration}% of consideration`,value*state.registration/100);}
    assumptions.push(state.label);
    assumptions.push("Stamp duty, surcharge, and registration are indicative estimates; actual amounts depend on the ready-reckoner value, location, gender concessions, and current government notifications.");
    add("Advisory","Transaction advisory fee",`${((input.advisoryFeeBps??50)/100).toFixed(2)}% of consideration`,value*(input.advisoryFeeBps??50)/10000,1800);
    add("Professional","Legal & title verification",input.legalFee?"Fixed professional estimate":"Illustrative estimate",input.legalFee??Math.min(35000,Math.max(8000,value*0.001)),1800);
    add("Professional","Valuation & technical check",input.valuationFee?"Fixed professional estimate":"Illustrative estimate",input.valuationFee??Math.min(25000,Math.max(5000,value*0.0005)),1800);
    if(input.includeBrokerage!==false)add("Advisory","Brokerage / facilitation",`${(1).toFixed(2)}% of consideration`,value/100,1800);
    if(lender&&loan) {add("Lender",`${lender.name} processing fee`,`${(lender.feeBps/100).toFixed(2)}% of the loan amount`,loan*lender.feeBps/10000,1800);assumptions.push(`Processing fee uses ${lender.name}’s configured ${(lender.feeBps/100).toFixed(2)}% policy.`);}
    else if(loan)add("Lender","Processing fee estimate","0.50% of the loan amount (no lender selected)",loan*0.005,1800);
    if(loan)add("Lender","Documentation & franking","Illustrative loan documentation charge",Math.min(15000,Math.max(2500,loan*0.0002)),1800);
    assumptions.push("18% GST is shown on professional and lender service estimates; statutory charges and property consideration are shown without GST.");
  } else {
    const ticket=value||loan||0;
    add("Facility","Financing requirement",profile?.businessName||"Selected facility",ticket);
    if(lender&&loan)add("Lender",`${lender.name} processing fee`,`${(lender.feeBps/100).toFixed(2)}% of sanctioned facility`,loan*lender.feeBps/10000,1800);
    else if(loan)add("Lender","Processing fee estimate","0.75% of facility",loan*0.0075,1800);
    add("Professional",vertical==="MSME"?"Due diligence & documentation":"Produce / collateral assessment","Illustrative professional charge",Math.min(40000,Math.max(5000,ticket*0.002)),1800);
    add("Compliance","Legal & security documentation","Illustrative charge",Math.min(25000,Math.max(3000,ticket*0.001)),1800);
    if(vertical==="Agro produce")add("Operations","Warehousing / grading estimate","Illustrative handling estimate",Math.min(30000,Math.max(4000,ticket*0.0015)),1800);
    assumptions.push("Business and agriculture facility estimates are illustrative; stamp duty on security documents varies by instrument and state.");
    assumptions.push("18% GST is shown on service estimates only.");
  }
  const subtotal=lines.reduce((n,l)=>n+l.amount,0);
  const taxTotal=round(lines.reduce((n,l)=>n+l.amount*l.gstBps/10000,0));
  const grandTotal=subtotal+taxTotal;
  return {lines,subtotal,taxTotal,grandTotal,cashRequirement:Math.max(0,grandTotal-loan),propertyValue:value,loanAmount:loan,assumptions};
}
