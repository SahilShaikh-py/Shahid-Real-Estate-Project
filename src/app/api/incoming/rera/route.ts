import { createHmac,timingSafeEqual } from "node:crypto";
import { normalizeFeedRow, upsertProjects } from "@/lib/rera";
import { ensureWorkspace } from "@/lib/workspace";
export async function POST(req:Request) {
  const expected=process.env.RERA_WEBHOOK_SECRET?`Bearer ${process.env.RERA_WEBHOOK_SECRET}`:"";
  const supplied=req.headers.get("authorization")||"";
  if(!expected||Buffer.byteLength(expected)!==Buffer.byteLength(supplied)||!timingSafeEqual(Buffer.from(expected),Buffer.from(supplied)))return Response.json({error:"Unauthorized registry feed delivery"},{status:401});
  const length=Number(req.headers.get("content-length")||0);if(length>1000000)return Response.json({error:"Feed payload too large"},{status:413});
  const raw=await req.text();if(raw.length>1000000)return Response.json({error:"Feed payload too large"},{status:413});
  const signature=req.headers.get("x-rera-signature-256");
  if(process.env.RERA_FEED_SIGNING_SECRET){const digest=`sha256=${createHmac("sha256",process.env.RERA_FEED_SIGNING_SECRET).update(raw).digest("hex")}`;if(!signature||Buffer.byteLength(signature)!==Buffer.byteLength(digest)||!timingSafeEqual(Buffer.from(signature),Buffer.from(digest)))return Response.json({error:"Invalid feed signature"},{status:401});}
  let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return Response.json({error:"Invalid JSON"},{status:400});}
  try {
    await ensureWorkspace();
    const rows=Array.isArray(parsed)?parsed:(parsed&&typeof parsed==="object"&&Array.isArray((parsed as {projects?:unknown}).projects)?(parsed as {projects:unknown[]}).projects:[]);
    if(!rows.length)return Response.json({error:"No project rows supplied"},{status:400});
    const records=rows.slice(0,200).map(r=>normalizeFeedRow(r&&typeof r==="object"?r as Record<string,unknown>:{})).filter((r):r is NonNullable<typeof r>=>!!r);
    if(!records.length)return Response.json({error:"No valid project rows supplied"},{status:400});
    const result=await upsertProjects(records);
    return Response.json({ok:true,...result});
  }catch(error){console.error("RERA feed processing failed",error instanceof Error?error.name:"Error");return Response.json({error:"Could not process the registry feed. Retry later."},{status:503});}
}
