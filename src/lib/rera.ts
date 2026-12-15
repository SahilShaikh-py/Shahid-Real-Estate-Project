import { db } from "@/db";
import { integrations, reraProjects } from "@/db/schema";
import { sql } from "drizzle-orm";
import { MAHARASHTRA_LOCATIONS } from "./operations-model";

export type ReraRecord = { registrationNumber:string; projectName:string; promoter?:string; district?:string; taluka?:string; location?:string; projectType?:string; registrationDate?:string; status?:string; statusFlags?:string; sourceUrl?:string; dataSource?:string };
const official="https://maharera.maharashtra.gov.in/";
const clean=(v:unknown,max=300)=>String(v??"").trim().slice(0,max);
export const reraFeedConfigured=()=>!!process.env.RERA_FEED_URL;
export function normalizeFeedRow(row:Record<string,unknown>):ReraRecord|null {
  const get=(...keys:string[])=>{for(const k of keys){const v=row[k];if(v!==undefined&&v!==null&&String(v).trim())return String(v).trim();}return "";};
  const registrationNumber=get("registration_number","registrationNumber","rera_number","reraNumber").slice(0,80);
  const projectName=get("project_name","projectName","name","project").slice(0,180);
  if(!registrationNumber||!projectName)return null;
  const dateValue=get("registration_date","registrationDate","last_modified","lastModified","modified_on");
  const parsed=dateValue?new Date(dateValue):null;
  const flags=Array.isArray(row.status_flags)?row.status_flags.join(", "):get("status_flags","statusFlags");
  return {registrationNumber,projectName,promoter:get("promoter_name","promoter","promoterName","developer").slice(0,180),district:get("district","District").slice(0,100),taluka:get("taluka","Taluka","city","location").slice(0,100),location:get("location","taluka","city").slice(0,100)||get("taluka","Taluka").slice(0,100),projectType:get("project_type","projectType","type").slice(0,80)||"Registered project",registrationDate:parsed&&Number.isFinite(+parsed)?parsed.toISOString():undefined,status:get("status","Status").slice(0,80)||"Registered",statusFlags:flags.slice(0,300),sourceUrl:get("detail_url","detailUrl","source_url","sourceUrl","url").slice(0,400)||official,dataSource:"Configured feed"};
}
export async function fetchConfiguredFeed(location="All Maharashtra") {
  if(!reraFeedConfigured())throw new Error("No RERA feed is configured. Add RERA_FEED_URL (and optional RERA_FEED_TOKEN) to your server environment.");
  const url=new URL(process.env.RERA_FEED_URL!);
  if(url.protocol!=="https:")throw new Error("RERA_FEED_URL must use HTTPS.");
  if(location!=="All Maharashtra")url.searchParams.set("district",location);
  const headers:Record<string,string>={"User-Agent":"EstateFlow-CRM/1.0 (configured registry feed adapter)","Accept":"application/json"};
  if(process.env.RERA_FEED_TOKEN)headers.Authorization=`Bearer ${process.env.RERA_FEED_TOKEN}`;
  const res=await fetch(url,{headers,signal:AbortSignal.timeout(15000),cache:"no-store"});
  if(!res.ok)throw new Error(`The configured registry feed returned ${res.status}.`);
  const json:unknown=await res.json();
  const rows=Array.isArray(json)?json:(json&&typeof json==="object"&&Array.isArray((json as {items?:unknown}).items)?(json as {items:unknown[]}).items:[]);
  if(!rows.length)throw new Error("The configured feed returned no project rows.");
  return rows.slice(0,200).map((r)=>normalizeFeedRow(r&&typeof r==="object"?r as Record<string,unknown>:{})).filter((r):r is ReraRecord=>!!r);
}
export async function upsertProjects(records:ReraRecord[]) {
  let inserted=0,updated=0;
  for(const record of records) {
    if(record.district&&!MAHARASHTRA_LOCATIONS.some(l=>l.toLowerCase()===record.district!.toLowerCase()))continue;
    const values={registrationNumber:record.registrationNumber,projectName:record.projectName,promoter:record.promoter||"",district:record.district||"",taluka:record.taluka||"",location:record.location||record.taluka||"",projectType:record.projectType||"Registered project",registrationDate:record.registrationDate||null,status:record.status||"Registered",statusFlags:record.statusFlags||"",sourceUrl:record.sourceUrl||official,dataSource:record.dataSource||"Configured feed"};
    const result=await db.insert(reraProjects).values(values).onConflictDoUpdate({target:reraProjects.registrationNumber,set:{...values,createdAt:sql`crm_rera_projects.created_at`}}).returning({id:reraProjects.id});
    if(result.length)inserted++;else updated++;
  }
  await db.insert(integrations).values({source:"RERA Maharashtra",status:"Connected",detail:`Configured registry feed · ${records.length} normalized project rows received.`,updatedAt:new Date().toISOString()}).onConflictDoUpdate({target:integrations.source,set:{status:"Connected",detail:`Configured registry feed · ${records.length} normalized project rows received.`,updatedAt:new Date().toISOString()}});
  return {inserted,updated,received:records.length};
}
export function sampleProjects():ReraRecord[] {
  const now=Date.now(),day=86400000;
  const rows:[string,string,string,string,string,string,string,number][]=[
    ["SAMPLE-MH-PUN-0001","Verdant Row Houses","Sample promoter","Pune","Hinjawadi","Hinjawadi","Residential",2],
    ["SAMPLE-MH-PUN-0002","Orchard View Residences","Sample promoter","Pune","Wakad","Wakad","Residential",5],
    ["SAMPLE-MH-MUM-0003","Harbourline Heights","Sample promoter","Mumbai Suburban","Andheri","Andheri West","Residential",1],
    ["SAMPLE-MH-THA-0004","Lakeview Terraces","Sample promoter","Thane","Kalyan","Kalyan West","Residential",4],
    ["SAMPLE-MH-RAI-0005","Coastal Grove","Sample promoter","Raigad","Panvel","Panvel","Residential",8],
    ["SAMPLE-MH-NSK-0006","Vineyard Estates","Sample promoter","Nashik","Igatpuri","Igatpuri","Residential",11],
    ["SAMPLE-MH-NAG-0007","Orange Fields","Sample promoter","Nagpur","Hingna","Hingna","Mixed use",14],
    ["SAMPLE-MH-PAL-0008","Palghar Greens","Sample promoter","Palghar","Vasai","Vasai","Residential",18],
  ];
  return rows.map(([registrationNumber,projectName,promoter,district,taluka,location,projectType,age])=>({registrationNumber,projectName,promoter:`${promoter.trim()} (illustrative)`,district,taluka,location,projectType,registrationDate:new Date(now-age*day).toISOString(),status:"Sample registry record",statusFlags:"Sample feed — verify on the official portal",sourceUrl:official,dataSource:"Sample feed"}));
}
