import { graphVersion } from "./automation";
import type { Member } from "./model";
import { worksheetTemplateParams, type WorksheetSummary } from "./worksheet";
export const worksheetCredentials=()=>!!(process.env.WHATSAPP_TOKEN&&process.env.WHATSAPP_PHONE_ID&&process.env.WHATSAPP_WORKSHEET_TEMPLATE);
export async function sendWorksheetToMember(member:Member,summary:WorksheetSummary):Promise<"Draft"|"Sent"|"Failed"> {
  if(!member.worksheetOptIn||!member.personalWhatsapp)return "Draft";
  if(!worksheetCredentials())return "Draft";
  const phone=member.personalWhatsapp.replace(/\D/g,"");
  if(!/^\d{8,16}$/.test(phone))return "Failed";
  try {
    const res=await fetch(`https://graph.facebook.com/${graphVersion()}/${process.env.WHATSAPP_PHONE_ID}/messages`,{
      method:"POST",headers:{Authorization:`Bearer ${process.env.WHATSAPP_TOKEN}`,"Content-Type":"application/json"},
      body:JSON.stringify({messaging_product:"whatsapp",to:phone,type:"template",template:{name:process.env.WHATSAPP_WORKSHEET_TEMPLATE,language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE||"en_US"},components:[{type:"body",parameters:worksheetTemplateParams(summary).map(text=>({type:"text",text}))}]}}),
      signal:AbortSignal.timeout(15000),
    });
    return res.ok?"Sent":"Failed";
  }catch{return "Failed";}
}
