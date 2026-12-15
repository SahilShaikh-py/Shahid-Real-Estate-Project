import "dotenv/config";
import { db,pool } from "@/db";
import { activities,clients,financeEvents,leads,loanProfiles,partnerProfiles,quotations,reraProjects,tasks,worksheetDeliveries,worksheets } from "@/db/schema";
import { eq,inArray,like,sql } from "drizzle-orm";
async function cleanup(){
  if(process.env.CRM_AUTH_ACCOUNTS||process.env.CRM_PRIVATE_WORKSPACE==="true")throw new Error("Cleanup only for the local sample workspace.");
  await db.transaction(async tx=>{
    const reraLeads=await tx.select({id:leads.id,clientId:leads.clientId}).from(leads).where(eq(leads.source,"RERA Maharashtra"));
    const leadIds=reraLeads.map(l=>l.id);
    if(leadIds.length){await tx.update(reraProjects).set({leadId:null}).where(inArray(reraProjects.leadId,leadIds));await tx.delete(activities).where(inArray(activities.leadId,leadIds));await tx.delete(leads).where(inArray(leads.id,leadIds));}
    await tx.execute(sql`update crm_rera_projects set lead_id = null where lead_id not in (select id from crm_leads)`);
    const clientIds=reraLeads.map(l=>l.clientId).filter((v):v is number=>!!v);
    if(clientIds.length){await tx.delete(financeEvents).where(inArray(financeEvents.clientId,clientIds));await tx.delete(clients).where(inArray(clients.id,clientIds));}
    await tx.delete(quotations).where(eq(quotations.note,"API test quotation"));
    await tx.delete(tasks).where(like(tasks.title,"API operations test task%"));
    await tx.delete(worksheetDeliveries);await tx.delete(worksheets);
    await tx.delete(partnerProfiles).where(eq(partnerProfiles.firmName,"QA Partner House"));
    const [kiran]=await tx.select({id:clients.id}).from(clients).where(eq(clients.name,"Kiran Deshmukh")).limit(1);
    if(kiran)await tx.update(loanProfiles).set({purpose:"Machinery purchase",businessName:"Deshmukh Fabrication Works",annualTurnover:42000000,businessMonths:72,requestedAmount:6500000,propertyValue:9500000,monthlyIncome:210000,employmentMonths:72,creditScore:765,collateralType:"Plant & machinery",city:"Pune",tenureYears:7,consent:true,notes:"Illustrative business / agro financing case with self-declared details."}).where(eq(loanProfiles.clientId,kiran.id));
    console.log(`Removed ${leadIds.length} RERA test lead(s), fixture quotation/task/worksheets/partner profile and restored the MSME sample.`);
  });
}
cleanup().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>pool.end());
