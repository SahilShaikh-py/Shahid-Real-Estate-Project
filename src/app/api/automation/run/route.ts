import { runFollowups } from "@/lib/automation";
import { timingSafeEqual } from "node:crypto";
export async function POST(req: Request) {
  const expected = process.env.CRM_CRON_SECRET
    ? `Bearer ${process.env.CRM_CRON_SECRET}`
    : "";
  const supplied = req.headers.get("authorization") || "";
  if (
    !expected ||
    Buffer.byteLength(expected) !== Buffer.byteLength(supplied) ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
  )
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(await runFollowups());
}
