import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { NextRequest } from "next/server";
import { db, pool } from "@/db";
import { clients, members, vaultDocuments } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";
import { authenticate, issueSession } from "@/lib/access";
import { normalizeLoan, saveLoanProfile } from "@/lib/finance-service";
import { ensureWorkspace } from "@/lib/workspace";
import { samplePdf } from "@/lib/vault";
import { POST as upload } from "@/app/api/vault/route";
import { GET as download } from "@/app/api/vault/[id]/route";
import { POST as finance } from "@/app/api/finance/route";

async function run() {
  if (
    process.env.CRM_AUTH_ACCOUNTS ||
    process.env.CRM_PRIVATE_WORKSPACE === "true" ||
    process.env.WHATSAPP_TOKEN
  )
    throw new Error("Run only in an unconnected local sample database.");
  await ensureWorkspace();
  const backup = {
    accounts: process.env.CRM_AUTH_ACCOUNTS,
    session: process.env.CRM_SESSION_SECRET,
    key: process.env.CRM_VAULT_KEY,
  };
  const suffix = randomBytes(6).toString("hex"),
    password = randomBytes(24).toString("hex"),
    salt = randomBytes(16).toString("hex");
  const accounts = [
    {
      name: "Vault test owner",
      email: `vault-owner-${suffix}@example.com`,
      role: "Staff",
    },
    {
      name: "Vault test outsider",
      email: `vault-other-${suffix}@example.com`,
      role: "Staff",
    },
    {
      name: "Vault test reviewer",
      email: `vault-admin-${suffix}@example.com`,
      role: "Admin",
    },
  ].map((a) => ({
    ...a,
    passwordHash: `${salt}:${scryptSync(password, salt, 64).toString("hex")}`,
  }));
  process.env.CRM_AUTH_ACCOUNTS = JSON.stringify(accounts);
  process.env.CRM_SESSION_SECRET = randomBytes(32).toString("hex");
  process.env.CRM_VAULT_KEY = randomBytes(32).toString("hex");
  let clientId: number | undefined;
  const cookies: string[] = [];
  const request = (path: string, cookie: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("host", "crm.test");
    headers.set("origin", "https://crm.test");
    if (cookie) headers.set("cookie", cookie);
    return new NextRequest(`https://crm.test${path}`, {
      ...init,
      signal: init.signal ?? undefined,
      headers,
    });
  };
  try {
    for (const account of accounts) {
      assert.equal(await authenticate(account.email, password), account.email);
      cookies.push(`estateflow-session=${issueSession(account.email)}`);
    }
    const [owner] = await db
      .select()
      .from(members)
      .where(eq(members.email, accounts[0].email));
    const [client] = await db
      .insert(clients)
      .values({
        name: "Private vault test client",
        email: `vault-client-${suffix}@example.com`,
        ownerId: owner.id,
        homeLoan: true,
      })
      .returning();
    clientId = client.id;
    await saveLoanProfile(
      client.id,
      normalizeLoan({
        employment: "Salaried",
        purpose: "Home purchase",
        propertyType: "Apartment",
        monthlyIncome: 150000,
        existingEmi: 0,
        age: 31,
        creditScore: 780,
        requestedAmount: 6000000,
        propertyValue: 8000000,
        tenureYears: 20,
        employmentMonths: 36,
        city: "Bengaluru",
        consent: true,
      }),
      owner,
    );
    const bytes = samplePdf("Identity proof");
    const form = new FormData();
    form.set("clientId", String(client.id));
    form.set("category", "Identity proof");
    form.set(
      "file",
      new File([new Uint8Array(bytes)], "private-fixture.pdf", {
        type: "application/pdf",
      }),
    );
    const uploaded = await upload(
      request("/api/vault", cookies[0], { method: "POST", body: form }),
    );
    const result = await uploaded.json();
    assert.equal(uploaded.status, 200, JSON.stringify(result));
    const [stored] = await db
      .select()
      .from(vaultDocuments)
      .where(eq(vaultDocuments.id, result.id));
    assert(stored.encrypted);
    assert.equal(stored.demo, false);
    assert(stored.payload.startsWith("v1."));
    assert(!stored.payload.includes("SAMPLE"));
    assert(
      result.data.finance.documents.every(
        (d: Record<string, unknown>) => !("payload" in d) && !("checksum" in d),
      ),
    );
    const context = { params: Promise.resolve({ id: String(result.id) }) };
    const own = await download(
      request(`/api/vault/${result.id}`, cookies[0]),
      context,
    );
    assert.equal(own.status, 200);
    assert(Buffer.from(await own.arrayBuffer()).equals(bytes));
    assert(own.headers.get("cache-control")?.includes("no-store"));
    assert(own.headers.get("content-disposition")?.startsWith("attachment"));
    console.log(
      "PASS: private signed-session upload, actual encrypted PostgreSQL payload and verified download bytes",
    );
    const outsider = await download(
      request(`/api/vault/${result.id}`, cookies[1]),
      context,
    );
    assert.equal(outsider.status, 403);
    const unauth = await download(
      request(`/api/vault/${result.id}`, ""),
      context,
    );
    assert.equal(unauth.status, 401);
    console.log(
      "PASS: another signed-in user and unauthenticated caller cannot download the file",
    );
    const invalid = new FormData();
    invalid.set("clientId", String(client.id));
    invalid.set("category", "PAN card");
    invalid.set(
      "file",
      new File(["<svg>not a PDF</svg>"], "forged.pdf", {
        type: "application/pdf",
      }),
    );
    const rejected = await upload(
      request("/api/vault", cookies[0], { method: "POST", body: invalid }),
    );
    assert.equal(rejected.status, 400);
    console.log("PASS: file content signature rejects a forged PDF");
    const review = await finance(
      request("/api/finance", cookies[2], {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "document.review",
          payload: {
            id: result.id,
            status: "Verified",
            note: "Synthetic test fixture checked.",
          },
        }),
      }),
    );
    assert.equal(review.status, 200);
    const removed = await finance(
      request("/api/finance", cookies[2], {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "document.delete",
          payload: { id: result.id },
        }),
      }),
    );
    assert.equal(removed.status, 200);
    assert.equal(
      (
        await db
          .select({ id: vaultDocuments.id })
          .from(vaultDocuments)
          .where(eq(vaultDocuments.id, result.id))
      ).length,
      0,
    );
    console.log(
      "PASS: authorized review and permanent encrypted-file deletion",
    );
  } finally {
    if (clientId) await db.delete(clients).where(eq(clients.id, clientId));
    await db.delete(members).where(
      inArray(
        members.email,
        accounts.map((a) => a.email),
      ),
    );
    if (backup.accounts === undefined) delete process.env.CRM_AUTH_ACCOUNTS;
    else process.env.CRM_AUTH_ACCOUNTS = backup.accounts;
    if (backup.session === undefined) delete process.env.CRM_SESSION_SECRET;
    else process.env.CRM_SESSION_SECRET = backup.session;
    if (backup.key === undefined) delete process.env.CRM_VAULT_KEY;
    else process.env.CRM_VAULT_KEY = backup.key;
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
