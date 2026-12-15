# EstateFlow

A full-stack real estate CRM built with Next.js App Router, TypeScript, PostgreSQL, and Drizzle ORM. The interface includes a responsive dashboard, searchable lead inbox, inventory, calendar, sales board, automated reminders, and team management.

## Explore the workspace

With no provider credentials configured, the app opens a populated **sample workspace**. Sample contacts never receive external messages, even if a provider is connected later. The Admin, Staff, and Channel Partner selector demonstrates server-scoped dashboards. This selector is disabled in private/live mode.

- **Lead inbox:** capture Meta, Google Ads, website, and portal enquiries; filter by channel or stage; search names, phone numbers, and email; export the filtered result to CSV.
- **WhatsApp qualification:** verified inbound messages update budget, location, bedroom count, and floor area. Missing requirements trigger a follow-up question. A fully qualified new lead moves to Interested. This is deterministic requirement extraction, not a paid AI integration.
- **Property matching:** match available inventory against every supplied requirement. The qualification workflow shares up to three matching homes. Advisors can also share a property from the profile or inventory.
- **Site visits:** book a property and client in a future time slot, add meeting notes, see calendar/list views, complete or cancel a booking, and update the lead’s activity log. Conflicting property bookings within 30 minutes are rejected.
- **Sales pipeline:** move leads through New, Interested, Site visit, and Deal closed by dragging a card or changing its profile stage.
- **Follow-ups:** a background worker checks every minute for opted-in, open leads without a response for two days (configurable). A unique inactivity key prevents duplicate reminders. An incoming reply starts a fresh cycle. STOP, unsubscribe, and opt out disable automated outreach.
- **Calling and notes:** Call lead opens the device’s phone dialer using `tel:`. Call outcomes, notes, WhatsApp drafts, and events are saved in PostgreSQL. Browser telephony, call recording, or a paid dialer is not implied.
- **Master client data:** a deduplicated client directory with per-user ownership, bulk and inline assignment, engagement scoring, requirement matching, and linked enquiries. See the access-control section below for scoping.
- **Business autopilot:** save business identity, contact, service areas, and routing once to auto-configure WhatsApp qualification, matching, greeting, and reminder copy.
- **Role dashboards and permissions:** administrators see the entire workspace and control a server-enforced capability matrix. Staff and partners see only their assigned leads and clients.

Use **⌘/Ctrl + K** for global search. Try **Automations → Workflow tester** for a safe, end-to-end qualification and matching demonstration.

## Local setup

1. Install dependencies with `npm install`.
2. Set `DATABASE_URL` in `.env` to your PostgreSQL connection. Both the application and Drizzle schema management use this connection.
3. Apply tables with `npx drizzle-kit push`.
4. Run `npm run dev`, or `npm run build` for a production build.

The first request initializes the workspace transactionally. A fresh private database starts with real account profiles and no demo listings or leads. Enabling private mode on an existing preview database does not delete its saved data. Use a separate database for a clean live deployment.

## Master clients, ownership, and access control

EstateFlow separates the **master client directory** from individual enquiries. A client keeps one relationship record — requirements, consent, tags, notes, engagement score, and its assigned owner — while every incoming campaign, website, portal, WhatsApp, or manual enquiry is linked to that record by normalized phone or email. A new lead automatically creates the client when no match exists. Reassigning a client updates ownership for their open new enquiries.

- **Your book:** Staff and Channel Partners see only clients where they are the owner. Admins, or roles granted *View all clients*, see the complete directory. Admins and roles with *Assign & reassign clients* can use the inline owner selector, multi-select bulk assignment, or the owning controls in a client profile.
- **Restricted fields:** Financial values, CSV export, deal closing, inventory management, messaging, visit booking, team management, business-profile editing, settings, and access control are each independently permissioned. Hiding controls in the UI is supplemented by checks on every `/api/workspace` mutation and the `/api/export` route. A request crafted outside the interface still receives a 403/400.
- **Access matrix:** **Access control → Permissions** stores a policy per role. The Admin role always remains fully privileged. Staff and Channel Partners differ by default: Staff may export and close deals; partners cannot view all clients, close deals, see financial figures, or export. Administrators can adjust these defaults in the matrix, review **Team access**, and inspect the **Audit log** of assignments, role changes, and policy updates.
- **Team management:** Roles can be changed and accounts deactivated by roles with *Manage team*. The last active Admin cannot be removed or demoted, and you cannot deactivate your own account. In private mode, sign-in requires a matching `CRM_AUTH_ACCOUNTS` record, and role changes are re-checked when the signed session is resolved.
- **Assignment strategies:** In **Business profile → Lead routing**, choose **Round robin** (balance by current open workload), **Location match** (prefer advisors whose service areas match the request), or **Manual queue** (hold new enquiries for an administrator). New leads from connected channels respect this setting.

## Business profile autopilot

The Business profile is a single setup surface. Enter the business name, WhatsApp number, operating city, service areas, primary focus, working hours, and a short description. Saving:

1. Generates the inbound WhatsApp routing configuration, including a random verification token and live webhook URL.
2. Produces agency-personalized welcome and no-reply reminder copy using the entered areas and focus.
3. Turns on qualification, matching, and follow-up, and updates the workspace display name.
4. Registers the WhatsApp and Meta Ads integration records as **Auto-configured** (or **Connected** when the Meta/WhatsApp server credentials exist).
5. Starts using that welcome message for newly captured opt-in leads.

This is **configuration automation**, not a claim of bypassing Meta’s onboarding. The WhatsApp Business account, phone number ID, permanent access token, Meta app verification, and approved templates remain provider prerequisites. Until server credentials are present, messages are truthfully saved as **Drafts** rather than shown as sent. The WhatsApp number in the business profile is the public contact identity; the actual Cloud API sender remains the verified phone number ID in deployment secrets. Update approved template copy in your Meta account if you change the business identity substantially.

## Home-loan assistance and lender matching

**Home loans**, **Lenders & norms**, and **Document vault** form the financing desk. On the master-client form, enable **Home-loan assistance** and enter a financial intake. Saving automatically links the financing case to that client, evaluates active lenders, and opens the lender matches. Existing clients can start a case from their profile or Home loans → New loan case.

### Financial intake and transparent eligibility

The intake records the requested amount, property value, net monthly income, co-applicant income, existing EMIs, self-declared credit score, age, employment category and history, requested tenure, property city/type, purpose, and separate financial-assessment consent. A credit bureau is not queried.

The matching engine checks each active lender’s configured minimum credit score, combined net income, accepted employment, minimum work history, purpose (purchase/construction/balance transfer), age, age at maturity, tenure, amount range, LTV, FOIR, property type, and city. Every suggestion exposes each check and the actual value versus the configured requirement.

- **Strong match:** all configured checks pass on the supplied information.
- **Needs information:** no failed checks, but financial information or consent is missing. Missing information is never treated as a pass.
- **Outside norms:** at least one configured limit fails, with reasons displayed.

EMI uses the standard monthly reducing-balance formula. FOIR includes the estimated proposed EMI and all declared existing EMIs, divided by combined net income. Estimated capacity is the lowest of income-based affordability, lender amount limit, and property-value LTV limit. Tenure is capped by the policy’s maximum and age at maturity. Comparisons show rates, estimated EMI/capacity, fee estimate, FOIR, LTV, and assessed tenure. The EMI planner includes an annual amortization view and permission-checked CSV export control.

Administrators or roles with **Manage lender norms** can create/edit bank, housing-finance, NBFC, and financer policies, supported cities, accepted property/employment/purpose categories, required documents, contact details, fees, and expected review time. Pausing a lender removes it from new matches without deleting tracked applications. These are workspace-entered policies, not automatically verified live bank offers. All preloaded lenders and rates are fictional illustrative samples.

### Application workflow

A strong match can become a **local application draft**. The workflow tracks Draft → Documents pending → Ready for submission → Submitted → Under review → Sanctioned → Disbursed, with applicable decline/withdrawal states. This does not call a bank API or submit files externally. The advisor records milestones completed with the lender.

Before marking a case Ready or Submitted, the server checks current lender fit, assessment consent, and every lender-required document for verified, unexpired status. Submitted and later states require the actual lender’s reference; sanction/disbursal requires a sanctioned amount. A changed financing amount, tenure, or rate snapshot must be refreshed by saving as Draft before advancing. Duplicate client/lender drafts are rejected. Review notes and financing events remain attached to the client.

### Permission-controlled document vault

The vault supports genuine **PDF, JPG, and PNG** files up to **5 MB each**, with at most **100 files per client**, and supports category, expiry, review outcome, notes, downloads, and permanent deletion. Employment-specific requirements (salary slips/employment proof, or ITR) and co-applicant income documents are added automatically to the lender’s base checklist. Expired or correction-requested documents do not count as ready.

- **Open sample mode:** real file uploads are blocked. Only generated PDFs containing an explicit sample notice and no personal information can be added to demo clients. This allows safe testing of upload, download, review, and application readiness.
- **Private mode:** configure signed private accounts and a stable **CRM_VAULT_KEY** (32 random bytes encoded as 64 hex characters). Files are encrypted using **AES-256-GCM** before being stored as database payloads, with an integrity checksum. Authenticated ownership and role checks run on upload, download, review, and deletion. Document payloads and checksums are not included in the workspace JSON.
- File bytes are checked by signature, size, and extension. Downloads use private/no-store caching and attachment delivery with restrictive security headers; files are not placed under `public/` and are not rendered in an inline browser preview.
- **Key operations:** back up the encryption key separately from the database and keep it stable across deploys. Replacing or losing the key prevents existing files from being decrypted. Plan a decrypt/re-encrypt migration for rotation. Metadata such as category, filename, expiry, and notes is access-controlled but not field-encrypted; avoid putting unnecessary identifiers in metadata.
- **Review is manual:** Verified means a permitted workspace reviewer checked the file. It is not an automated KYC, OCR, malware scan, credit verification, legal/title check, or lender acceptance. Add a suitable scanning/KYC service and retention policy before operational use where required.

Finance capabilities are independent in Access control: **View home loans** (also requires View financials), **Manage loan cases**, **Manage lender norms**, **View document vault**, **Upload documents**, and **Verify documents**. Staff can manage their assigned loan cases and upload by default; only Admin can edit lender norms and verify by default. Channel Partners have no financing/vault access by default. All capabilities remain constrained to accessible clients, including direct API requests.

Run `npx --yes tsx tests/financing.ts` to test EMI/amortization, eligibility edge cases, missing-data handling, document expiry/correction rules, file signatures, and encrypted roundtrips/tampering. These calculation/encryption tests do not need real personal documents or a bank API.

Additional local tests: `npx --yes tsx tests/vault-private.ts` creates temporary signed accounts and a synthetic PDF, exercises the actual encrypted upload/download and review endpoints, checks access denial and forged-file rejection, then removes its fixtures. Run only in an unconnected local sample database. `tests/financing-browser.mjs` (Playwright) covers the complete client creation → matches → comparison → draft → document review flow, norm editing, and restricted staff/partner roles. Run `npx --yes tsx tests/finance-cleanup.ts` afterward to remove only the browser test’s dedicated client and lender records. The browser test refuses a private workspace.

## Multi-vertical lending, operations, partners, worksheets and RERA

### Lending verticals

EstateFlow supports **Real estate**, **MSME** and **Agro produce** financing in one client record and one matching engine. Choose the vertical on the loan intake or master-client form. MSME and Agro intakes add entity type, business name, annual turnover, business vintage, commodity (Agro), collateral type, and vertical-specific loan purposes. Each lender policy declares its verticals; a client only sees lenders from their own vertical. Business cases replace property/age/work-history checks with turnover, vintage, commodity, collateral and operating-city checks. Universal checks remain consent, credit score, cash flow, loan purpose, tenure, amount, LTV and FOIR. The lending desk can filter by vertical. Sample MSME and Agro policies/cases are illustrative.

### Quotations & billing

**Quotations** creates a property/facility-linked cost sheet from the selected property, state, lender fee policy and loan amount. Lines include property consideration, stamp duty, metro surcharge, registration, advisory/brokerage, legal/title, valuation, lender processing, documentation, and 18% GST on applicable service estimates. Totals show charges before GST, GST, grand total, and cash requirement after loan proceeds. Quotation stages are Draft → Shared → Accepted → Invoiced, with expiry/cancellation paths; invoicing assigns a local invoice number. Statutory rates are indicative defaults (Maharashtra 6%+1%+1%; Karnataka 5%+1%) and must be verified before a real quote or invoice. No payment gateway or statutory e-payment is implied.

### Partner profile

Channel Partners have their own editable partner profile with firm name, type, GSTIN, region, territories, commission basis points, and about text, plus performance metrics for assigned clients, leads, applications, estimates and indicative payout. Admins can review partner profiles. Partners do not get admin capabilities by default; **Manage partner profile** is an independent permission.

### Pending tasks and daily worksheets

**Pending tasks** provides assignee, priority, category, client, due date, status, notes, and snooze/completion actions. **Daily worksheet** generates a personalized brief per active member from pending tasks, scheduled visits, unread leads, loan files, and draft quotations.

Real WhatsApp delivery to a member’s personal number requires: explicit worksheet opt-in, a verified personal number, Cloud API credentials, and an approved **UTILITY** template (`WHATSAPP_WORKSHEET_TEMPLATE`) with three body parameters (first name, task count, visit count). Without these, the worksheet is saved as a clearly labeled Draft. Configure a scheduler to POST `/api/automation/worksheet` with `CRM_CRON_SECRET`; the endpoint uses an internal service authorization header. Worksheet previews, delivery statuses and logs remain available in the workspace. The built-in scheduler is not a replacement for an external cron in serverless deployments.

### RERA Maharashtra lead generation

**RERA leads** displays recently registered Maharashtra projects with district/taluka filters, registration number, promoter, source attribution, and lead status. Selecting a district and generating leads converts unclaimed records into inbox leads and master clients. Duplicate registration numbers update existing projects and cannot create duplicate leads.

There is no documented official MahaRERA JSON API, and captcha-protected project detail pages are not scraped. Configure `RERA_FEED_URL` pointing to a legitimate normalized public registry feed (for example a licensed dataset API) and optional `RERA_FEED_TOKEN`, or push signed normalized rows to `/api/incoming/rera` using `RERA_WEBHOOK_SECRET` and optionally `RERA_FEED_SIGNING_SECRET`. The adapter accepts an array or `{projects:[...]}` with `registration_number`, `project_name`, `promoter_name`, `district`, `taluka`, `registration_date`, `detail_url`, and `status_flags`. The app ships eight fictional `SAMPLE-MH-*` records labeled **Sample feed** to demonstrate the workflow; they are not official registry data. Verify any real registration on the MahaRERA portal before business use. Generated leads contain project/promoter facts, not personal contact details.

Run `npx --yes tsx tests/operations.ts` for quotation, worksheet, feed normalization and MSME eligibility tests.

## Private accounts and live deployment

**Do not enter real personal data in the open sample workspace.** Set `CRM_PRIVATE_WORKSPACE=true` before importing actual contacts. Any configured live provider also automatically requires private access. If authentication is not configured, the app fails closed instead of exposing lead data.

1. Set a random `CRM_SESSION_SECRET` of at least 32 characters (for example, generate it with `openssl rand -hex 32`).
2. Use `scripts/account.mjs` to generate each account record. Supply `CRM_SETUP_NAME`, `CRM_SETUP_EMAIL`, `CRM_SETUP_ROLE`, and `CRM_SETUP_PASSWORD` in your local process environment. Roles are `Admin`, `Staff`, and `Channel Partner`; use a strong password with at least 12 characters. The script emits a salted scrypt hash, never the plain-text password.
3. Store the records as a JSON array in the secret environment variable `CRM_AUTH_ACCOUNTS`. These values must not use a `NEXT_PUBLIC_` prefix. Include an Admin account.
4. Deploy over HTTPS and restart. Users now sign in to their own account. The server verifies signed, expiring HTTP-only session cookies and enforces the account’s assigned role. A client-provided demo role cookie cannot grant access. Remove an account from the environment and restart to revoke its access.
5. Admins may add directory profiles in Team members. To grant sign-in access, provision a matching private account record. Adding a profile does not send an invitation email.

For multiple instances, deploy behind a trusted reverse proxy and apply shared rate limiting at the edge in addition to the built-in sign-in throttling. Back up PostgreSQL and manage retention according to your business requirements.

## Provider configuration

All credentials are server-only. See `.env.example`. The Integrations screen displays the actual deployment endpoint, required variables, and provider-specific setup help. The local “Create sample lead” action tests the CRM flow, not an external provider.

| Source | Incoming endpoint | Setup |
| --- | --- | --- |
| Meta lead ads | `/api/incoming/meta` | Configure `META_ACCESS_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`. Subscribe the Page’s `leadgen` field and grant the approved lead-retrieval permissions. HMAC-signature validation precedes fetching the lead’s `field_data` from Graph API. |
| Google lead form assets | `/api/incoming/google` | Configure `GOOGLE_LEAD_KEY` and use it as the webhook key on the lead form. Maps `user_column_data` by `column_id` and deduplicates `lead_id`. |
| Website forms | `/api/incoming/website` | POST from your form backend using `Authorization: Bearer <LEAD_WEBHOOK_SECRET>`. Do not expose the secret in client-side form code. |
| Property portals | `/api/incoming/portal` | Use a portal delivery adapter to send the normalized lead payload with the same Bearer authentication. Portal-specific vendor formats must be mapped by the adapter. |
| WhatsApp Business | `/api/incoming/whatsapp` | Configure `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `META_APP_SECRET`, and `META_VERIFY_TOKEN`. Subscribe the business account’s messages field. |

Website/portal fields: `id` (recommended stable event ID), `name`, at least one of `phone` or `email`, and optionally `location`, `budget` (INR), and boolean `whatsapp_opt_in`. Provide explicit opt-in only when collected from the contact. Use international phone numbers. Capture endpoints receive enquiries generated by your ad campaigns/forms; they do not buy ads or scrape contacts.

Meta and WhatsApp support the provider’s GET verification challenge and validate `X-Hub-Signature-256` on POST. Set `META_GRAPH_VERSION` to a supported version for your app. The default is `v23.0`. Maintain valid provider permissions and rotate tokens through your deployment secret store.

### WhatsApp delivery policy

- Free-form replies are sent within the customer-initiated 24-hour session.
- Outside that window, opted-in contacts require a provider-approved template. Configure `WHATSAPP_WELCOME_TEMPLATE`, `WHATSAPP_FOLLOWUP_TEMPLATE`, and `WHATSAPP_TEMPLATE_LANGUAGE`. Both templates expect one body parameter: the first name. The approved template text, not arbitrary free-form content, is what the provider sends.
- With no provider credentials, no appropriate template, no applicable consent/session, or a sample contact, the message is **saved as a Draft**, not presented as sent.
- An API rejection is recorded as Failed. Sent means the provider accepted the request, not that the recipient has read it.

### Scheduling

`src/instrumentation.ts` runs the follow-up worker in a persistent Node.js process. In serverless or sleeping environments, configure an external scheduler to POST `/api/automation/run` with `Authorization: Bearer <CRM_CRON_SECRET>`. Use a recurring interval of one to five minutes. The worker skips closed leads and sample records; sample reminders can be previewed in the Follow-ups queue.

## Validation

- `npx next typegen`
- `npm exec tsc -- --noEmit --pretty false`
- `npm run build`
- `/api/health` checks database connectivity.
- `npx --yes tsx tests/workflows.ts` exercises duplicate delivery, requirement extraction, matching, follow-up eligibility, opt-out, and signed private sessions. Run only in an unconnected local sample database. Test data is removed afterward.

Property and portrait photography are locally stored Unsplash assets. The DM Sans font is served locally, so the dashboard does not need remote image or font requests.
