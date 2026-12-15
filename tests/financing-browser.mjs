import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.PW_PATH
    ? process.env.PW_PATH.replace("/package.json", "")
    : "playwright",
);
const origin = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const workspace = async () => {
  const r = await page.request.get(`${origin}/api/workspace`);
  assert(r.ok());
  return r.json();
};
const go = async (name) => {
  await page
    .locator(".sidebar")
    .getByRole("button", { name: new RegExp(`^${name}`) })
    .click();
  await page.waitForTimeout(120);
};
const action = async (a, payload) =>
  page.request.post(
    `${origin}/${/^(loan\.|lender\.|document\.)/.test(a) ? "api/finance" : "api/workspace"}`,
    { data: { action: a, payload } },
  );
const switchRole = async (name) => {
  await page.locator(".role-switch").click();
  await page
    .locator(".role-pop")
    .getByRole("button", { name: new RegExp(name) })
    .click();
  await page.waitForTimeout(350);
};
try {
  await page.goto(origin, { waitUntil: "networkidle" });
  let d = await workspace();
  assert.equal(d.currentMember.role, "Admin");
  assert.equal(
    d.privateAccess,
    false,
    "Use only the sample workspace for this test.",
  );
  await go("Clients");
  await page.getByRole("button", { name: "Add client", exact: true }).click();
  await page.locator("input[name=name]").fill("Finance Browser QA");
  await page.locator("input[name=phone]").fill("+15550106661");
  await page
    .locator("input[name=email]")
    .fill("finance-browser-qa@example.com");
  await page
    .getByRole("checkbox", { name: "Home loan required", exact: true })
    .check();
  for (const [name, value] of Object.entries({
    loan_requestedAmount: "60",
    loan_propertyValue: "80",
    loan_monthlyIncome: "160000",
    loan_existingEmi: "10000",
    loan_creditScore: "790",
    loan_age: "32",
    loan_employmentMonths: "36",
    loan_tenureYears: "20",
  }))
    await page.locator(`input[name=${name}]`).fill(value);
  await page.locator("input[name=loan_consent]").check();
  await page
    .getByRole("button", { name: "Add to master clients", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Client financing desk", exact: true })
    .waitFor();
  await page.locator(".lender-matches").waitFor();
  d = await workspace();
  const client = d.clients.find(
    (c) => c.email === "finance-browser-qa@example.com",
  );
  assert(client?.homeLoan);
  const profile = d.finance.profiles.find((p) => p.clientId === client.id);
  assert.equal(profile.requestedAmount, 6000000);
  assert.equal(profile.creditScore, 790);
  assert(profile.consent);
  assert((await page.locator(".loan-lender-card.good-fit").count()) >= 3);
  console.log(
    "PASS: new client with loan opt-in, saved financial profile and automatic lender suggestions",
  );
  const compare = page.locator(".compare-checkbox input");
  await compare.nth(0).check();
  await compare.nth(1).check();
  await page
    .getByRole("button", { name: "Compare lenders", exact: true })
    .click();
  await page.locator(".comparison-table").waitFor();
  assert.equal(await page.locator(".comparison-table thead th").count(), 3);
  console.log("PASS: side-by-side lender comparison");
  await page
    .locator(".loan-lender-card.good-fit")
    .first()
    .getByRole("button", { name: "Create draft", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Loan application", exact: true })
    .waitFor();
  await page
    .locator("select[name=status]")
    .selectOption("Ready for submission");
  await page
    .getByRole("button", { name: "Save application", exact: true })
    .click();
  await page.locator(".form-error").waitFor();
  assert((await page.locator(".form-error").innerText()).includes("verified"));
  console.log(
    "PASS: application draft and server-side blocking before required documents are verified",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await go("Lenders & norms");
  await page.getByRole("button", { name: "Add lender", exact: true }).click();
  await page.locator("input[name=name]").fill("Harbor QA Finance");
  await page.locator("input[name=rate]").fill("8.10");
  await page.locator("input[name=maxLtv]").fill("70");
  await page
    .getByRole("button", { name: "Save lender norms", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  d = await workspace();
  const lender = d.finance.lenders.find((l) => l.name === "Harbor QA Finance");
  assert(lender);
  assert.equal(lender.rateBps, 810);
  assert.equal(lender.maxLtv, 70);
  assert.equal(lender.purposes, "Home purchase");
  const card = page
    .locator(".lender-policy-card")
    .filter({
      has: page.getByRole("heading", {
        name: "Harbor QA Finance",
        exact: true,
      }),
    });
  await card.getByRole("switch").click();
  await card.waitFor({ state: "hidden" });
  d = await workspace();
  assert.equal(d.finance.lenders.find((l) => l.id === lender.id).active, false);
  console.log("PASS: editable bank/financer norms and pausing a policy");
  await go("Document vault");
  await page.getByRole("button", { name: "Add document", exact: true }).click();
  const seeded = d.clients.find(
    (c) =>
      c.demo &&
      c.homeLoan &&
      d.finance.profiles.find(
        (p) => p.clientId === c.id && p.employment === "Salaried",
      ),
  );
  const dialog = page.getByRole("dialog");
  await dialog.locator("select").nth(0).selectOption(String(seeded.id));
  await dialog.locator("select").nth(1).selectOption("Employment proof");
  await dialog
    .locator("textarea[name=note]")
    .fill("Browser financing QA sample");
  await page
    .getByRole("button", { name: "Add sample PDF", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  d = await workspace();
  const doc = d.finance.documents.find(
    (x) => x.note === "Browser financing QA sample",
  );
  assert(doc?.demo);
  assert(!("payload" in doc));
  const downloadEvent = page.waitForEvent("download");
  await page
    .locator(".vault-table tbody tr")
    .first()
    .getByRole("button", { name: /^Download / })
    .click();
  const downloaded = await downloadEvent;
  const bytes = await fs.readFile(await downloaded.path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  console.log(
    "PASS: generated sample PDF upload, controlled download and hidden file payloads",
  );
  await page
    .locator(".vault-table tbody tr")
    .first()
    .getByRole("button", { name: "Review", exact: true })
    .click();
  await page.getByRole("dialog").locator("select").selectOption("Verified");
  await page.getByRole("button", { name: "Save review", exact: true }).click();
  await page
    .getByRole("heading", { name: "Client financing desk", exact: true })
    .waitFor();
  d = await workspace();
  assert.equal(
    d.finance.documents.find((x) => x.id === doc.id).status,
    "Verified",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  let r = await action("document.delete", { id: doc.id });
  assert.equal(r.status(), 200);
  console.log("PASS: verification workflow and permanent document removal");
  await switchRole("Priya Sharma");
  d = await workspace();
  assert.equal(d.currentMember.role, "Staff");
  assert(
    d.finance.profiles.every(
      (p) =>
        d.clients.find((c) => c.id === p.clientId)?.ownerId ===
        d.currentMember.id,
    ),
  );
  assert(
    d.finance.documents.every(
      (doc) =>
        d.clients.find((c) => c.id === doc.clientId)?.ownerId ===
        d.currentMember.id,
    ),
  );
  r = await action("lender.toggle", { id: lender.id, active: true });
  assert.equal(r.status(), 403);
  r = await action("document.review", { id: 1, status: "Verified" });
  assert.equal(r.status(), 403);
  const own = d.clients.find(
    (c) =>
      c.homeLoan &&
      d.finance.profiles.some((p) => p.clientId === c.id && p.consent),
  );
  assert(own);
  r = await page.request.post(`${origin}/api/vault`, {
    multipart: {
      clientId: String(own.id),
      category: "Identity proof",
      file: {
        name: "fixture.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\nnon-personal fixture"),
      },
    },
  });
  assert.equal(r.status(), 403);
  console.log(
    "PASS: staff client ownership, blocked norm/review edits and blocked real uploads in the open demo",
  );
  await switchRole("Daniel Carter");
  d = await workspace();
  assert.equal(d.currentMember.role, "Channel Partner");
  assert.equal(d.finance.profiles.length, 0);
  assert.equal(d.finance.documents.length, 0);
  assert.equal(
    await page
      .locator(".sidebar")
      .getByRole("button", { name: /^Home loans/ })
      .count(),
    0,
  );
  r = await action("loan.save", { clientId: client.id });
  assert.equal(r.status(), 403);
  r = await page.request.get(`${origin}/api/vault/1`);
  assert.equal(r.status(), 403);
  console.log(
    "PASS: partner finance/vault restrictions, including direct API requests",
  );
  await switchRole("Alex Morgan");
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log("PASS: no browser runtime errors");
} finally {
  await browser.close();
}
