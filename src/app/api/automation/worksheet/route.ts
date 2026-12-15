import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
export async function POST(req:NextRequest) {
  const expected=process.env.CRM_CRON_SECRET?`Bearer ${process.env.CRM_CRON_SECRET}`:"";
  const supplied=req.headers.get("authorization")||"";
  if(!expected||Buffer.byteLength(expected)!==Buffer.byteLength(supplied)||!timingSafeEqual(Buffer.from(expected),Buffer.from(supplied)))return Response.json({error:"Unauthorized"},{status:401});
  const res=await fetch(new URL("/api/operations",req.nextUrl.origin),{method:"POST",headers:{"Content-Type":"application/json","x-estateflow-service":process.env.CRM_CRON_SECRET||""},body:JSON.stringify({action:"worksheet.dispatch",payload:{}})});
  return new Response(await res.text(),{status:res.status,headers:{"Content-Type":"application/json"}});
}
