"use client";
import { SOURCES } from "@/lib/model";
import { ROLES } from "@/lib/permissions";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCheck,
  Clock3,
  Link2,
  MessageCircle,
  Play,
  Save,
  Settings2,
  ShieldCheck,
  Store,
  UserRoundPlus,
  UsersRound,
  Workflow,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { useCRM } from "./context";
import { Avatar, PanelHead, SourceIcon } from "./ui";
import { Heading } from "./WorkPages";
import ReraPage from "./operations/Rera";

export function Automations() {
  const { data, act, open, busy, openLead } = useCRM();
  const admin = data.permissions.manageSettings;
  const [lead, setLead] = useState(
    String(data.leads.find((l) => l.demo)?.id || ""),
  );
  const [reply, setReply] = useState(
    "I’m looking for a 3 BHK in Whitefield, up to ₹2 crore, with at least 2,000 sqft.",
  );
  const [tested, setTested] = useState(false);
  const rules = [
    {
      key: "qualify" as const,
      title: "WhatsApp qualification",
      description:
        "Collect budget, preferred location, bedrooms, and area from incoming replies.",
      trigger: "New WhatsApp reply",
      Icon: MessageCircle,
      tint: "mint",
    },
    {
      key: "matching" as const,
      title: "Inventory matching",
      description:
        "Find available homes that meet a buyer’s requirements and share a personalized shortlist.",
      trigger: "Requirements collected",
      Icon: Building2,
      tint: "lilac",
    },
    {
      key: "followup" as const,
      title: "No-reply follow-up",
      description: `Prepare a friendly reminder when an opted-in lead hasn’t replied for ${data.settings.followupDays} days.`,
      trigger: `${data.settings.followupDays} days without a reply`,
      Icon: Clock3,
      tint: "apricot",
    },
  ];
  return (
    <div className="page-enter">
      <Heading
        title="Automations"
        description="Let your workspace handle the routine, so you can focus on relationships."
      />
      <div className="automation-hero">
        <div className="hero-eyebrow">
          <i />
          WORKFLOW ENGINE
        </div>
        <h2>Your always-on assistant</h2>
        <p>
          {rules.filter((r) => data.settings[r.key]).length} active workflows
          keeping your lead journey moving.
        </p>
        <div className="workflow-art">
          <span>
            <UsersRound size={22} />
          </span>
          <i />
          <span>
            <Workflow size={25} />
          </span>
          <i />
          <span>
            <CheckCheck size={22} />
          </span>
        </div>
      </div>
      <div className="section-label">
        <h2>Workspace workflows</h2>
        <span>3 workflows</span>
      </div>
      <div className="automation-grid">
        {rules.map((r) => (
          <section className="panel rule-card" key={r.key}>
            <div className="rule-top">
              <span className={`large-icon ${r.tint}`}>
                <r.Icon size={22} />
              </span>
              <button
                className={`toggle ${data.settings[r.key] ? "on" : ""}`}
                role="switch"
                aria-checked={data.settings[r.key]}
                aria-label={`Enable ${r.title}`}
                disabled={!admin || busy}
                onClick={() =>
                  act("settings.save", { [r.key]: !data.settings[r.key] })
                }
              >
                <i />
              </button>
            </div>
            <h3>{r.title}</h3>
            <p>{r.description}</p>
            <div className="rule-trigger">
              <Zap size={13} />
              {r.trigger}
            </div>
            {r.key === "followup" ? (
              <button
                className="text-action"
                onClick={() => open({ kind: "followupSettings" })}
              >
                Configure reminder <ArrowRight size={13} />
              </button>
            ) : (
              <button
                className="text-action"
                onClick={() => open({ kind: "workflow", source: r.key })}
              >
                View workflow <ArrowRight size={13} />
              </button>
            )}
          </section>
        ))}
      </div>
      <WorkflowEngine admin={admin} />
      <section className="panel tester">
        <PanelHead
          title="Workflow tester"
          subtitle="Try a sample reply to see qualification and property matching in action."
        />
        <div className="tester-body">
          <div className="form-grid">
            <label className="field">
              Sample lead
              <select
                value={lead}
                onChange={(e) => {
                  setLead(e.target.value);
                  setTested(false);
                }}
              >
                {data.leads
                  .filter((l) => l.demo)
                  .slice(0, 25)
                  .map((l) => (
                    <option value={l.id} key={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Incoming WhatsApp reply
              <textarea
                value={reply}
                onChange={(e) => {
                  setReply(e.target.value);
                  setTested(false);
                }}
                rows={3}
              />
            </label>
          </div>
          <div className="tester-footer">
            <span className="inline-icon">
              <ShieldCheck size={14} />
              Sample mode · no external messages
            </span>
            <button
              className="btn primary"
              disabled={busy || !lead || !reply.trim()}
              onClick={async () => {
                const result = await act("lead.reply", {
                  id: Number(lead),
                  body: reply,
                });
                setTested(result.ok);
              }}
            >
              <Play size={14} />
              Run test
            </button>
          </div>
          {tested && (
            <div className="inline-success">
              <Check size={15} />
              Reply processed. The profile and conversation are updated.
              <button onClick={() => openLead(Number(lead))}>
                View result <ArrowUpRight size={13} />
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
export function Integrations() {
  const { data, open, go } = useCRM();
  const sources = [...SOURCES, "WhatsApp"];
  const desc: Record<string, string> = {
    "Meta Ads": "Capture enquiries from Facebook and Instagram lead forms.",
    "Google Ads":
      "Bring Google lead form submissions directly into your inbox.",
    Website: "Connect your website forms with a secure lead capture webhook.",
    "Property portal": "Receive enquiries from your property listing partners.",
    "RERA Maharashtra": "Recently registered Maharashtra projects from a configured registry feed.",
    WhatsApp: "Qualify leads, share matching homes, and automate reminders.",
  };
  const rows = sources.map(
    (source) =>
      data.integrations.find((i) => i.source === source) || {
        source,
        status: "Not connected",
        detail: "",
        verifyToken: "",
        updatedAt: "",
      },
  );
  return (
    <div className="page-enter">
      <Heading
        title="Integrations"
        description="Connect your lead sources and communication channels in one place."
      >
        <button
          className="btn secondary"
          onClick={() => go("Business profile")}
        >
          <Store size={15} />
          Business autopilot
        </button>
      </Heading>
      <div className="integration-intro">
        <span className="large-icon mint">
          <Link2 size={22} />
        </span>
        <div>
          <h3>One profile. Every conversation.</h3>
          <p>
            {data.business.whatsappStatus === "Not configured"
              ? "Save your business details to auto-configure WhatsApp qualification, matching, routing and reminders."
              : `${data.business.name}’s WhatsApp desk is ${data.business.whatsappStatus.toLowerCase()}. The profile applied its routing and message templates automatically.`}
          </p>
        </div>
        <button
          className="btn secondary"
          onClick={() => go("Business profile")}
        >
          {data.business.whatsappStatus === "Not configured"
            ? "Auto-configure"
            : "Review setup"}
          <ArrowRight size={14} />
        </button>
      </div>
      <div className="section-label">
        <h2>Available connections</h2>
        <span>
          {rows.filter((r) => r.status === "Connected").length} live ·{" "}
          {rows.filter((r) => r.status !== "Not connected").length} configured
        </span>
      </div>
      <div className="integration-grid">
        {rows.map((row) => {
          const source = row.source;
          const label =
            row.status === "Connected"
              ? "Connected"
              : row.status === "Auto-configured"
                ? "Auto-configured"
                : row.status === "Ready for credentials"
                  ? "Ready"
                  : "Not connected";
          return (
            <section className="panel integration-card" key={source}>
              <div className="rule-top">
                <span className="integration-symbol">
                  <SourceIcon source={source} size={26} />
                </span>
                <span
                  className={`status-pill ${row.status === "Connected" ? "enabled" : row.status !== "Not connected" ? "ready" : ""}`}
                >
                  {label}
                </span>
              </div>
              <h3>
                {source === "Website"
                  ? "Website forms"
                  : source === "Property portal"
                    ? "Property portals"
                    : source === "WhatsApp"
                      ? "WhatsApp Business"
                      : source}
              </h3>
              <p>{row.detail || desc[source]}</p>
              <button
                className="btn secondary full"
                onClick={() => open({ kind: "connect", source })}
              >
                <Settings2 size={14} />
                {row.status === "Connected"
                  ? "Connection details"
                  : "Set up connection"}
              </button>
            </section>
          );
        })}
      </div>
      {data.permissions.manageRera && (
        <>
          <div className="section-label">
            <h2>Lead integration · RERA Maharashtra</h2>
            <span>Registered projects flow into your lead inbox</span>
          </div>
          <ReraPage embedded />
        </>
      )}
    </div>
  );
}
export function Team() {
  const { data, open, go, act, busy } = useCRM();
  const manage = data.permissions.manageTeam;
  return (
    <div className="page-enter">
      <Heading
        title="Team members"
        description="Your people, their roles, and the opportunities they manage."
      >
        {data.permissions.manageAccess && (
          <button
            className="btn secondary"
            onClick={() => go("Access control")}
          >
            <ShieldCheck size={15} />
            Access control
          </button>
        )}
        {manage && (
          <button
            className="btn primary"
            onClick={() => open({ kind: "addMember" })}
          >
            <UserRoundPlus size={16} />
            Add member
          </button>
        )}
      </Heading>
      <div className="team-summary">
        {ROLES.map((r, i) => (
          <div className="panel team-summary-card" key={r}>
            <span className={`large-icon ${["mint", "lilac", "apricot", "sky", "rose"][i % 5]}`}>
              <UsersRound size={20} />
            </span>
            <span>
              <b>{data.members.filter((m) => m.role === r).length}</b>
              <small>
                {r === "Admin"
                  ? "Administrators"
                  : r === "Staff"
                    ? "Staff members"
                    : "Channel partners"}
              </small>
            </span>
          </div>
        ))}
      </div>
      <section className="panel">
        <PanelHead
          title="Workspace directory"
          subtitle={`${data.settings.name} · ${data.members.length} members`}
          action={manage ? "Manage access" : undefined}
          onAction={() => go("Access control")}
        />
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Team member</th>
                <th>Role</th>
                <th>Assigned clients</th>
                <th>Open leads</th>
                <th>Service areas</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="person-cell">
                      <Avatar
                        name={m.name}
                        color={m.color}
                        photo={m.name === "Alex Morgan"}
                      />
                      <span>
                        <b>
                          {m.name}
                          {m.id === data.currentMember.id && (
                            <span className="soft-badge tiny">You</span>
                          )}
                        </b>
                        <small>{m.email}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    {manage &&
                    !(
                      m.role === "Admin" &&
                      data.members.filter((x) => x.role === "Admin" && x.active)
                        .length < 2
                    ) ? (
                      <select
                        aria-label={`Role for ${m.name}`}
                        className="inline-select"
                        value={m.role}
                        disabled={busy}
                        onChange={(e) =>
                          act("member.update", {
                            id: m.id,
                            role: e.target.value,
                          })
                        }
                      >
                        {ROLES.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="role-label">{m.role}</span>
                    )}
                  </td>
                  <td>
                    {data.clients.filter((c) => c.ownerId === m.id).length}
                  </td>
                  <td>
                    {
                      data.leads.filter(
                        (l) => l.memberId === m.id && l.stage !== "Deal closed",
                      ).length
                    }
                  </td>
                  <td className="muted">{m.serviceAreas || "All areas"}</td>
                  <td>
                    <span
                      className={`status-pill ${m.active ? "enabled" : ""}`}
                    >
                      {m.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
export function Settings() {
  const { data, act, busy } = useCRM();
  const [name, setName] = useState(data.settings.name),
    [days, setDays] = useState(String(data.settings.followupDays)),
    [message, setMessage] = useState(data.settings.followupText);
  const admin = data.permissions.manageSettings;
  return (
    <div className="page-enter">
      <Heading
        title="Workspace settings"
        description="Manage your workspace identity and communication preferences."
      />
      <form
        className="settings-form"
        onSubmit={async (e) => {
          e.preventDefault();
          await act("settings.save", {
            name,
            followupDays: Number(days),
            followupText: message,
          });
        }}
      >
        <section className="panel">
          <PanelHead
            title="Workspace details"
            subtitle="The details shared across your real estate workspace."
          />
          <div className="settings-fields">
            <div className="settings-brand">
              <span className="large-icon mint">
                <Building2 size={24} />
              </span>
              <span>
                <b>{data.settings.name}</b>
                <small>Real estate workspace</small>
              </span>
            </div>
            <label className="field">
              Workspace name
              <input
                value={name}
                disabled={!admin}
                required
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="form-grid">
              <label className="field">
                Currency
                <input readOnly value="Indian rupee (INR · ₹)" />
              </label>
              <label className="field">
                Current role
                <input readOnly value={data.currentMember.role} />
              </label>
            </div>
          </div>
        </section>
        <section className="panel">
          <PanelHead
            title="Follow-up preferences"
            subtitle="Choose when and how your no-reply reminder is prepared."
          />
          <div className="settings-fields">
            <label className="field">
              Days without a reply
              <input
                type="number"
                min={1}
                max={30}
                required
                disabled={!admin}
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>
            <label className="field">
              Reminder message
              <textarea
                required
                rows={3}
                maxLength={1000}
                disabled={!admin}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <small>
                Use {"{name}"} to personalize the message. Outside WhatsApp’s
                24-hour window, the configured approved template is used.
              </small>
            </label>
          </div>
        </section>
        <div className="settings-save">
          <span>
            {admin
              ? "Changes apply to the entire workspace."
              : "Workspace settings can be changed in the Admin view."}
          </span>
          <button
            className="btn primary"
            disabled={busy || !admin}
            type="submit"
          >
            <Save size={15} />
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
}

const WORKFLOW_INFO: [string, string][] = [
  ["Quotation expiry", "Draft or shared quotes past their validity date become Expired."],
  ["Invoice draft task", "An accepted quotation creates a high-priority task to raise the invoice."],
  ["Payment reminders", "Invoices unpaid after 7 and 15 days create a collection task and a WhatsApp reminder."],
  ["Deal close & commission", "A fully paid invoice closes the lead’s deal and computes partner commission from the builder agreement."],
  ["Loan document reminders", "Loan cases with missing documents create a task and ask the client for the missing list every 3 days."],
  ["First-response SLA", "A new lead with no response after 30 minutes creates an urgent task for its owner."],
  ["Cold-lead reactivation", "Leads silent for 7+ days get a weekly reactivation task."],
  ["Lead scoring", "Every open lead is scored 0-100 (Hot / Warm / Cold) with a recommended next step."],
  ["Weekly report", "A weekly owner brief of leads, collections, overdue work and payable commission."],
];
function WorkflowEngine({ admin }: { admin: boolean }) {
  const { data, act, busy } = useCRM();
  const log = data.operations.automationLog;
  const report = log.find((l) => l.rule === "weekly-report" && l.detail);
  const count = (rule: string) => log.filter((l) => l.rule === rule).length;
  const keyOf: Record<string, string> = {
    "Invoice draft task": "invoice-draft", "Payment reminders": "payment-reminder", "Deal close & commission": "deal-close",
    "Loan document reminders": "loan-documents", "First-response SLA": "first-response", "Cold-lead reactivation": "cold-lead", "Weekly report": "weekly-report",
  };
  return (
    <>
      <div className="section-label">
        <h2>Business workflow engine</h2>
        <span>Runs automatically every 10 minutes while the server is up, and daily through the cron job</span>
      </div>
      <section className="panel">
        <PanelHead title="Rules" subtitle="Every rule is idempotent: it acts once per record, so reruns never duplicate tasks or messages." />
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Rule</th><th>What it does</th><th>Recent actions</th></tr></thead>
            <tbody>
              {WORKFLOW_INFO.map(([name, text]) => (
                <tr key={name}><td><b>{name}</b></td><td>{text}</td><td>{keyOf[name] ? count(keyOf[name]) : "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {admin && (
          <div className="form-actions">
            <button className="btn primary" disabled={busy} onClick={() => act("workflow.run", {})}>Run all workflows now</button>
            <button className="btn secondary" disabled={busy} onClick={() => act("report.weekly", {})}>Generate weekly report</button>
          </div>
        )}
        {report && (
          <div className="ai-body">
            <p><b>Latest weekly report</b> · {new Date(report.createdAt).toLocaleDateString("en-IN")}</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{report.detail}</p>
          </div>
        )}
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>When</th><th>Rule</th><th>Detail</th><th>Status</th></tr></thead>
            <tbody>
              {log.filter((l) => l.rule !== "weekly-report").slice(0, 12).map((l) => (
                <tr key={l.id}><td>{new Date(l.createdAt).toLocaleString("en-IN")}</td><td>{l.rule}</td><td>{l.detail}</td><td>{l.status}</td></tr>
              ))}
              {log.length === 0 && <tr><td colSpan={4}>No automated actions yet. Use “Run all workflows now”.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
