import type { Member } from "./model";
export type WorksheetInput = {
  date:string;
  tasks:{title:string;priority:string;status:string;assigneeId:number|null;category:string;dueAt:string|null}[];
  visits:{scheduledAt:string;status:string;leadId:number}[];
  leads:{id:number;name:string;memberId:number;unread:boolean}[];
  applications:{status:string;clientId:number}[];
  quotations:{status:string;clientId:number}[];
};
export type WorksheetSummary = { memberId:number; name:string; text:string; tasks:string[]; stats:{tasks:number;visits:number;newLeads:number;applications:number;quotes:number} };
const short=(value:string)=>value.length>55?`${value.slice(0,52).trim()}…`:value;
export function buildWorksheet(member:Member,input:WorksheetInput):WorksheetSummary {
  const mine=(id:number|null)=>id===member.id;
  const tasks=input.tasks.filter(t=>t.status!=="Completed"&&t.status!=="Cancelled"&&mine(t.assigneeId)).sort((a,b)=>(a.dueAt||"9999").localeCompare(b.dueAt||"9999")||Number(b.priority==="High")-Number(a.priority==="High"));
  const visits=input.visits.filter(v=>v.status==="Scheduled"&&v.scheduledAt.slice(0,10)===input.date);
  const newLeads=input.leads.filter(l=>l.memberId===member.id&&l.unread);
  const applications=input.applications.filter(a=>a.status!=="Draft"&&a.status!=="Disbursed");
  const quotations=input.quotations.filter(q=>q.status==="Draft"||q.status==="Shared");
  const lines=tasks.slice(0,5).map((t,i)=>`${i+1}. ${short(t.title)}${t.priority==="High"?" (priority)":""}`);
  const parts=[`Good morning ${member.name.split(" ")[0]}, here is your EstateFlow work sheet for ${input.date}.`,`Pending tasks: ${tasks.length}. Site visits: ${visits.length}. Unread leads: ${newLeads.length}.`];
  if(lines.length)parts.push(`Top priorities:\n${lines.join("\n")}`);
  if(applications.length)parts.push(`Loan files in progress: ${applications.length}.`);
  if(quotations.length)parts.push(`Quotations awaiting action: ${quotations.length}.`);
  parts.push("Open your workspace for full details and updates.");
  return {memberId:member.id,name:member.name,text:parts.join("\n\n"),tasks:lines,stats:{tasks:tasks.length,visits:visits.length,newLeads:newLeads.length,applications:applications.length,quotes:quotations.length}};
}
export const worksheetTemplateParams=(summary:WorksheetSummary)=>[summary.name.split(" ")[0],String(summary.stats.tasks),String(summary.stats.visits)];
