import { db } from "@/db";
import { commissions, receipts, partnerAgreements, audit, clients, integrations, leads, members, partnerProfiles, quotationItems, quotations, reraProjects, tasks, worksheetDeliveries, worksheets } from "@/db/schema";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { capture } from "@/lib/automation";
import { clean, financeContext, financeFailure, guardOrigin, numberInput, requireCondition } from "@/lib/finance-service";
import { documentColumns } from "@/lib/finance-store";
import { buildQuotation } from "@/lib/quotation";
import { fetchConfiguredFeed, sampleProjects, upsertProjects } from "@/lib/rera";
import { buildWorksheet } from "@/lib/worksheet";
import { sendWorksheetToMember } from "@/lib/member-whatsapp";
import { loadWorkspace } from "@/lib/workspace";
import { generateBrief, invoiceDrafts, runWorkflows, settleQuotation, weeklyReport } from "@/lib/workflow";
import { AGREEMENT_STATUSES, RECEIPT_METHODS, MAHARASHTRA_LOCATIONS, QUOTATION_STATUSES, TASK_CATEGORIES, TASK_STATUSES, VERTICALS } from "@/lib/operations-model";
import { loanProfiles, lenders, properties, visits, loanApplications } from "@/db/schema";

export async function POST(req:NextRequest) {
  try {
    guardOrigin(req);const ctx=await financeContext(req);const {action,payload:p={}}=await req.json();
    let id:number|undefined,message="Changes saved";
    const log=async(actionName:string,detail:string)=>{await db.insert(audit).values({actorId:ctx.user.id,actorName:ctx.user.name,action:actionName,detail});};
    if(action==="partner.save") {
      ctx.allow("managePartnerProfile");
      const memberId=p.id&&ctx.p.viewAllClients?numberInput(p.id,"Partner",1):ctx.user.id;
      const [partner]=await db.select().from(members).where(eq(members.id,memberId));
      requireCondition(partner,"Partner account not found.",404);
      const firmName=clean(p.firmName,120);requireCondition(firmName.length>1,"Enter your firm or partner name.");
      const gstin=clean(p.gstin,30).toUpperCase();requireCondition(!gstin||/^[0-9A-Z]{15}$/.test(gstin),"Enter a valid 15-character GSTIN or leave it blank.");
      const values={firmName,partnerType:clean(p.partnerType,80)||"Channel Partner",gstin,region:clean(p.region,100),districts:clean(p.districts,300),verticals:clean(p.verticals,200)||"Real estate",commissionBps:numberInput(p.commissionBps,"Commission basis points",0,5000),about:clean(p.about,1200),status:"Active",updatedAt:new Date().toISOString()};
      const [saved]=await db.insert(partnerProfiles).values({...values,memberId}).onConflictDoUpdate({target:partnerProfiles.memberId,set:values}).returning();id=saved.id;
      await log("Partner profile updated",`${firmName} profile saved; ${values.commissionBps/100}% indicative commission.`);message="Partner profile saved";
    } else if(action==="member.whatsapp") {
      const memberId=p.id&&ctx.p.manageTeam?numberInput(p.id,"Team member",1):ctx.user.id;
      const phone=clean(p.personalWhatsapp,30).replace(/[^+\d]/g,"");const optIn=p.worksheetOptIn===true;
      requireCondition(optIn?/^\+?\d{8,16}$/.test(phone):!phone||/^\+?\d{8,16}$/.test(phone),"Enter a valid WhatsApp number with country code.");
      await db.update(members).set({personalWhatsapp:phone,worksheetOptIn:optIn}).where(eq(members.id,memberId));
      await log("Worksheet delivery preference saved",`${ctx.user.name} updated their daily worksheet WhatsApp preferences.`);message="Worksheet delivery preferences saved";
    } else if(action==="quotation.create") {
      ctx.allow("manageBilling");ctx.allow("viewFinancials");
      const client=await ctx.client(numberInput(p.clientId,"Client",1));
      const vertical=VERTICALS.includes(p.vertical)?p.vertical:"Real estate";
      const [property]=p.propertyId?await db.select().from(properties).where(eq(properties.id,numberInput(p.propertyId,"Property",1))):[];
      const [lender]=p.lenderId?await db.select().from(lenders).where(eq(lenders.id,numberInput(p.lenderId,"Lender",1))):[];
      const [profile]=await db.select().from(loanProfiles).where(eq(loanProfiles.clientId,client.id));
      requireCondition(property||profile?.propertyValue,"Select a property or save a financing intake with a property value.");
      const calc=buildQuotation({vertical,property,lender,profile,state:clean(p.state,60)||"Maharashtra",loanAmount:Math.round(Number(p.loanAmount||0)*100000)||profile?.requestedAmount,advisoryFeeBps:numberInput(p.advisoryFeeBps,"Advisory fee basis points",0,500),legalFee:numberInput(p.legalFee,"Legal fee",0,1000000),valuationFee:numberInput(p.valuationFee,"Valuation fee",0,1000000),includeBrokerage:p.includeBrokerage!==false});
      const reference=`EST-Q-${Date.now().toString(36).toUpperCase().slice(-7)}`;
      const [quote]=await db.insert(quotations).values({reference,clientId:client.id,propertyId:property?.id??null,lenderId:lender?.id??null,vertical,status:"Draft",propertyValue:calc.propertyValue,loanAmount:calc.loanAmount,subtotal:calc.subtotal,taxTotal:calc.taxTotal,grandTotal:calc.grandTotal,cashRequirement:calc.cashRequirement,note:clean(p.note,2000),validUntil:new Date(Date.now()+14*86400000).toISOString(),createdById:ctx.user.id}).returning();
      await db.insert(quotationItems).values(calc.lines.map(l=>({...l,quotationId:quote.id})));id=quote.id;
      await log("Quotation created",`${reference} for ${client.name} · ${calc.lines.length} estimated expense lines.`);message=`Quotation created with ${calc.lines.length} cost lines`;
    } else if(action==="quotation.status") {
      ctx.allow("manageBilling");const [quote]=await db.select().from(quotations).where(eq(quotations.id,numberInput(p.id,"Quotation",1)));
      requireCondition(quote,"Quotation not found.",404);await ctx.client(quote.clientId);requireCondition(QUOTATION_STATUSES.includes(p.status),"Choose a valid quotation stage.");
      const allowed:Record<string,string[]>={Draft:["Shared","Accepted","Expired","Cancelled"],Shared:["Accepted","Invoiced","Expired","Cancelled"],Accepted:["Invoiced","Cancelled"],Invoiced:[],Paid:[],Expired:["Draft"],Cancelled:["Draft"]};
      requireCondition(p.status===quote.status||allowed[quote.status]?.includes(p.status),"That quotation stage change is not available.");
      const invoiceNumber=p.status==="Invoiced"?`EST-INV-${Date.now().toString(36).toUpperCase().slice(-7)}`:quote.invoiceNumber;
      await db.update(quotations).set({status:p.status,invoiceNumber,updatedAt:new Date().toISOString()}).where(eq(quotations.id,quote.id));
      await log("Quotation status updated",`${quote.reference} changed from ${quote.status} to ${p.status}.`);message=`Quotation ${p.status.toLowerCase()}`;
      if(p.status==="Accepted"){try{await invoiceDrafts();message="Quotation accepted — an invoice task was created";}catch{message="Quotation accepted — the invoice task will be created on the next workflow run";}}
    } else if(action==="quotation.modify") {
      ctx.allow("manageBilling");const [quote]=await db.select().from(quotations).where(eq(quotations.id,numberInput(p.id,"Quotation",1)));
      requireCondition(quote,"Quotation not found.",404);await ctx.client(quote.clientId);
      requireCondition(["Draft","Shared"].includes(quote.status),"Only draft or shared quotations can be modified. Cancel and re-issue instead.");
      const validUntil=clean(p.validUntil,40)?new Date(clean(p.validUntil,40)):null;requireCondition(!validUntil||Number.isFinite(+validUntil),"Enter a valid expiry date.");
      await db.update(quotations).set({note:clean(p.note,2000),validUntil:validUntil?validUntil.toISOString():null,updatedAt:new Date().toISOString()}).where(eq(quotations.id,quote.id));
      await log("Quotation modified",`${quote.reference} details updated.`);message="Quotation updated";
    } else if(action==="invoice.create") {
      ctx.allow("manageInvoicing");const [quote]=await db.select().from(quotations).where(eq(quotations.id,numberInput(p.id,"Quotation",1)));
      requireCondition(quote,"Quotation not found.",404);await ctx.client(quote.clientId);
      requireCondition(["Shared","Accepted"].includes(quote.status),"Only shared or accepted quotations can be invoiced.");
      const invoiceNumber=`EST-INV-${Date.now().toString(36).toUpperCase().slice(-7)}`;
      await db.update(quotations).set({status:"Invoiced",invoiceNumber,updatedAt:new Date().toISOString()}).where(eq(quotations.id,quote.id));id=quote.id;
      await log("Invoice generated",`${invoiceNumber} raised from ${quote.reference}.`);message=`Invoice ${invoiceNumber} generated`;
    } else if(action==="receipt.create") {
      ctx.allow("manageInvoicing");const [quote]=await db.select().from(quotations).where(eq(quotations.id,numberInput(p.quotationId,"Invoice",1)));
      requireCondition(quote,"Invoice not found.",404);await ctx.client(quote.clientId);
      requireCondition(quote.status==="Invoiced","Receipts can only be recorded against an issued invoice.");
      const amount=numberInput(p.amount,"Receipt amount",1,2000000000);
      const method=RECEIPT_METHODS.includes(p.method)?p.method:"Bank transfer";
      const [paid]=await db.select({total:sql<number>`coalesce(sum(${receipts.amount}),0)::int`}).from(receipts).where(eq(receipts.quotationId,quote.id));
      requireCondition(amount<=quote.grandTotal-(paid?.total||0),"Receipt exceeds the outstanding invoice balance.");
      const receiptNumber=`EST-RCT-${Date.now().toString(36).toUpperCase().slice(-7)}`;
      const [row]=await db.insert(receipts).values({receiptNumber,quotationId:quote.id,clientId:quote.clientId,amount,method,reference:clean(p.reference,120),note:clean(p.note,500),createdById:ctx.user.id}).returning();id=row.id;
      if((paid?.total||0)+amount>=quote.grandTotal)await db.update(quotations).set({status:"Paid",updatedAt:new Date().toISOString()}).where(eq(quotations.id,quote.id));
      await log("Receipt issued",`${receiptNumber} for ${quote.invoiceNumber||quote.reference}.`);message=`Receipt ${receiptNumber} issued`;
      if((paid?.total||0)+amount>=quote.grandTotal){await settleQuotation(quote.id);message=`Receipt ${receiptNumber} issued — invoice paid, deal closed and commission calculated`;}
    } else if(action==="agreement.save"||action==="agreement.delete") {
      ctx.allow("managePartnerProfile");
      if(action==="agreement.delete") {
        const [row]=await db.select().from(partnerAgreements).where(eq(partnerAgreements.id,numberInput(p.id,"Agreement",1)));
        requireCondition(row,"Agreement not found.",404);requireCondition(row.memberId===ctx.user.id||ctx.p.viewAllClients,"This agreement belongs to another partner.",403);
        await db.delete(partnerAgreements).where(eq(partnerAgreements.id,row.id));await log("Agreement removed",`${row.developerName} agreement removed.`);message="Agreement removed";
      } else {
        const memberId=p.memberId&&ctx.p.viewAllClients?numberInput(p.memberId,"Partner",1):ctx.user.id;
        const developerName=clean(p.developerName,140);requireCondition(developerName.length>1,"Enter the builder / developer name.");
        const commissionBps=numberInput(p.commissionBps,"Commission basis points",0,5000);requireCondition(commissionBps>0,"Enter the agreed commission percentage.");
        const status=AGREEMENT_STATUSES.includes(p.status)?p.status:"Active";
        const date=(v:unknown)=>{const s=clean(v,40);if(!s)return null;const d=new Date(s);requireCondition(Number.isFinite(+d),"Enter valid agreement dates.");return d.toISOString();};
        const values={memberId,developerName,projectName:clean(p.projectName,140),commissionBps,terms:clean(p.terms,3000),signedOn:date(p.signedOn),validUntil:date(p.validUntil),status};
        if(p.id){const [row]=await db.select().from(partnerAgreements).where(eq(partnerAgreements.id,numberInput(p.id,"Agreement",1)));requireCondition(row&&(row.memberId===ctx.user.id||ctx.p.viewAllClients),"Agreement not found.",404);
          await db.update(partnerAgreements).set(values).where(eq(partnerAgreements.id,row.id));id=row.id;}
        else{const [row]=await db.insert(partnerAgreements).values({...values,createdById:ctx.user.id}).returning();id=row.id;}
        await log("Partner agreement saved",`${developerName}: ${commissionBps/100}% commission.`);message="Builder agreement saved";
      }
    } else if(action==="ai.brief") {
      const [lead]=await db.select().from(leads).where(eq(leads.id,numberInput(p.leadId,"Lead",1)));
      requireCondition(lead,"Lead not found.",404);
      if(lead.clientId)await ctx.client(lead.clientId);else requireCondition(ctx.p.viewAllClients||lead.memberId===ctx.user.id,"This lead is outside your scope.",403);
      const brief=await generateBrief(lead.id,true);id=lead.id;
      message=brief?.source==="claude"?"AI brief generated with Claude":"Brief refreshed (rule-based — add ANTHROPIC_API_KEY for Claude)";
    } else if(action==="workflow.run") {
      ctx.allow("manageSettings");const result=await runWorkflows();
      const total=Object.values(result).filter(v=>v>0).reduce((n,v)=>n+v,0);
      await log("Workflow engine run",`${total} automated actions: ${Object.entries(result).map(([k,v])=>`${k} ${v}`).join(", ")}.`);message=`Workflow engine ran — ${total} automated actions`;
    } else if(action==="report.weekly") {
      ctx.allow("manageSettings");const text=await weeklyReport(true);message=text?"Weekly report generated":"Report already generated";
    } else if(action==="commission.pay") {
      ctx.allow("managePartnerProfile");requireCondition(ctx.p.viewAllClients,"Only an administrator can mark commissions paid.",403);
      const [row]=await db.select().from(commissions).where(eq(commissions.id,numberInput(p.id,"Commission",1)));
      requireCondition(row,"Commission not found.",404);requireCondition(row.status==="Payable","This commission is already settled.");
      await db.update(commissions).set({status:"Paid",paidAt:new Date().toISOString()}).where(eq(commissions.id,row.id));
      await log("Commission paid",`Commission #${row.id} marked paid.`);message="Commission marked paid";
    } else if(action==="task.create") {
      ctx.allow("manageTasks");const title=clean(p.title,180);requireCondition(title.length>2,"Enter a task title.");
      requireCondition(TASK_CATEGORIES.includes(p.category),"Choose a task category.");
      const assigneeId=p.assigneeId?numberInput(p.assigneeId,"Assignee",1):ctx.user.id;
      const [assignee]=await db.select().from(members).where(and(eq(members.id,assigneeId),eq(members.active,true)));requireCondition(assignee,"Choose an active assignee.");
      const clientId=p.clientId?numberInput(p.clientId,"Client",1):null;if(clientId)await ctx.client(clientId);
      const dueAt=clean(p.dueAt,40)?new Date(clean(p.dueAt,40)).toISOString():null;
      const [task]=await db.insert(tasks).values({title,category:p.category,priority:["High","Normal","Low"].includes(p.priority)?p.priority:"Normal",assigneeId,clientId,relatedType:"Manual",dueAt,note:clean(p.note,2000),createdById:ctx.user.id}).returning();id=task.id;
      await log("Task created",`${title} assigned to ${assignee.name}.`);message="Pending task added";
    } else if(action==="task.status") {
      ctx.allow("manageTasks");const [task]=await db.select().from(tasks).where(eq(tasks.id,numberInput(p.id,"Task",1)));
      requireCondition(task,"Task not found.",404);if(task.clientId)await ctx.client(task.clientId);else requireCondition(ctx.p.viewAllClients||task.assigneeId===ctx.user.id,"This task is outside your scope.",403);
      requireCondition(TASK_STATUSES.includes(p.status),"Choose a valid task status.");
      await db.update(tasks).set({status:p.status,completedAt:p.status==="Completed"?new Date().toISOString():null}).where(eq(tasks.id,task.id));
      message=`Task ${p.status.toLowerCase()}`;
    } else if(action==="task.snooze") {
      ctx.allow("manageTasks");const [task]=await db.select().from(tasks).where(eq(tasks.id,numberInput(p.id,"Task",1)));requireCondition(task,"Task not found.",404);
      const date=new Date(clean(p.dueAt,40));requireCondition(Number.isFinite(+date)&&+date>Date.now(),"Choose a future date.");
      await db.update(tasks).set({dueAt:date.toISOString()}).where(eq(tasks.id,task.id));message="Task due date updated";
    } else if(action==="worksheet.generate"||action==="worksheet.dispatch") {
      ctx.allow(action==="worksheet.dispatch"?"sendWorksheet":"manageTasks");
      const date=new Date().toISOString().slice(0,10);
      const [taskRows,visitRows,leadRows,appRows,quoteRows,team]=await Promise.all([
        db.select().from(tasks),db.select().from(visits),db.select({id:leads.id,name:leads.name,memberId:leads.memberId,unread:leads.unread}).from(leads),
        db.select({status:loanApplications.status,clientId:loanApplications.clientId}).from(loanApplications),
        db.select({status:quotations.status,clientId:quotations.clientId}).from(quotations),
        db.select().from(members).where(eq(members.active,true)).orderBy(members.id),
      ]);
      const input={date,tasks:taskRows,visits:visitRows,leads:leadRows,applications:appRows,quotations:quoteRows};
      const summaries=team.map(m=>buildWorksheet(m,input));
      const [sheet]=await db.insert(worksheets).values({workDate:date,summary:`${summaries.length} member work sheets · ${summaries.reduce((n,s)=>n+s.stats.tasks,0)} pending tasks.`,createdById:ctx.user.id}).onConflictDoUpdate({target:worksheets.workDate,set:{summary:`${summaries.length} member work sheets · ${summaries.reduce((n,s)=>n+s.stats.tasks,0)} pending tasks.`,createdById:ctx.user.id}}).returning();id=sheet.id;
      let sent=0,drafts=0,failed=0;
      for(const summary of summaries) {
        const member=team.find(m=>m.id===summary.memberId)!;
        const status=action==="worksheet.dispatch"?await sendWorksheetToMember(member,summary):"Draft";
        if(status==="Sent")sent++;else if(status==="Failed")failed++;else drafts++;
        await db.insert(worksheetDeliveries).values({worksheetId:sheet.id,memberId:member.id,status,body:summary.text}).onConflictDoUpdate({target:[worksheetDeliveries.worksheetId,worksheetDeliveries.memberId],set:{status,body:summary.text}});
      }
      await log("Daily worksheet generated",`${date}: ${team.length} personal work sheets · ${sent} sent, ${drafts} drafts, ${failed} failed.`);
      message=action==="worksheet.dispatch"?`Daily worksheet dispatched: ${sent} sent, ${drafts} saved as drafts${failed?`, ${failed} failed`:""}`:`${team.length} personalized worksheets generated as drafts`;
    } else if(action==="rera.refresh") {
      ctx.allow("manageRera");const location=clean(p.location,80)||"All Maharashtra";requireCondition(MAHARASHTRA_LOCATIONS.includes(location as never),"Choose a Maharashtra location.");
      requireCondition(process.env.RERA_FEED_URL,"No RERA_FEED_URL is configured. Add a normalized registry feed in server environment, or use the illustrative sample feed.",400);
      let records;try{records=await fetchConfiguredFeed(location);}catch(e){requireCondition(false,e instanceof Error?e.message:"Could not refresh the registry feed.",400);}
      const result=await upsertProjects(records);
      await log("RERA feed refreshed",`${location}: ${result.received} normalized project rows received.`);message=`${result.received} registered projects received for ${location}`;
    } else if(action==="rera.sample") {
      ctx.allow("manageRera");const result=await upsertProjects(sampleProjects().map(r=>({...r,dataSource:"Sample feed"})));
      await db.insert(integrations).values({source:"RERA Maharashtra",status:"Sample feed",detail:"Illustrative Maharashtra project records. Configure RERA_FEED_URL for a real normalized registry feed.",updatedAt:new Date().toISOString()}).onConflictDoUpdate({target:integrations.source,set:{status:"Sample feed",detail:"Illustrative Maharashtra project records. Configure RERA_FEED_URL for a real normalized registry feed.",updatedAt:new Date().toISOString()}});
      message=`${result.received} illustrative Maharashtra project records loaded`;
    } else if(action==="rera.generateLeads") {
      ctx.allow("manageRera");const location=clean(p.location,80)||"All Maharashtra";requireCondition(MAHARASHTRA_LOCATIONS.includes(location as never),"Choose a Maharashtra location.");
      const limit=Math.min(20,Math.max(1,numberInput(p.limit||10,"Lead count",1,20)));
      const locationCondition=or(eq(reraProjects.district,location),eq(reraProjects.taluka,location));
      const condition=location==="All Maharashtra"?isNull(reraProjects.leadId):and(isNull(reraProjects.leadId),locationCondition);
      const projects=await db.select().from(reraProjects).where(condition).orderBy(desc(reraProjects.registrationDate)).limit(limit);
      requireCondition(projects.length,"No unclaimed recently registered projects match this location.");
      let created=0;
      for(const project of projects) {
        const lead=await capture({name:project.promoter||project.projectName,source:"RERA Maharashtra",externalId:`rera:${project.registrationNumber}`,location:project.taluka||project.district,demo:project.dataSource==="Sample feed"});
        if(lead){await db.update(reraProjects).set({leadId:lead.id}).where(eq(reraProjects.id,project.id));if(lead.clientId)await db.update(clients).set({company:project.promoter,vertical:"Real estate"}).where(eq(clients.id,lead.clientId));created++;}
      }
      await log("RERA leads generated",`${location}: ${created} recently registered projects converted into advisor leads.`);message=`${created} ${location} projects added to the lead inbox`;id=created;
    } else throw new Error("Unknown operations action");
    return Response.json({ok:true,id,message,data:await loadWorkspace(ctx.user.id)});
  }catch(error){return financeFailure(error);}
}
