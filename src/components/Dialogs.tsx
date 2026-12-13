"use client";
import { SOURCES, dateLabel, money, timeLabel, type Lead } from "@/lib/model";
import {
  ArrowRight,
  ArrowUpRight,
  Bath,
  BedDouble,
  Building2,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  Clock3,
  Copy,
  Info,
  Layers3,
  Link2,
  ListFilter,
  LoaderCircle,
  MapPin,
  Maximize,
  MessageCircle,
  Play,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Landmark,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { ClientProfile } from "./Clients";
import { ClientLoanCard, LoanDetail, LoanMatches } from "./Loans";
import { VaultClient } from "./DocumentVault";
import { DeleteDocDialog, LenderNormDialog, LoanIntakeDialog, NewApplicationDialog, ReviewDocDialog, UploadDocDialog } from "./LoanDialogs";
import { PAGES, useCRM, type ActionResult } from "./context";
import { Avatar, Empty, Modal, SourceIcon } from "./ui";

type Fields = Record<string, FormDataEntryValue>;
function FormModal({
  title,
  subtitle,
  children,
  submit,
  onSave,
  wide = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  submit: string;
  onSave: (f: Fields) => Promise<ActionResult>;
  wide?: boolean;
}) {
  const { close, busy } = useCRM();
  const [error, setError] = useState("");
  return (
    <Modal title={title} subtitle={subtitle} onClose={close} wide={wide}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          const res = await onSave(fields);
          if (res.ok) close();
          else setError(res.message || "Please check your details.");
        }}
      >
        <div className="modal-body form-body">
          <fieldset disabled={busy}>{children}</fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn secondary" type="button" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy && <LoaderCircle className="spin" size={14} />} {submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function Requirements({ lead }: { lead?: Lead }) {
  const { data } = useCRM();
  return (
    <div className="form-grid">
      <label className="field">
        Maximum budget (₹ lakh)
        <input
          type="number"
          name="budget"
          min="0"
          max="20000"
          step="0.01"
          placeholder="e.g. 120"
          defaultValue={lead?.budget ? lead.budget / 100000 : ""}
        />
      </label>
      <label className="field">
        Preferred location
        <input
          name="location"
          list="neighborhoods"
          placeholder="e.g. Whitefield"
          maxLength={100}
          defaultValue={lead?.location}
        />
        <datalist id="neighborhoods">
          {[...new Set(data.properties.map((p) => p.location))].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      </label>
      <label className="field">
        Bedrooms
        <select name="beds" defaultValue={lead?.beds || 0}>
          <option value="0">Any configuration</option>
          {[1, 2, 3, 4, 5, 6].map((v) => (
            <option value={v} key={v}>
              {v} BHK
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Minimum area (sq ft)
        <input
          type="number"
          name="area"
          min="0"
          max="1000000"
          placeholder="e.g. 1,500"
          defaultValue={lead?.area || ""}
        />
      </label>
    </div>
  );
}
function SearchDialog() {
  const { data, close, go, openLead, open } = useCRM();
  const [q, setQ] = useState(""),
    [index, setIndex] = useState(0);
  const match = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  const items = [
    ...PAGES.filter((p) => match(p))
      .slice(0, q ? 4 : 3)
      .map((p) => ({
        title: p,
        sub: "Workspace page",
        kind: "page",
        select: () => go(p),
        color: "",
      })),
    ...data.leads
      .filter((l) => match(`${l.name} ${l.phone} ${l.email}`))
      .slice(0, 5)
      .map((l) => ({
        title: l.name,
        sub: `${l.source} · ${l.stage}`,
        kind: "lead",
        select: () => openLead(l.id),
        color: l.color,
      })),
    ...(data.clients || [])
      .filter((c) => match(`${c.name} ${c.phone} ${c.email} ${c.company} ${c.location}`))
      .slice(0, 4)
      .map((c) => ({
        title: c.name,
        sub: `Master client · ${c.clientType} · ${c.location || "area pending"}`,
        kind: "client",
        select: () => open({ kind: "client", id: c.id }),
        color: c.color,
      })),
    ...data.properties
      .filter((p) => match(`${p.name} ${p.location}`))
      .slice(0, 3)
      .map((p) => ({
        title: p.name,
        sub: `${p.location} · ${money(p.price)}`,
        kind: "property",
        select: () => open({ kind: "property", id: p.id }),
        color: p.image,
      })),
  ];
  return (
    <Modal title="Search workspace" onClose={close} className="search-modal">
      <label className="command-input">
        <Search size={20} />
        <input
          autoFocus
          value={q}
          placeholder="Search leads, properties, or pages..."
          onChange={(e) => {
            setQ(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((i) => Math.min(items.length - 1, i + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((i) => Math.max(0, i - 1));
            }
            if (e.key === "Enter") items[index]?.select();
          }}
        />
      </label>
      <div className="command-results">
        <small>{q ? "SEARCH RESULTS" : "QUICK ACCESS"}</small>
        {items.map((item, i) => (
          <button
            className={i === index ? "active" : ""}
            key={`${item.kind}-${i}`}
            onMouseEnter={() => setIndex(i)}
            onClick={item.select}
          >
            {item.kind === "lead" || item.kind === "client" ? (
              <Avatar name={item.title} color={item.color} size={32} />
            ) : item.kind === "property" ? (
              <img src={item.color} alt="" />
            ) : (
              <span className="notice-icon neutral">
                <Layers3 size={16} />
              </span>
            )}
            <span>
              <b>{item.title}</b>
              <small>{item.sub}</small>
            </span>
            <ArrowUpRight size={14} />
          </button>
        ))}
        {!items.length && (
          <Empty icon={Search} title="No results found">
            Try another name, location, or page.
          </Empty>
        )}
      </div>
      <div className="command-footer">
        <span>↑ ↓ to navigate</span>
        <span>↵ to open</span>
        <span>esc to close</span>
      </div>
    </Modal>
  );
}
function SetupDialog({ source }: { source: string }) {
  const { data, close, act, busy, openLead, notify } = useCRM();
  const [copied, setCopied] = useState(false);
  const keys: Record<string, string[]> = {
    "Meta Ads": ["META_ACCESS_TOKEN", "META_APP_SECRET", "META_VERIFY_TOKEN"],
    "Google Ads": ["GOOGLE_LEAD_KEY"],
    Website: ["LEAD_WEBHOOK_SECRET"],
    "Property portal": ["LEAD_WEBHOOK_SECRET"],
    WhatsApp: [
      "WHATSAPP_TOKEN",
      "WHATSAPP_PHONE_ID",
      "META_APP_SECRET",
      "META_VERIFY_TOKEN",
      "WHATSAPP_WELCOME_TEMPLATE",
      "WHATSAPP_FOLLOWUP_TEMPLATE",
    ],
  };
  const names: Record<string, string> = {
    "Meta Ads": "meta",
    "Google Ads": "google",
    Website: "website",
    "Property portal": "portal",
    WhatsApp: "whatsapp",
  };
  const endpoint = `${typeof window !== "undefined" ? window.location.origin : ""}/api/incoming/${names[source]}`;
  const steps: Record<string, string> = {
    "Meta Ads":
      "Subscribe your Meta app to the Page’s leadgen field. Provide a Page access token with leads_retrieval permission and use the verification token below.",
    "Google Ads":
      "In your Google Ads lead form asset, select Webhook delivery. Paste the endpoint and use the same secret as GOOGLE_LEAD_KEY.",
    Website:
      "Send a server-side JSON POST with id, name, phone or email, and optional location and budget. Add Authorization: Bearer <your secret>. Set whatsapp_opt_in to true only with explicit consent.",
    "Property portal":
      "Configure your portal’s delivery adapter to POST id, name, phone or email, location, and budget to this endpoint. Authenticate with a Bearer token and explicitly map WhatsApp consent.",
    WhatsApp:
      "Subscribe the WhatsApp Business account to messages in your Meta app. Configure a system-user token and phone number ID. For outreach outside 24 hours, use approved templates with one body parameter for the customer’s first name.",
  };
  return (
    <Modal
      title={`${source} connection`}
      subtitle="Secure, server-side integration setup."
      onClose={close}
    >
      <div className="modal-body">
        <div className="connection-title">
          <span className="integration-symbol">
            <SourceIcon source={source} size={25} />
          </span>
          <div>
            <b>{source}</b>
            <small>
              {data.connections[source]
                ? "Provider credentials configured"
                : "Awaiting provider configuration"}
            </small>
          </div>
        </div>
        <div className="setup-step">
          <span>1</span>
          <div>
            <h3>Set server environment variables</h3>
            <p>
              Add these keys in your deployment environment, then restart the
              application. Secret values are never exposed in the browser.
            </p>
            <div className="env-keys">
              {keys[source].map((k) => (
                <code key={k}>{k}</code>
              ))}
            </div>
          </div>
        </div>
        <div className="setup-step">
          <span>2</span>
          <div>
            <h3>Connect your webhook</h3>
            <p>{steps[source]}</p>
            <div className="copy-field">
              <code>{endpoint}</code>
              <button
                aria-label="Copy webhook URL"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(endpoint);
                    setCopied(true);
                    notify("Webhook URL copied");
                  } catch {
                    notify("Select and copy the displayed webhook URL.");
                  }
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          </div>
        </div>
        <div className="setup-step">
          <span>3</span>
          <div>
            <h3>Preview the CRM workflow</h3>
            <p>
              Create a local sample lead to explore the inbox and qualification
              flow. This does not test the external provider connection.
            </p>
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn secondary" onClick={close}>
          Done
        </button>
        <button
          className="btn primary"
          disabled={busy || data.currentMember.role !== "Admin"}
          onClick={async () => {
            const r = await act("integration.test", { source });
            if (r.ok && r.id) openLead(r.id);
          }}
        >
          <Play size={13} />
          Create sample lead
        </button>
      </div>
    </Modal>
  );
}
function PropertyDetail({ id, leadId }: { id: number; leadId?: number }) {
  const { data, close, open, act, busy } = useCRM();
  const [recipient, setRecipient] = useState(leadId ? String(leadId) : "");
  const p = data.properties.find((p) => p.id === id);
  if (!p) return null;
  return (
    <Modal title="Property details" onClose={close} className="property-dialog">
      <img className="detail-photo" src={p.image} alt={p.name} />
      <div className="modal-body">
        <div className="detail-heading">
          <div>
            <span className="small-eyebrow">{p.type.toUpperCase()}</span>
            <h2>{p.name}</h2>
            <div className="property-address">
              <MapPin size={13} />
              {p.location}, {p.city}
            </div>
          </div>
          <b>{money(p.price)}</b>
        </div>
        <div className="detail-specs">
          {[
            { Icon: BedDouble, val: `${p.beds} bedrooms` },
            { Icon: Bath, val: `${p.baths} bathrooms` },
            { Icon: Maximize, val: `${p.area.toLocaleString()} sq ft` },
          ].map(({ Icon, val }) => (
            <span key={val}>
              <Icon size={17} />
              {val}
            </span>
          ))}
        </div>
        <p className="description">
          {p.description || "A new addition to your workspace inventory."}
        </p>
        <div className="share-box">
          <label className="field">
            Share with a lead
            <select
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            >
              <option value="">Select a recipient</option>
              {data.leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} · #{l.id}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn secondary"
            disabled={!recipient || busy}
            onClick={() =>
              act("lead.share", { id: Number(recipient), propertyId: id })
            }
          >
            <MessageCircle size={14} />
            Share via WhatsApp
          </button>
        </div>
      </div>
      <div className="modal-footer">
        <span className="status-pill enabled">Available</span>
        <button
          className="btn primary"
          onClick={() =>
            open({
              kind: "bookVisit",
              propertyId: id,
              leadId: Number(recipient) || undefined,
            })
          }
        >
          <CalendarDays size={15} />
          Book site visit
        </button>
      </div>
    </Modal>
  );
}
function VisitDetail({ id }: { id: number }) {
  const { data, close, act, busy, openLead } = useCRM();
  const [confirm, setConfirm] = useState(false);
  const v = data.visits.find((v) => v.id === id);
  if (!v) return null;
  const p = data.properties.find((p) => p.id === v.propertyId),
    l = data.leads.find((l) => l.id === v.leadId);
  if (!p || !l) return null;
  return (
    <Modal
      title="Site visit details"
      subtitle="Everything you need for the property walkthrough."
      onClose={close}
    >
      <img className="detail-photo" src={p.image} alt={p.name} />
      <div className="modal-body">
        <div className="detail-heading">
          <div>
            <h2>{p.name}</h2>
            <span className="property-address">
              <MapPin size={13} />
              {p.location}, {p.city}
            </span>
          </div>
          <span className="status-pill enabled">{v.status}</span>
        </div>
        <div className="visit-details-grid">
          <div>
            <small>
              <CalendarDays size={14} />
              Visit date
            </small>
            <b>{dateLabel(v.scheduledAt)}</b>
          </div>
          <div>
            <small>
              <Clock3 size={14} />
              Time
            </small>
            <b>{timeLabel(v.scheduledAt)}</b>
          </div>
        </div>
        <div className="client-detail">
          <span>Visiting client</span>
          <button className="person-cell" onClick={() => openLead(l.id)}>
            <Avatar name={l.name} color={l.color} size={32} />
            <b>{l.name}</b>
            <ArrowUpRight size={14} />
          </button>
        </div>
        {v.note && (
          <div className="visit-notes">
            <b>Visit notes</b>
            <p>{v.note}</p>
          </div>
        )}
        {confirm && (
          <div className="confirm-box">
            <b>Cancel this site visit?</b>
            <p>
              The booking will be removed from the schedule. Its record will
              stay in the lead’s activity timeline.
            </p>
            <button
              className="btn danger mini-btn"
              disabled={busy}
              onClick={async () => {
                const r = await act("visit.status", {
                  id,
                  status: "Cancelled",
                });
                if (r.ok) close();
              }}
            >
              Confirm cancellation
            </button>
            <button className="text-action" onClick={() => setConfirm(false)}>
              Keep visit
            </button>
          </div>
        )}
      </div>
      {v.status === "Scheduled" && (
        <div className="modal-footer">
          <button className="btn secondary" onClick={() => setConfirm(true)}>
            Cancel visit
          </button>
          <button
            disabled={busy}
            className="btn primary"
            onClick={async () => {
              const r = await act("visit.status", { id, status: "Completed" });
              if (r.ok) close();
            }}
          >
            <CheckCheck size={15} />
            Mark completed
          </button>
        </div>
      )}
    </Modal>
  );
}
export default function Dialogs() {
  const { data, modal, close, open, act, go, openLead, busy } = useCRM();
  if (!modal) return null;
  const kind = modal.kind;
  const id = modal.id || 0;
  if (kind === "search") return <SearchDialog />;
  if (kind === "connect")
    return <SetupDialog source={modal.source || "Website"} />;
  if (kind === "property")
    return <PropertyDetail id={id} leadId={modal.leadId} />;
  if (kind === "visitDetail") return <VisitDetail id={id} />;
  if (kind === "client") return <ClientProfile id={id} />;
  if (kind === "loanIntake") return <LoanIntakeDialog clientId={modal.id} />;
  if (kind === "newApplication") return <NewApplicationDialog clientId={modal.id} lenderId={modal.lenderId} />;
  if (kind === "loanMatches") return <LoanMatches clientId={modal.id ?? 0} />;
  if (kind === "loanDetail") return <LoanDetail id={id} />;
  if (kind === "lenderNorm") return <LenderNormDialog id={modal.id} />;
  if (kind === "uploadDoc") return <UploadDocDialog clientId={modal.clientId} applicationId={modal.applicationId} category={modal.category} docName={modal.docName} />;
  if (kind === "reviewDoc") return <ReviewDocDialog id={id} status={modal.status || "Verified"} />;
  if (kind === "deleteDoc") return <DeleteDocDialog id={id} />;
  if (kind === "vaultClient") return <VaultClient clientId={modal.clientId ?? modal.id ?? 0} />;
  if (kind === "addClient" || kind === "clientEdit") {
    const client = kind === "clientEdit" ? data.clients.find((c) => c.id === id) : undefined;
    if (kind === "clientEdit" && !client) return null;
    return (
      <FormModal
        title={client ? "Edit master client" : "Add master client"}
        subtitle={client ? `Update ${client.name}’s relationship record.` : "Create a single source of truth for this relationship."}
        submit={client ? "Save client" : "Add to master clients"}
        wide
        onSave={(f) => {
          const payload: Record<string, unknown> = {
            ...(client ? { id: client.id } : {}),
            ...f,
            budget: Number(f.budget || 0) * 100000,
            score: Number(f.score || 50),
            consent: f.consent === "on",
            loanRequired: f.loanRequired === "on",
            monthlyIncome: Number(f.monthlyIncome || 0),
            coApplicantIncome: Number(f.coApplicantIncome || 0),
            existingEmi: Number(f.existingEmi || 0),
            creditScore: Number(f.creditScore || 750),
            downPayment: Math.round(Number(f.downPayment || 0) * 100000),
            age: Number(f.age || 32),
            loanTenure: Number(f.loanTenure || 240),
            nri: f.nri === "on",
          };
          if (data.permissions.assignClients) payload.ownerId = f.ownerId ? Number(f.ownerId) : null;
          else delete payload.ownerId;
          return act(client ? "client.update" : "client.add", payload);
        }}
      >
        <div className="form-grid">
          <label className="field">Full name <em>*</em><input name="name" required defaultValue={client?.name} placeholder="e.g. Ananya Shah" autoComplete="name" maxLength={120}/></label>
          <label className="field">Client type<select name="clientType" defaultValue={client?.clientType || "Buyer"}><option>Buyer</option><option>Investor</option><option>Tenant</option><option>Seller</option></select></label>
          <label className="field">Phone<input type="tel" name="phone" defaultValue={client?.phone} placeholder="+91 98765 43210" maxLength={25}/></label>
          <label className="field">Email<input type="email" name="email" defaultValue={client?.email} placeholder="name@example.com" maxLength={250}/></label>
          <label className="field">Company <small>Optional</small><input name="company" defaultValue={client?.company} placeholder="Company or family office" maxLength={120}/></label>
          {data.permissions.assignClients ? (
            <label className="field">Relationship owner<select name="ownerId" defaultValue={String(client?.ownerId ?? "")}><option value="">Unassigned</option>{data.members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.name} · {m.role}</option>)}</select></label>
          ) : null}
          {client && <label className="field">Relationship status<select name="status" defaultValue={client.status}><option>Active</option><option>Nurturing</option><option>Archived</option></select></label>}
          {client && <label className="field">Engagement score<input type="number" name="score" min="0" max="100" defaultValue={client.score}/></label>}
        </div>
        <div className="form-grid">
          <label className="field">Budget (₹ lakh)<input type="number" name="budget" min="0" max="20000" step="0.01" defaultValue={client?.budget ? client.budget / 100000 : ""} placeholder="120"/></label>
          <label className="field">Preferred location<input name="location" defaultValue={client?.location} placeholder="Whitefield" maxLength={100}/></label>
          <label className="field">Bedrooms<select name="beds" defaultValue={String(client?.beds || 0)}><option value="0">Any configuration</option>{[1,2,3,4,5,6].map((n) => <option key={n} value={n}>{n} BHK</option>)}</select></label>
          <label className="field">Minimum area (sq ft)<input type="number" name="area" min="0" max="100000" defaultValue={client?.area || ""} placeholder="1,500"/></label>
        </div>
        <label className="field">Tags <small>Comma separated</small><input name="tags" defaultValue={client?.tags} placeholder="Premium buyer, NRI" maxLength={400}/></label>
        <label className="field">Advisor notes<textarea name="notes" defaultValue={client?.notes} rows={3} maxLength={4000} placeholder="Preferences, context, and next steps..."/></label>
        <label className="checkbox-label"><input type="checkbox" name="consent" defaultChecked={client?.consent}/><span>This client has opted in to WhatsApp messages and automated follow-ups.</span></label>
        <details className="form-details loan-details" open={client?.loanRequired}>
          <summary><span><Landmark size={15}/>Home loan required</span><small>{client?.loanRequired ? "Lender matching enabled" : "Optional"} <ChevronDown size={12}/></small></summary>
          <label className="checkbox-label loan-toggle"><input type="checkbox" name="loanRequired" defaultChecked={client?.loanRequired}/><span>This client wants help arranging a home loan.</span></label>
          <div className="form-grid">
            <label className="field">Property budget (₹ lakh) <small>Used to size the loan</small><input name="budget" type="number" min="0" max="20000" step="0.5" defaultValue={client?.budget ? client.budget / 100000 : ""}/></label>
            <label className="field">Down payment (₹ lakh)<input name="downPayment" type="number" min="0" step="0.5" defaultValue={client?.downPayment ? client.downPayment / 100000 : ""}/></label>
            <label className="field">Applicant monthly income (₹)<input name="monthlyIncome" type="number" min="0" step="1000" defaultValue={client?.monthlyIncome || ""}/></label>
            <label className="field">Co-applicant income (₹)<input name="coApplicantIncome" type="number" min="0" step="1000" defaultValue={client?.coApplicantIncome || ""}/></label>
            <label className="field">Existing monthly EMIs (₹)<input name="existingEmi" type="number" min="0" step="500" defaultValue={client?.existingEmi || ""}/></label>
            <label className="field">Employment type<select name="employmentType" defaultValue={client?.employmentType || "Salaried"}><option>Salaried</option><option>Self-employed</option><option>Business owner</option></select></label>
            <label className="field">Credit score<input name="creditScore" type="number" min="300" max="900" defaultValue={client?.creditScore || 750}/></label>
            <label className="field">Applicant age<input name="age" type="number" min="18" max="80" defaultValue={client?.age || 32}/></label>
            <label className="field">Preferred tenure<select name="loanTenure" defaultValue={String(client?.loanTenure || 240)}>{[120,180,240,300,360].map((m)=><option key={m} value={m}>{m/12} years</option>)}</select></label>
            <label className="checkbox-label" style={{alignSelf:'end',paddingBottom:8}}><input type="checkbox" name="nri" defaultChecked={client?.nri}/><span>NRI applicant</span></label>
          </div>
          <div className="form-tip"><Sparkles size={15}/>Lender matches are generated automatically from these inputs when the client is saved.</div>
        </details>
        <div className="form-tip"><Sparkles size={16}/>{client ? "Reassigning a client also updates ownership for their open enquiries." : "Matching enquiries with the same phone or email are linked automatically."}</div>
      </FormModal>
    );
  }
  if (kind === "addLead")
    return (
      <FormModal
        title="Add a new lead"
        subtitle="Start a new relationship in your lead inbox."
        submit="Create lead"
        onSave={(f) =>
          act("lead.add", {
            ...f,
            budget: Number(f.budget || 0) * 100000,
            consent: f.consent === "on",
          })
        }
      >
        <label className="field">
          Full name <em>*</em>
          <input
            name="name"
            placeholder="e.g. Aarav Mehta"
            required
            maxLength={120}
            autoComplete="name"
          />
        </label>
        <div className="form-grid">
          <label className="field">
            Phone number
            <input
              type="tel"
              name="phone"
              placeholder="+91 98765 43210"
              maxLength={25}
            />
          </label>
          <label className="field">
            Email address
            <input
              name="email"
              type="email"
              placeholder="name@example.com"
              maxLength={250}
            />
          </label>
        </div>
        <small className="field-help">
          Provide at least a phone number or an email address.
        </small>
        <div className="form-grid">
          <label className="field">
            Lead source
            <select name="source" defaultValue="Website">
              {[...SOURCES, "Referral", "Manual", "WhatsApp"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Assigned advisor
            <select
              name="memberId"
              defaultValue={data.currentMember.id}
              disabled={data.currentMember.role !== "Admin"}
            >
              {data.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <details className="form-details">
          <summary>
            <span>
              <ListFilter size={15} />
              Property requirements
            </span>
            <small>
              Optional <ChevronDown size={12} />
            </small>
          </summary>
          <Requirements />
        </details>
        <label className="checkbox-label">
          <input type="checkbox" name="consent" />
          <span>
            This contact has opted in to WhatsApp messages and follow-ups.
          </span>
        </label>
      </FormModal>
    );
  if (kind === "requirements") {
    const lead = data.leads.find((l) => l.id === id);
    if (!lead) return null;
    return (
      <FormModal
        title="Edit requirements"
        subtitle={`Update property preferences for ${lead.name}.`}
        submit="Save requirements"
        onSave={(f) =>
          act("lead.requirements", {
            id,
            ...f,
            budget: Number(f.budget || 0) * 100000,
            consent: f.consent === "on",
          })
        }
      >
        <Requirements lead={lead} />
        <label className="checkbox-label">
          <input type="checkbox" name="consent" defaultChecked={lead.consent} />
          <span>Lead has opted in to WhatsApp updates.</span>
        </label>
        <div className="form-tip">
          <Sparkles size={15} />
          Property matches update automatically when you save.
        </div>
      </FormModal>
    );
  }
  if (kind === "bookVisit") {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const ymd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return (
      <FormModal
        title="Book a site visit"
        subtitle="Arrange a property walkthrough for your lead."
        submit="Confirm booking"
        onSave={(f) =>
          act("visit.book", {
            leadId: Number(f.leadId),
            propertyId: Number(f.propertyId),
            scheduledAt: new Date(`${f.date}T${f.time}`).toISOString(),
            note: f.note,
          })
        }
      >
        <label className="field">
          Lead <em>*</em>
          <select name="leadId" defaultValue={modal.leadId || ""} required>
            <option value="" disabled>
              Select a lead
            </option>
            {data.leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} · #{l.id}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Property <em>*</em>
          <select
            required
            name="propertyId"
            defaultValue={modal.propertyId || ""}
          >
            <option value="" disabled>
              Select a property
            </option>
            {data.properties
              .filter((p) => p.available)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.location}
                </option>
              ))}
          </select>
        </label>
        <div className="form-grid">
          <label className="field">
            Visit date
            <input
              required
              name="date"
              type="date"
              defaultValue={ymd(tomorrow)}
              min={ymd(new Date())}
            />
          </label>
          <label className="field">
            Visit time
            <input required name="time" type="time" defaultValue="11:00" />
          </label>
        </div>
        <label className="field">
          Meeting notes <small>Optional</small>
          <textarea
            name="note"
            placeholder="Meeting point, access instructions, or special requests..."
            maxLength={1500}
            rows={3}
          />
        </label>
        <div className="form-tip">
          <CalendarCheck2 size={16} />
          Booking a walkthrough moves the lead to the Site visit stage.
        </div>
      </FormModal>
    );
  }
  if (kind === "addProperty")
    return (
      <FormModal
        title="Add a property"
        subtitle="Add a new home to your matching inventory."
        submit="Add to inventory"
        onSave={(f) =>
          act("property.add", { ...f, price: Number(f.price) * 100000 })
        }
      >
        <label className="field">
          Property name <em>*</em>
          <input
            required
            name="name"
            placeholder="e.g. The Maple Residences"
            maxLength={120}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            Neighborhood
            <input required name="location" placeholder="Whitefield" />
          </label>
          <label className="field">
            City
            <input required name="city" defaultValue="Bengaluru" />
          </label>
          <label className="field">
            Property type
            <select name="type">
              <option>Apartment</option>
              <option>Villa</option>
              <option>Townhouse</option>
            </select>
          </label>
          <label className="field">
            Price (₹ lakh)
            <input
              required
              type="number"
              min="0.01"
              max="20000"
              step="0.01"
              name="price"
              placeholder="120"
            />
          </label>
          <label className="field">
            Bedrooms
            <input
              type="number"
              name="beds"
              required
              min="1"
              max="30"
              defaultValue="3"
            />
          </label>
          <label className="field">
            Bathrooms
            <input
              type="number"
              name="baths"
              required
              min="1"
              max="30"
              defaultValue="2"
            />
          </label>
        </div>
        <label className="field">
          Floor area (sq ft)
          <input
            type="number"
            min="1"
            max="1000000"
            required
            name="area"
            placeholder="1,800"
          />
        </label>
        <label className="field">
          Description
          <textarea
            name="description"
            rows={2}
            maxLength={1500}
            placeholder="What makes this property special?"
          />
        </label>
        <div className="field">
          Choose a cover photo
          <div className="photo-picker">
            {[
              "palm-grove",
              "skyline",
              "cedar",
              "parkside",
              "olive",
              "brookfield",
            ].map((i, n) => (
              <label key={i}>
                <input
                  type="radio"
                  name="image"
                  value={i}
                  defaultChecked={n === 0}
                />
                <img src={`/images/${i}.jpg`} alt={`Cover option ${n + 1}`} />
              </label>
            ))}
          </div>
        </div>
      </FormModal>
    );
  if (kind === "addMember")
    return (
      <FormModal
        title="Add team member"
        subtitle="Create a team profile and choose a workspace role."
        submit="Add member"
        onSave={(f) => act("member.add", f)}
      >
        <label className="field">
          Full name
          <input name="name" required placeholder="Full name" maxLength={120} />
        </label>
        <label className="field">
          Email address
          <input
            type="email"
            name="email"
            required
            placeholder="advisor@yourcompany.com"
          />
        </label>
        <label className="field">
          Workspace role
          <select name="role">
            <option>Staff</option>
            <option>Channel Partner</option>
          </select>
        </label>
        <div className="form-tip">
          <ShieldCheck size={16} />
          Staff and partner dashboards show only their assigned leads, visits,
          and activity.
        </div>
      </FormModal>
    );
  if (kind === "followupSettings")
    return (
      <FormModal
        title="No-reply reminder"
        subtitle="Personalize the follow-up workflow for your workspace."
        submit="Save workflow"
        onSave={(f) =>
          act("settings.save", { ...f, followupDays: Number(f.followupDays) })
        }
      >
        <label className="field">
          Days without a reply
          <input
            required
            type="number"
            min="1"
            max="30"
            name="followupDays"
            defaultValue={data.settings.followupDays}
          />
        </label>
        <label className="field">
          Reminder text
          <textarea
            required
            name="followupText"
            defaultValue={data.settings.followupText}
            maxLength={1000}
            rows={5}
          />
          <small>Use {"{name}"} for the lead’s first name.</small>
        </label>
        <div className="form-tip">
          <Info size={16} />
          Live reminders outside the 24-hour session use your provider-approved
          WhatsApp follow-up template. Samples and unconfigured messages are
          saved as drafts.
        </div>
      </FormModal>
    );
  if (kind === "workspace")
    return (
      <Modal title="Your workspace" onClose={close}>
        <div className="modal-body">
          <div className="workspace-detail">
            <span className="large-icon mint">
              <Building2 size={26} />
            </span>
            <h2>{data.settings.name}</h2>
            <p>Connected real estate workspace</p>
          </div>
          <div className="workspace-numbers">
            <div>
              <b>{data.members.length}</b>
              <span>Team members</span>
            </div>
            <div>
              <b>{data.properties.length}</b>
              <span>Properties</span>
            </div>
            <div>
              <b>{data.leads.length.toLocaleString()}</b>
              <span>Visible leads</span>
            </div>
          </div>
          <button className="btn secondary full" onClick={() => go("Settings")}>
            <Settings2 size={15} />
            Workspace settings
          </button>
        </div>
      </Modal>
    );
  if (kind === "member") {
    const m = data.members.find((m) => m.id === id);
    if (!m) return null;
    return (
      <Modal title="Team member" onClose={close}>
        <div className="modal-body">
          <div className="workspace-detail">
            <Avatar name={m.name} color={m.color} size={60} />
            <h2>{m.name}</h2>
            <p>{m.email}</p>
            <span className="role-label">{m.role}</span>
          </div>
          <p className="description">
            {data.privateAccess
              ? "This team member manages the opportunities assigned to their workspace account."
              : "Switch to this member’s view to explore their assigned pipeline, leads, and visits in this sample workspace."}
          </p>
          {!data.privateAccess && (
            <button
              className="btn primary full"
              disabled={busy}
              onClick={async () => {
                if ((await act("view.switch", { id })).ok) go("Dashboard");
              }}
            >
              Open {m.role.toLowerCase()} dashboard <ArrowRight size={14} />
            </button>
          )}
        </div>
      </Modal>
    );
  }
  if (kind === "workflow") {
    const qualifier = modal.source === "qualify";
    return (
      <Modal
        title={qualifier ? "WhatsApp qualification" : "Inventory matching"}
        subtitle="How this automated workflow works."
        onClose={close}
      >
        <div className="modal-body">
          {(qualifier
            ? [
                [
                  "Receive a reply",
                  "A verified WhatsApp webhook records the customer’s incoming message.",
                ],
                [
                  "Extract requirements",
                  "The workflow identifies budget in rupees, lakh, or crore, preferred location, bedrooms, and minimum area.",
                ],
                [
                  "Qualify the lead",
                  "Ask for missing preferences. Once budget, location, and bedrooms are known, a new lead becomes Interested.",
                ],
              ]
            : [
                [
                  "Read saved preferences",
                  "Use the lead’s budget, location, bedroom count, and minimum floor area.",
                ],
                [
                  "Find available homes",
                  "Only available properties satisfying every saved requirement are included.",
                ],
                [
                  "Share a shortlist",
                  "Share up to three matching properties in the WhatsApp conversation, or save a draft when a provider isn’t connected.",
                ],
              ]
          ).map(([title, body], i) => (
            <div className="setup-step" key={title}>
              <span>{i + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="modal-footer">
          <button className="btn secondary" onClick={close}>
            Done
          </button>
          <button
            className="btn primary"
            onClick={() => open({ kind: "connect", source: "WhatsApp" })}
          >
            WhatsApp setup <ArrowRight size={14} />
          </button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal
      title="Help & support"
      subtitle="A quick guide to your EstateFlow workspace."
      onClose={close}
    >
      <div className="modal-body help-content">
        {[
          [
            "How do I capture leads automatically?",
            "Open Integrations and choose Meta Ads, Google Ads, Website forms, or Property portals. Configure the secure webhook and provider credentials to start capturing live enquiries.",
          ],
          [
            "How does WhatsApp qualification work?",
            "Incoming messages are checked for budget, location, number of bedrooms, and area. Missing information is requested, then available homes are matched. Try a sample conversation in Automations.",
          ],
          [
            "When are follow-ups sent?",
            `The worker checks every minute for opted-in leads with no response for ${data.settings.followupDays} days. Each period of inactivity receives one reminder. An approved template is required for live reminders after 24 hours.`,
          ],
          [
            "Can I call and take notes?",
            "Open any lead, choose Call lead to launch your device’s dialer, then save the outcome in the Call note field. Notes remain in the activity timeline.",
          ],
          [
            "How do role views work?",
            "The Admin view shows the whole sample workspace. Staff and Channel Partner views show only their assigned opportunities. Use the role selector in the top bar to switch views.",
          ],
        ].map(([q, a], i) => (
          <details key={q} open={i === 0}>
            <summary>
              {q}
              <ChevronDown size={14} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
        <button
          className="btn secondary full"
          onClick={() => go("Integrations")}
        >
          <Link2 size={14} />
          Open integrations
        </button>
      </div>
    </Modal>
  );
}
