"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Landmark, ShieldCheck, Sparkles } from "lucide-react";
import { useCRM } from "../context";
import { EMPLOYMENTS, PROPERTY_TYPES, PURPOSES, type LoanProfile } from "@/lib/loan-model";
import { COLLATERALS, COMMODITIES, ENTITY_TYPES, LOAN_TYPES, VERTICAL_PURPOSES, VERTICALS, formatVertical, type Vertical } from "@/lib/operations-model";
import { lenderMatches } from "@/lib/loan-eligibility";
import type { Client } from "@/lib/model";

export function loanFormData(f:Record<string,FormDataEntryValue>) {
  const vertical=(VERTICALS.includes(f.loan_vertical as never)?String(f.loan_vertical):"Real estate") as Vertical;
  const business=vertical!=="Real estate";
  const turnover=Math.round(Number(f.loan_annualTurnover||0)*100000);
  return {
    vertical,purpose:String(f.loan_purpose||VERTICAL_PURPOSES[vertical][0]),employment:String(f.loan_employment||"Salaried"),
    monthlyIncome:Number(f.loan_monthlyIncome||0),coApplicantIncome:Number(f.loan_coApplicantIncome||0),existingEmi:Number(f.loan_existingEmi||0),
    creditScore:Number(f.loan_creditScore||0),age:Number(f.loan_age||0),employmentMonths:business?Number(f.loan_businessMonths||0):Number(f.loan_employmentMonths||0),
    requestedAmount:Math.round(Number(f.loan_requestedAmount||0)*100000),propertyValue:Math.round(Number(f.loan_propertyValue||0)*100000),
    tenureYears:Number(f.loan_tenureYears||20),city:String(f.loan_city||""),propertyType:String(f.loan_propertyType||"Apartment"),
    entityType:business?String(f.loan_entityType||""):"",businessName:business?String(f.loan_businessName||""):"",
    annualTurnover:business?turnover:0,businessMonths:business?Number(f.loan_businessMonths||0):0,
    commodity:vertical==="Agro produce"?String(f.loan_commodity||""):"",collateralType:business?String(f.loan_collateralType||""):"",
    consent:f.loan_consent==="on",notes:String(f.loan_notes||""),
    loanMode:f.loan_mode==="with-us"?"with-us":"standalone",
    lastItrIncome:Math.round(Number(f.loan_lastItrIncome||0)),
    agreementValue:Math.round(Number(f.loan_agreementValue||0)*100000),
    propertyDetails:String(f.loan_propertyDetails||""),
    loanType:business?String(f.loan_loanType||""):"",placeOfBusiness:business?String(f.loan_placeOfBusiness||""):"",
  };
}
/** Fields that must be filled before saving; mirrors the server-side check in normalizeLoan. */
export function missingLoanFields(mode:"standalone"|"with-us",vertical:Vertical,v:Record<string,string>) {
  const business=vertical!=="Real estate",missing:string[]=[];
  if(!Number(v.creditScore))missing.push("Credit score (CIBIL)");
  if(!v.employment)missing.push("Type of employment");
  if((mode==="standalone"||business)&&!Number(v.requestedAmount))missing.push("Expected loan amount");
  if(mode==="standalone"&&!business){if(!Number(v.agreementValue))missing.push("Agreement value");if(!v.propertyDetails.trim())missing.push("Property details");}
  if(business){if(!v.loanType)missing.push("Type of loan");if(!v.placeOfBusiness.trim())missing.push("Place of business");if(!Number(v.agreementValue)&&!Number(v.propertyValue))missing.push("Agreement / collateral value");}
  return missing;
}
/** mode "standalone" = Only Home Loan enquiry; "with-us" = loan on a property bought through us (property details already on the deal). */
export function LoanIntakeFields({profile,budget=0,city="",defaultMode="standalone"}:{profile?:LoanProfile;budget?:number;city?:string;defaultMode?:"standalone"|"with-us"}) {
  const {data}=useCRM();
  const [mode,setMode]=useState<"standalone"|"with-us">(profile?.loanMode==="with-us"?"with-us":profile?.loanMode==="standalone"?"standalone":defaultMode);
  const root=useRef<HTMLDivElement>(null);
  const [vertical,setVertical]=useState<Vertical>(VERTICALS.includes(profile?.vertical as never)?profile!.vertical as Vertical:"Real estate");
  const business=vertical!=="Real estate";
  const [values,setValues]=useState<Record<string,string>>({
    purpose:profile?.purpose||VERTICAL_PURPOSES[vertical][0],employment:profile?.employment||"Salaried",monthlyIncome:profile?.monthlyIncome?String(profile.monthlyIncome):"",
    coApplicantIncome:profile?.coApplicantIncome?String(profile.coApplicantIncome):"",existingEmi:profile?.existingEmi?String(profile.existingEmi):"",
    creditScore:profile?.creditScore?String(profile.creditScore):"",age:profile?.age?String(profile.age):"",
    employmentMonths:profile?.employmentMonths?String(profile.employmentMonths):"",businessMonths:profile?.businessMonths?String(profile.businessMonths):"",
    requestedAmount:profile?.requestedAmount?String(profile.requestedAmount/100000):budget?String(Math.round(budget*.75/1000)/100):"",
    propertyValue:profile?.propertyValue?String(profile.propertyValue/100000):budget?String(budget/100000):"",
    tenureYears:String(profile?.tenureYears||20),city:profile?.city||city,propertyType:profile?.propertyType||"Apartment",notes:profile?.notes||"",
    businessName:profile?.businessName||"",entityType:profile?.entityType||"",annualTurnover:profile?.annualTurnover?String(profile.annualTurnover/100000):"",
    commodity:profile?.commodity||"",collateralType:profile?.collateralType||"",
    lastItrIncome:profile?.lastItrIncome?String(profile.lastItrIncome):"",agreementValue:profile?.agreementValue?String(profile.agreementValue/100000):"",
    propertyDetails:profile?.propertyDetails||"",loanType:profile?.loanType||"",placeOfBusiness:profile?.placeOfBusiness||"",
  });
  const [touched,setTouched]=useState(false);
  useEffect(()=>{const form=root.current?.closest("form");if(!form)return;const mark=()=>setTouched(true);form.addEventListener("submit",mark,true);return()=>form.removeEventListener("submit",mark,true);},[]);
  const [consent,setConsent]=useState(profile?.consent||false);
  const draft=useMemo(()=>({id:0,clientId:0,...loanFormData(Object.fromEntries([...Object.entries(values).map(([k,v])=>[`loan_${k}`,v]),["loan_vertical",vertical],["loan_mode",mode],["loan_consent",consent?"on":""]])),createdAt:"",updatedAt:""}) as LoanProfile,[values,consent,vertical,mode]);
  const missing=missingLoanFields(mode,vertical,values);
  const withUs=mode==="with-us"&&!business;
  const matched=lenderMatches(draft,data.finance.lenders).filter(m=>m.lender.verticals.includes(vertical));const strong=matched.filter(m=>m.status==="Strong match").length;
  const input=(key:string,label:string,opts:{min?:number;max?:number;step?:string;placeholder?:string}={})=><label className="field" key={key}>{label}<input name={`loan_${key}`} type="number" value={values[key]} min={opts.min??0} max={opts.max??20000000} step={opts.step||"1"} placeholder={opts.placeholder||"Not provided"} onChange={e=>setValues({...values,[key]:e.target.value})}/></label>;
  const select=(key:string,label:string,options:readonly string[])=><label className="field" key={key}>{label}<select name={`loan_${key}`} value={values[key]} onChange={e=>setValues({...values,[key]:e.target.value})}>{options.map(v=><option key={v}>{v}</option>)}</select></label>;
  return <div className="loan-intake-fields" ref={root}><div className="intake-live"><span><Sparkles size={15}/><b>{strong?`${strong} preliminary lender ${strong===1?"match":"matches"}`:"Lender matching is ready"}</b></span><small>{strong?`Matched against ${formatVertical(vertical)} policies from the details below`:"Add income, credit, property and consent details to assess fit"}</small></div>
    <div className="vertical-switch" role="radiogroup" aria-label="Lending vertical">{VERTICALS.map(v=><label key={v} className={vertical===v?"selected":""}><input type="radio" name="loan_vertical" value={v} checked={vertical===v} onChange={()=>{setVertical(v);setValues(prev=>({...prev,purpose:VERTICAL_PURPOSES[v][0]}));}}/><Landmark size={14}/><span><b>{v}</b><small>{v==="Real estate"?"Home & property":v==="MSME"?"Business finance":"Agri value chain"}</small></span></label>)}</div>
    {!business&&<div className="vertical-switch loan-mode-switch" role="radiogroup" aria-label="Home loan type">{([["with-us","Home loan with us","Property bought through us"],["standalone","Only home loan","Standalone loan enquiry"]] as const).map(([m,t,h])=><label key={m} className={mode===m?"selected":""}><input type="radio" name="loan_mode_choice" checked={mode===m} onChange={()=>setMode(m)}/><span><b>{t}</b><small>{h}</small></span></label>)}</div>}
    <input type="hidden" name="loan_mode" value={business?"standalone":mode}/>
    {withUs&&<>{/* Home loan taken with us: property & agreement are already on the deal, so only the applicant's financial profile is asked. */}
      <input type="hidden" name="loan_requestedAmount" value={values.requestedAmount}/><input type="hidden" name="loan_propertyValue" value={values.propertyValue}/>
      <input type="hidden" name="loan_city" value={values.city}/><input type="hidden" name="loan_propertyType" value={values.propertyType}/><input type="hidden" name="loan_purpose" value={values.purpose}/>
      <div className="form-grid">
        {input("lastItrIncome","Last ITR income (₹ / year) · optional",{max:2000000000,placeholder:"e.g. 1200000"})}
        {input("creditScore","Credit score (CIBIL) *",{min:300,max:900,placeholder:"300–900"})}
        {select("employment","Type of employment *",EMPLOYMENTS)}
        {input("monthlyIncome","Net monthly income (₹) · optional",{max:20000000,placeholder:"Derived from ITR if blank"})}
      </div></>}
    {!withUs&&<div className="form-grid">
      {input("lastItrIncome","Last ITR income (₹ / year) · optional",{max:2000000000,placeholder:"e.g. 1200000"})}
      {input("creditScore","Credit score (CIBIL) *",{min:300,max:900,placeholder:"300–900"})}
      {select("employment","Type of employment *",EMPLOYMENTS)}
      {input("requestedAmount",(business?"Expected facility amount":"Expected loan amount")+" (₹ lakh) *",{max:10000,step:"0.01",placeholder:"e.g. 60"})}
      {input("agreementValue",(business?"Agreement / collateral value":"Agreement value")+" (₹ lakh)"+(business?"":" *"),{max:20000,step:"0.01",placeholder:"e.g. 80"})}
      {business&&select("loanType","Type of loan *",["",...LOAN_TYPES])}
      {business&&<label className="field">Place of business *<input name="loan_placeOfBusiness" value={values.placeOfBusiness} onChange={e=>setValues({...values,placeOfBusiness:e.target.value})} placeholder="Registered / operating address" maxLength={160}/></label>}
      {input("monthlyIncome",business?"Net monthly cash flow (₹)":"Net monthly income (₹)",{max:20000000,placeholder:"Derived from ITR if blank"})}
      {input("existingEmi","Existing monthly EMIs (₹)",{max:20000000,placeholder:"0"})}
      {business?input("annualTurnover","Annual turnover (₹ lakh)",{max:20000,step:"0.01",placeholder:"e.g. 250"}):input("age","Applicant age",{min:18,max:80,placeholder:"e.g. 32"})}
      {business?<label className="field">Business / entity name<input name="loan_businessName" value={values.businessName} onChange={e=>setValues({...values,businessName:e.target.value})} placeholder="Registered business name" maxLength={120}/></label>:input("tenureYears","Preferred tenure (years)",{min:1,max:30,placeholder:"20"})}
      {business&&select("entityType","Entity type",ENTITY_TYPES)}
      {business&&input("businessMonths","Business vintage (months)",{max:720,placeholder:"e.g. 36"})}
      {business&&input("tenureYears","Facility tenure (years)",{min:1,max:30,placeholder:"5"})}
      {!business&&input("coApplicantIncome","Co-applicant net income (₹ / month)",{max:20000000,placeholder:"Optional · 0"})}
      <label className="field">{business?"Operating city":"City"}<input name="loan_city" value={values.city} onChange={e=>setValues({...values,city:e.target.value})} placeholder="Pune" maxLength={80}/></label>
      {business?select("collateralType","Primary collateral",COLLATERALS):select("propertyType","Property type",PROPERTY_TYPES)}
      {vertical==="Agro produce"?select("commodity","Primary commodity",COMMODITIES):null}
      <label className="field">Loan purpose<select name="loan_purpose" value={values.purpose} onChange={e=>setValues({...values,purpose:e.target.value})}>{VERTICAL_PURPOSES[vertical].map(v=><option key={v}>{v}</option>)}</select></label>
    </div>}
    {!business&&!withUs&&<label className="field">Property details *<textarea name="loan_propertyDetails" rows={2} maxLength={1000} value={values.propertyDetails} onChange={e=>setValues({...values,propertyDetails:e.target.value})} placeholder="Project, address, unit / plot no., builder, carpet area, ready or under construction..."/></label>}
    {touched&&missing.length>0&&<p role="alert" className="form-error intake-warning"><AlertTriangle size={14}/> Please fill the mandatory fields: {missing.join(", ")}.</p>}
    <label className="field">Loan advisor notes<textarea name="loan_notes" rows={2} maxLength={2000} value={values.notes} onChange={e=>setValues({...values,notes:e.target.value})} placeholder="Business context, seasonality, collateral or special considerations..."/></label>
    <label className="checkbox-label loan-consent"><input type="checkbox" name="loan_consent" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>The client consents to storing their financial details and assessing loan eligibility. This does not authorize a lender submission.</span></label>
    <div className="intake-security"><ShieldCheck size={13}/>Self-declared details · No credit bureau pull · No automatic bank submission</div>
  </div>;
}
export function ClientLoanOption({client}:{client?:Client}) {
  const {data}=useCRM();const [enabled,setEnabled]=useState(client?.homeLoan||false);
  if(!data.permissions.viewLoans||!data.permissions.manageLoans||!data.permissions.viewFinancials)return null;
  const profile=data.finance.profiles.find(p=>p.clientId===client?.id);
  return <section className={`client-loan-option ${enabled?"enabled":""}`}><label className="loan-optin-header"><span className="large-icon mint"><Landmark size={19}/></span><span><b>Financing assistance</b><small>Match this client with suitable banks & financers</small></span><input name="homeLoan" type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)} aria-label="Home loan required"/></label>{enabled&&<LoanIntakeFields profile={profile} budget={client?.budget} city={data.business.city} defaultMode="with-us"/>}</section>;
}
