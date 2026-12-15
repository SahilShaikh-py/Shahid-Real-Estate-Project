import "dotenv/config";
import { db, pool } from "@/db";
import {
  activities,
  audit,
  clients,
  financeEvents,
  lenders,
  leads,
  loanApplications,
  members,
  visits,
} from "@/db/schema";
import { eq, inArray, or } from "drizzle-orm";
async function cleanup() {
  if (
    process.env.CRM_AUTH_ACCOUNTS ||
    process.env.CRM_PRIVATE_WORKSPACE === "true"
  )
    throw new Error("Cleanup is only for the local sample workspace.");
  await db.transaction(async (tx) => {
    const fixtures = await tx
      .select({ id: clients.id })
      .from(clients)
      .where(eq(clients.email, "finance-browser-qa@example.com"));
    for (const c of fixtures) {
      const linked = await tx
        .select({ id: leads.id })
        .from(leads)
        .where(eq(leads.clientId, c.id));
      const ids = linked.map((l) => l.id);
      if (ids.length) {
        await tx.delete(activities).where(inArray(activities.leadId, ids));
        await tx.delete(visits).where(inArray(visits.leadId, ids));
        await tx.delete(leads).where(inArray(leads.id, ids));
      }
      await tx.delete(clients).where(eq(clients.id, c.id));
    }
    const policies = await tx
      .select({ id: lenders.id })
      .from(lenders)
      .where(eq(lenders.name, "Harbor QA Finance"));
    for (const l of policies) {
      await tx
        .delete(loanApplications)
        .where(eq(loanApplications.lenderId, l.id));
      await tx.delete(lenders).where(eq(lenders.id, l.id));
    }
    await tx
      .delete(audit)
      .where(
        or(
          eq(
            audit.detail,
            "Harbor QA Finance: eligibility norms updated. Client matches recalculate from the current policy.",
          ),
          eq(
            audit.detail,
            "Finance Browser QA added to the client directory with automatic home-loan matching.",
          ),
        ),
      );
    console.log(
      `Removed ${fixtures.length} browser-test client(s) and ${policies.length} test lender(s).`,
    );
  });
}
cleanup()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
