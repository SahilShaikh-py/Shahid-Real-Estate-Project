import { runFollowups } from "@/lib/automation";
import { runWorkflows } from "@/lib/workflow";
import { timingSafeEqual } from "node:crypto";
function authorized(req: Request) {
  const supplied = req.headers.get("authorization") || "";
  return [process.env.CRM_CRON_SECRET, process.env.CRON_SECRET].some((secret) => {
    const expected = secret ? `Bearer ${secret}` : "";
    return (
      !!expected &&
      Buffer.byteLength(expected) === Buffer.byteLength(supplied) &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
    );
  });
}
async function run(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ followups: await runFollowups(), workflows: await runWorkflows() });
}
// POST for an external scheduler, GET for Vercel Cron (which sends CRON_SECRET as a bearer token).
export const POST = run;
export const GET = run;
