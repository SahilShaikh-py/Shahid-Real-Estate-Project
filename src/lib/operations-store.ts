import { db } from "@/db";
import { aiBriefs, automationLog, commissions, leads, receipts, partnerAgreements, clients, financeEvents, integrations, lenders, loanProfiles, members, partnerProfiles, permissions, properties, quotationItems, quotations, reraProjects, settings, tasks, worksheetDeliveries, worksheets } from "@/db/schema";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { privateAccessEnabled } from "./access";
import { adminPermission, defaultPermission, ROLES, type Permission } from "./permissions";
import { sampleProjects, upsertProjects } from "./rera";
export type OperationsData = Awaited<ReturnType<typeof loadOperations>>;
export async function ensureOperations() {
  await db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(851948)`);
    const [prefs]=await tx.select().from(settings).limit(1);
    for(const role of ROLES) {
      const p=role==="Admin"?adminPermission():defaultPermission(role);
      const [existing]=await tx.select({role:permissions.role}).from(permissions).where(eq(permissions.role,role));
      if(!existing){await tx.insert(permissions).values(p);continue;}
      if(!["Admin","Staff","Channel Partner"].includes(role))continue;
      await tx.update(permissions).set({manageBilling:p.manageBilling,manageTasks:p.manageTasks,sendWorksheet:p.sendWorksheet,manageRera:p.manageRera,managePartnerProfile:p.managePartnerProfile}).where(eq(permissions.role,role));
    }
    // Reports and invoicing were added later: grant them to Admin once, then leave the matrix to the admin.
    await tx.update(permissions).set({manageInvoicing:true,viewReports:true}).where(eq(permissions.role,"Admin"));
    const [partnerCount]=await tx.select({total:sql<number>`count(*)::int`}).from(partnerProfiles);
    if(!partnerCount?.total) {
      const partners=await tx.select().from(members).where(eq(members.role,"Channel Partner"));
      for(const p of partners)await tx.insert(partnerProfiles).values({memberId:p.id,firmName:`${p.name.split(" ")[0]} & Associates`,partnerType:"Channel Partner",region:"Maharashtra",districts:"Pune, Mumbai Suburban, Thane",verticals:"Real estate, MSME",commissionBps:75,about:"Illustrative partner profile for the sample workspace."});
    }
    const [quoteCount]=await tx.select({total:sql<number>`count(*)::int`}).from(quotations);
    if(!quoteCount?.total && !privateAccessEnabled()) {
      const {buildQuotation}=await import("./quotation");
      const book=await tx.select().from(clients).orderBy(clients.id).limit(8);
      const catalog=await tx.select().from(properties).orderBy(properties.id);
      const lenderRows=await tx.select().from(lenders).orderBy(lenders.id);
      const [admin]=await tx.select().from(members).where(eq(members.role,"Admin")).limit(1);
      for(let i=0;i<book.length;i++) {
        const property=catalog[i%catalog.length],lender=lenderRows[i%lenderRows.length];
        const calc=buildQuotation({vertical:"Real estate",property,lender,state:"Maharashtra",loanAmount:Math.round(property.price*.75)});
        const [quote]=await tx.insert(quotations).values({reference:`EST-Q-${String(2401+i).padStart(5,"0")}`,clientId:book[i].id,propertyId:property.id,lenderId:lender.id,vertical:"Real estate",status:["Draft","Shared","Accepted","Invoiced","Shared","Draft","Accepted","Shared"][i],propertyValue:calc.propertyValue,loanAmount:calc.loanAmount,subtotal:calc.subtotal,taxTotal:calc.taxTotal,grandTotal:calc.grandTotal,cashRequirement:calc.cashRequirement,invoiceNumber:i===3?`EST-INV-${2401+i}`:"",note:"Sample property cost estimate. Verify statutory rates before issuing a client quotation.",createdById:admin?.id,validUntil:new Date(Date.now()+14*86400000).toISOString()}).returning();
        await tx.insert(quotationItems).values(calc.lines.map(l=>({...l,quotationId:quote.id})));
      }
      const now=Date.now(),day=86400000;
      const taskRows=[
        ["Verify property papers and RERA registration","Documentation","High","Pending",-1],
        ["Share cost sheet with the client","Quotation","Normal","Pending",0],
        ["Confirm bank statement for loan file","Documentation","High","In progress",0],
        ["Schedule a second site visit","Site visit","Normal","Pending",1],
        ["Follow up on processing fee approval","Application","High","Pending",2],
        ["Collect GST and business registration","Documentation","Normal","Completed",-2],
        ["Review quotation for stamp duty change","Quotation","High","Pending",1],
        ["Send sanction letter to client","Application","Normal","Pending",3],
      ] as const;
      await tx.insert(tasks).values(taskRows.map(([title,category,priority,status,offset],i)=>({title,category,priority,status,assigneeId:admin?.id??null,clientId:book[i%book.length].id,relatedType:"Client",dueAt:new Date(now+offset*day+36000000).toISOString(),note:"Sample operational task for the demo workspace.",completedAt:status==="Completed"?new Date(now-day).toISOString():null,createdById:admin?.id})));
      await tx.insert(reraProjects).values(sampleProjects().map(p=>({...p,createdAt:new Date(now).toISOString()}))).onConflictDoNothing();
      await tx.insert(integrations).values({source:"RERA Maharashtra",status:"Sample feed",detail:"Illustrative Maharashtra project records. Configure RERA_FEED_URL for a real normalized registry feed.",updatedAt:new Date().toISOString()}).onConflictDoNothing();
    }
    if(!prefs?.verticalsInitialized&&!privateAccessEnabled()) {
      const [existing]=await tx.select({total:sql<number>`count(*)::int`}).from(lenders).where(sql`${lenders.verticals} != 'Real estate'`);
      if(!existing?.total) await seedVerticalSamples(tx);
      await tx.update(settings).set({verticalsInitialized:true}).where(eq(settings.id,1));
    }
  });
}
type Tx=Parameters<Parameters<typeof db.transaction>[0]>[0];
async function seedVerticalSamples(tx:Tx){
  const now=Date.now(),day=86400000;
  const [admin]=await tx.select().from(members).where(eq(members.role,"Admin")).limit(1);
  const team=await tx.select().from(members).orderBy(members.id);
      const verticalLenders=[
        {name:"Saffron Business Credit",kind:"NBFC",product:"Saffron MSME Growth",color:"blue",verticals:"MSME",purposes:"Working capital, Term loan, Machinery purchase, Business expansion, Invoice financing",employments:"Self-employed, Professional",minAnnualTurnover:2000000,minBusinessMonths:24,commodities:"All commodities",collateralTypes:"Property, Plant & machinery, Receivables",cities:"Pune, Mumbai, Nashik, Nagpur",minCreditScore:680,rateBps:1125,maxFoir:65,maxLtv:75,maxTenureYears:10,maxAmount:25000000,feeBps:100,requiredDocuments:"Identity proof, PAN card, Address proof, Bank statement, GST registration, Business registration, Financial statements, ITR, Invoice / purchase order"},
        {name:"Pinnacle SME Bank",kind:"Bank",product:"Pinnacle Business Term",color:"violet",verticals:"MSME",purposes:"Term loan, Machinery purchase, Business expansion",employments:"Self-employed, Professional",minAnnualTurnover:5000000,minBusinessMonths:36,commodities:"All commodities",collateralTypes:"Property, Plant & machinery",cities:"All cities",minCreditScore:720,rateBps:995,maxFoir:60,maxLtv:70,maxTenureYears:8,maxAmount:40000000,feeBps:50,requiredDocuments:"Identity proof, PAN card, Address proof, Bank statement, GST registration, Business registration, Financial statements, ITR, Collateral papers"},
        {name:"Krishi Value Finance",kind:"Housing finance",product:"Krishi Produce Cycle",color:"sage",verticals:"Agro produce",purposes:"Crop production, Farm equipment, Cold storage, Warehouse receipt, Produce marketing",employments:"Self-employed, Professional",minAnnualTurnover:1000000,minBusinessMonths:12,commodities:"Grains, Pulses, Fruits & vegetables, Cotton",collateralTypes:"Warehouse receipts, Standing crop, Property",cities:"Nashik, Nagpur, Pune, Solapur, Aurangabad",minCreditScore:650,rateBps:1050,maxFoir:65,maxLtv:80,maxTenureYears:7,maxAmount:15000000,feeBps:75,requiredDocuments:"Identity proof, PAN card, Address proof, Bank statement, GST registration, Business registration, Financial statements, ITR, Produce records, Warehouse receipt"},
        {name:"Harvest Cooperative Credit",kind:"Financer",product:"Harvest Aggregator Facility",color:"peach",verticals:"Agro produce",purposes:"Warehouse receipt, Produce marketing, Cold storage",employments:"Self-employed, Professional",minAnnualTurnover:2500000,minBusinessMonths:18,commodities:"Grains, Pulses, Spices, Sugarcane",collateralTypes:"Warehouse receipts, Receivables, Standing crop",cities:"All cities",minCreditScore:680,rateBps:1175,maxFoir:70,maxLtv:80,maxTenureYears:5,maxAmount:12000000,feeBps:50,requiredDocuments:"Identity proof, PAN card, Address proof, Bank statement, GST registration, Business registration, Financial statements, ITR, Warehouse receipt, Produce records"},
      ];
      await tx.insert(lenders).values(verticalLenders.map(v=>({...v,demo:true,active:true,minMonthlyIncome:25000,minAge:21,maxAgeAtMaturity:70,minEmploymentMonths:0,minAmount:500000,propertyTypes:"Apartment, Villa, Townhouse, Plot + construction",turnaroundDays:7,notes:"Illustrative vertical-specific lending policy. Subject to lender verification.",reviewedAt:new Date(now).toISOString(),updatedAt:new Date(now).toISOString()}))).onConflictDoNothing();
      const verticalCases=[
        {name:"Kiran Deshmukh",company:"Deshmukh Fabrication Works",vertical:"MSME",purpose:"Machinery purchase",entityType:"LLP",businessName:"Deshmukh Fabrication Works",city:"Pune",commodity:"",collateralType:"Plant & machinery",monthlyIncome:210000,annualTurnover:42000000,businessMonths:72,creditScore:765,requestedAmount:6500000,propertyValue:9500000,tenureYears:7},
        {name:"Meera Kulkarni",company:"Kiran Textiles Pvt Ltd",vertical:"MSME",purpose:"Working capital",entityType:"Private limited",businessName:"Kiran Textiles Pvt Ltd",city:"Nashik",commodity:"",collateralType:"Receivables",monthlyIncome:260000,annualTurnover:56000000,businessMonths:96,creditScore:742,requestedAmount:8000000,propertyValue:12000000,tenureYears:6},
        {name:"Ravindra Patil",company:"Sahyadri Grain Producers",vertical:"Agro produce",purpose:"Warehouse receipt",entityType:"FPO",businessName:"Sahyadri Grain Producers",city:"Nashik",commodity:"Grains",collateralType:"Warehouse receipts",monthlyIncome:145000,annualTurnover:26000000,businessMonths:48,creditScore:720,requestedAmount:4200000,propertyValue:6000000,tenureYears:5},
        {name:"Sunita Jadhav",company:"Jadhav Cold Chain",vertical:"Agro produce",purpose:"Cold storage",entityType:"Partnership",businessName:"Jadhav Cold Chain",city:"Nagpur",commodity:"Fruits & vegetables",collateralType:"Property",monthlyIncome:185000,annualTurnover:33000000,businessMonths:60,creditScore:700,requestedAmount:7000000,propertyValue:10000000,tenureYears:6},
      ];
      const verticalClients=await tx.insert(clients).values(verticalCases.map((v,i)=>({name:v.name,email:`${v.name.toLowerCase().replace(/ /g,".").replace(/[^a-z.]/g,"")}@example.com`,phone:`+1555010${String(8800+i)}`,company:v.company,vertical:v.vertical,clientType:v.vertical==="MSME"?"Investor":"Buyer",homeLoan:true,status:"Active",source:"Manual",ownerId:team[i%team.length]?.id??admin?.id,createdById:admin?.id,budget:v.propertyValue,location:v.city,tags:v.vertical==="MSME"?"MSME, Manufacturing":"Agro, Produce",consent:true,score:72+i*4,demo:true,lastContactAt:new Date(now-2*day).toISOString(),createdAt:new Date(now-9*day).toISOString(),updatedAt:new Date(now-day).toISOString()}))).returning();
      await tx.insert(loanProfiles).values(verticalCases.map((v,i)=>({clientId:verticalClients[i].id,vertical:v.vertical,purpose:v.purpose,employment:"Self-employed",monthlyIncome:v.monthlyIncome,coApplicantIncome:0,existingEmi:8000,creditScore:v.creditScore,age:0,employmentMonths:v.businessMonths,entityType:v.entityType,businessName:v.businessName,annualTurnover:v.annualTurnover,businessMonths:v.businessMonths,commodity:v.commodity,collateralType:v.collateralType,requestedAmount:v.requestedAmount,propertyValue:v.propertyValue,tenureYears:v.tenureYears,city:v.city,propertyType:"Apartment",consent:true,notes:"Illustrative business / agro financing case with self-declared details.",createdAt:new Date(now-8*day).toISOString(),updatedAt:new Date(now-day).toISOString()})));
      await tx.insert(financeEvents).values(verticalClients.map((c,i)=>({clientId:c.id,actorId:admin?.id,actorName:admin?.name||"System",kind:"profile",body:`${verticalCases[i].vertical} financing intake saved; vertical-specific lender checks enabled.`})));
}
export async function loadOperations(clientIds:number[],memberId:number,p:Permission) {
  const scoped=(column:AnyPgColumn)=>inArray(column,clientIds);
  const [quotes,items,taskList,sheets,deliveries,projects,partners,team,receiptRows,agreementRows,commissionRows,briefRows,logRows]=await Promise.all([
    p.manageBilling||p.viewFinancials?db.select().from(quotations).where(scoped(quotations.clientId)).orderBy(desc(quotations.createdAt)):Promise.resolve([]),
    p.manageBilling||p.viewFinancials?db.select().from(quotationItems).where(inArray(quotationItems.quotationId,db.select({id:quotations.id}).from(quotations).where(scoped(quotations.clientId)))).orderBy(quotationItems.sortOrder):Promise.resolve([]),
    p.manageTasks?db.select().from(tasks).where(p.viewAllClients?or(inArray(tasks.clientId,clientIds),eq(tasks.assigneeId,memberId),eq(tasks.assigneeId,memberId)):or(eq(tasks.assigneeId,memberId),inArray(tasks.clientId,clientIds))).orderBy(tasks.dueAt):Promise.resolve([]),
    p.sendWorksheet||p.manageTasks?db.select().from(worksheets).orderBy(desc(worksheets.createdAt)).limit(30):Promise.resolve([]),
    p.sendWorksheet||p.manageTasks?db.select().from(worksheetDeliveries).orderBy(desc(worksheetDeliveries.createdAt)).limit(120):Promise.resolve([]),
    p.manageRera?db.select().from(reraProjects).orderBy(desc(reraProjects.registrationDate)).limit(200):Promise.resolve([]),
    p.managePartnerProfile||p.manageAccess?db.select().from(partnerProfiles):Promise.resolve([]),
    p.sendWorksheet||p.manageTasks?db.select().from(members).orderBy(members.id):Promise.resolve([]),
    p.manageInvoicing||p.manageBilling||p.viewFinancials?db.select().from(receipts).where(scoped(receipts.clientId)).orderBy(desc(receipts.receivedAt)):Promise.resolve([]),
    p.managePartnerProfile||p.manageAccess||p.viewReports?db.select().from(partnerAgreements).orderBy(desc(partnerAgreements.createdAt)):Promise.resolve([]),
    p.managePartnerProfile||p.viewReports?db.select().from(commissions).where(p.viewAllClients?undefined:eq(commissions.memberId,memberId)).orderBy(desc(commissions.createdAt)):Promise.resolve([]),
    db.select().from(aiBriefs).where(inArray(aiBriefs.leadId,db.select({id:leads.id}).from(leads).where(p.viewAllClients?undefined:or(inArray(leads.clientId,clientIds),eq(leads.memberId,memberId))))),
    p.manageSettings||p.viewReports?db.select().from(automationLog).orderBy(desc(automationLog.createdAt)).limit(60):Promise.resolve([]),
  ]);
  return {quotations:quotes,quotationItems:items,tasks:taskList,worksheets:sheets,worksheetDeliveries:deliveries,reraProjects:projects,partnerProfiles:partners,partnerAgreements:agreementRows,commissions:commissionRows,aiBriefs:briefRows,automationLog:logRows,receipts:receiptRows,team:team,reraFeedConfigured:!!process.env.RERA_FEED_URL,worksheetTemplate:!!process.env.WHATSAPP_WORKSHEET_TEMPLATE};
}
export async function refreshRera(location:string) {
  const {fetchConfiguredFeed}=await import("./rera");
  return upsertProjects(await fetchConfiguredFeed(location));
}
