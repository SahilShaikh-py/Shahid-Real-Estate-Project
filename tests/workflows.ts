// Load the local connection configuration before importing the database client.
import "dotenv/config";
import { db, pool } from "@/db";
import { activities, clients, leads, members, properties } from "@/db/schema";
import { authenticate, issueSession, resolveViewer } from "@/lib/access";
import { capture, followupLead, receiveReply } from "@/lib/automation";
import { DAY, matches } from "@/lib/model";
import { eq } from "drizzle-orm";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";

async function run() {
  // Refuse a private or connected deployment. All recipients used below are samples.
  if (
    process.env.CRM_AUTH_ACCOUNTS ||
    process.env.WHATSAPP_TOKEN ||
    process.env.LEAD_WEBHOOK_SECRET ||
    process.env.META_ACCESS_TOKEN ||
    process.env.GOOGLE_LEAD_KEY
  )
    throw new Error(
      "Run this test only against a local, unconnected sample workspace.",
    );
  const memberEmail = `qa-${randomUUID()}@example.com`;
  const record = {
    name: "Automation test",
    email: "automation-fixture@example.com",
    phone: "+15550109997",
    source: "Website",
    externalId: `test-fixture:${randomUUID()}`,
    demo: true,
    consent: true,
  };
  const lead = await capture(record);
  assert(lead);
  try {
    assert.equal(await capture(record), null);
    console.log(
      "PASS: duplicate provider delivery does not create another lead",
    );
    const key = `test-inbound:${randomUUID()}`;
    await receiveReply(
      lead,
      "3 BHK in Whitefield, budget ₹2 crore and minimum 2,000 sqft.",
      key,
    );
    const [updated] = await db
      .select()
      .from(leads)
      .where(eq(leads.id, lead.id));
    assert.equal(updated.budget, 20000000);
    assert.equal(updated.beds, 3);
    assert.equal(updated.area, 2000);
    assert.equal(updated.location, "Whitefield");
    assert.equal(updated.stage, "Interested");
    const matched = matches(updated, await db.select().from(properties));
    assert(matched.some((p) => p.name === "Palm Grove Villas"));
    const log = await db
      .select()
      .from(activities)
      .where(eq(activities.leadId, lead.id));
    assert(
      log.some(
        (a) =>
          a.kind === "outbound" &&
          a.status === "Draft" &&
          a.body.includes("Palm Grove Villas"),
      ),
    );
    assert.equal(
      await receiveReply(updated, "duplicate", key),
      "Already processed",
    );
    console.log(
      "PASS: WhatsApp qualification, exact matching, shortlist, and message idempotency",
    );
    const stamp = new Date(Date.now() - 3 * DAY).toISOString();
    const [quiet] = await db
      .update(leads)
      .set({ lastInboundAt: stamp, lastContactAt: stamp, lastFollowupAt: null })
      .where(eq(leads.id, lead.id))
      .returning();
    assert.equal(await followupLead(quiet, true), "Draft");
    const [sent] = await db.select().from(leads).where(eq(leads.id, lead.id));
    assert.equal(await followupLead(sent, true), "Not due");
    await receiveReply(sent, "STOP", `optout:${randomUUID()}`);
    const [stopped] = await db
      .select()
      .from(leads)
      .where(eq(leads.id, lead.id));
    assert.equal(stopped.consent, false);
    console.log(
      "PASS: two-day follow-up eligibility, duplicate prevention, and opt-out",
    );
    const pw = randomBytes(24).toString("hex"),
      salt = randomBytes(16).toString("hex");
    process.env.CRM_AUTH_ACCOUNTS = JSON.stringify([
      {
        name: "QA private member",
        email: memberEmail,
        role: "Staff",
        passwordHash: `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`,
      },
    ]);
    process.env.CRM_SESSION_SECRET = randomBytes(32).toString("hex");
    assert.equal(await authenticate(memberEmail, "not-the-password"), null);
    assert.equal(await authenticate(memberEmail, pw), memberEmail);
    assert.equal(await resolveViewer({ get: () => undefined }), null);
    const token = issueSession(memberEmail);
    assert.equal(
      await resolveViewer({ get: () => ({ value: token + "tampered" }) }),
      null,
    );
    const memberId = await resolveViewer({ get: () => ({ value: token }) });
    assert(memberId);
    console.log(
      "PASS: private authentication, role-bound signed sessions, and tamper rejection",
    );
  } finally {
    await db.delete(activities).where(eq(activities.leadId, lead.id));
    await db.delete(leads).where(eq(leads.id, lead.id));
    await db.delete(clients).where(eq(clients.email, record.email));
    await db.delete(members).where(eq(members.email, memberEmail));
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
