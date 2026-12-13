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
- **Home-loan desk and vault:** requirement-driven lender matching, application tracking, configurable bank/financer norms, and permission-scoped loan documents.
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

## Home loans, lender norms, and the document vault

Clients can be marked **Home loan required** while being added, or later from their profile. Capturing income, co-applicant income, existing EMIs, employment type, CIBIL score, age, tenure, down payment, and NRI status unlocks the lender desk.

- **Eligibility engine (`src/lib/loans.ts`):** evaluates each active lender against the client’s verified inputs. It applies minimum income, FOIR ceiling, CIBIL floor, age at maturity, employment type, NRI policy, property value floor, maximum LTV tier (90% up to ₹30 lakh, 80% up to ₹75 lakh, 75% above), down-payment requirement, and the lender’s maximum loan. FOIR-based EMI capacity is converted into a principal amount and capped by LTV and down payment. Shortfalls appear as actionable warnings; genuine norm failures are listed as ineligible reasons. Lenders are ranked on rate, headroom, credit margin, processing fee, and approval speed.
- **Indicative only:** lender, rate, fee, and policy data in this workspace is **illustrative sample configuration**, not a live bank feed, an offer, or financial advice. Every card and application carries this disclaimer. An administrator can edit each lender’s norms in **Home loans → Lender norms**, or add a bank, NBFC, or housing-finance company.
- **Applications:** start only with an eligible lender. The engine snapshots the amount, rate, tenure, EMI, LTV, FOIR, credit score, income, and eligibility score. Track **Documents pending → Submitted → Under review → Sanctioned / Rejected / Withdrawn**, record a sanctioned amount and notes, and retain the audit event.
- **Document vault:** a per-client checklist covers identity, income, employment, and property documents. Uploads accept PDF, JPEG, PNG, WebP, or plain text up to **2.5 MB** each. File bytes are stored in PostgreSQL and served only by `/api/documents/[id]`, which re-checks the role and client ownership. There is no public object URL. Reviewers mark documents **Uploaded, Verified,** or **Rejected**; a removed document is cleared and returned to Pending. Note that this is application-level access control plus authenticated delivery — it is not end-user encryption at rest, malware scanning, legal retention automation, or a substitute for your provider’s storage encryption and compliance controls.
- **Scoped access:** new permissions **Manage loan applications** and **Open document vault** are enforced on every action and on document download. By default Admins and Staff can manage loans and open their assigned clients’ vaults; Channel Partners cannot. Scope follows client ownership unless the role has *View all clients*.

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
