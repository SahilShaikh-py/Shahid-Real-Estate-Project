"use client";
import { useMemo, useState } from "react";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Banknote, Building2, Calculator, Check,
  CheckCircle2, ChevronDown, ClipboardCheck, FileCheck2, FileText, Filter, Landmark,
  Percent, Plus, Search, Settings2, ShieldCheck, Sparkles, TrendingUp, UserRound,
  Wallet, X, Zap,
} from "lucide-react";
import { useCRM } from "./context";
import { Avatar, Empty, Modal, SourceIcon } from "./ui";
import { Heading, SearchBox } from "./WorkPages";
import { money, relativeDay, dateLabel, type Lender, type LoanApplication, type Client } from "@/lib/model";
import {
  documentProgress, emiFor, formatRate, ltvCeiling, LOAN_EMPLOYMENT, LOAN_STATUSES,
  matchLenders, loanReadiness, ratePct, type Eligibility,
} from "@/lib/loans";

const statusClass = (status: string) =>
  status === "Sanctioned" || status === "Disbursed" ? "deal-closed"
  : status === "Rejected" || status === "Withdrawn" ? "new"
  : status === "Under review" || status === "Submitted" ? "site-visit" : "interested";

export default function HomeLoansPage() {
  const { data, open, act, busy, notify } = useCRM();
  const [tab, setTab] = useState("Matches");
  const [q, setQ] = useState("");
  const [lenderFilter, setLenderFilter] = useState("All lenders");
  const canLoans = data.permissions.manageLoans;
  const loanClients = data.clients.filter((c) => c.loanRequired);
  const eligibleCount = loanClients.filter((c) => matchLenders(data.lenders, c).some((m) => m.eligible)).length;
  const activeApps = data.loanApplications.filter((a) => ["Documents pending", "Submitted", "Under review"].includes(a.status));
  const sanctioned = data.loanApplications.filter((a) => ["Sanctioned", "Disbursed"].includes(a.status));
  const pendingDocs = data.loanDocuments.filter((d) => d.status !== "Verified" && d.status !== "Rejected").length;
  const searched = loanClients
    .filter((c) => `${c.name} ${c.location} ${c.employmentType}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => matchLenders(data.lenders, b).filter((r) => r.eligible).length - matchLenders(data.lenders, a).filter((r) => r.eligible).length);
  const apps = data.loanApplications.filter((a) => {
    const client = data.clients.find((c) => c.id === a.clientId);
    const lender = data.lenders.find((l) => l.id === a.lenderId);
    return `${client?.name} ${lender?.name} ${a.status}`.toLowerCase().includes(q.toLowerCase()) && (lenderFilter === "All lenders" || String(a.lenderId) === lenderFilter);
  });
  if (!canLoans) return (
    <div className="page-enter"><Heading title="Home loans" description="Lender eligibility and application tracking."/><div className="panel"><Empty icon={Landmark} title="Loan desk access required">Your role does not include loan applications. Ask an administrator to update your access.</Empty></div></div>
  );
  return (
    <div className="page-enter">
      <Heading title="Home loan desk" description="Match clients to lender norms, size eligibility, and track every application to sanction.">
        <button className="btn secondary" onClick={() => open({ kind: "loanIntake" })}><Calculator size={15}/>Loan inputs</button>
        <button className="btn primary" onClick={() => open({ kind: "newApplication" })}><Plus size={16}/>New application</button>
      </Heading>
      <div className="loan-hero">
        <div className="loan-hero-copy">
          <span className="hero-eyebrow"><i/>MORTGAGE AUTOPILOT</span>
          <h2>Right lender, right fit, first time.</h2>
          <p>Eligibility is scored against income, FOIR, CIBIL, age, LTV, employment, and property value. Add a property budget and down payment to see the full panel.</p>
          <div className="loan-hero-chips">
            <span><Landmark size={13}/>{data.lenders.filter((l) => l.active).length} active lenders</span>
            <span><ShieldCheck size={13}/>Scope-aware vault</span>
            <span><Sparkles size={13}/>Norm-based matching</span>
          </div>
        </div>
        <div className="loan-hero-stats">
          {[
            { label: "Loan-ready clients", value: eligibleCount, sub: `${loanClients.length} need finance` },
            { label: "Active applications", value: activeApps.length, sub: `${pendingDocs} docs to review` },
            { label: "Sanctioned value", value: money(sanctioned.reduce((n, a) => n + (a.sanctionedAmount || a.requestedAmount), 0)), sub: `${sanctioned.length} approved` },
          ].map((s) => <div key={s.label}><small>{s.label}</small><b>{s.value}</b><em>{s.sub}</em></div>)}
        </div>
      </div>
      <div className="loan-disclaimer"><ShieldCheck size={15}/><span><b>Illustrative lender norms.</b> Rates, fees, and eligibility rules in this workspace are sample data for demonstration, not an offer or financial advice. Confirm current policy directly with each bank or financer before advising a client.</span></div>
      <section className="panel loan-panel">
        <div className="tabs">
          {[["Matches", loanClients.length], ["Applications", data.loanApplications.length], ["Lender norms", data.lenders.length]].map(([label, n]) => (
            <button key={String(label)} className={tab === label ? "active" : ""} onClick={() => { setTab(String(label)); setQ(""); }}>{label}<small>{Number(n)}</small></button>
          ))}
        </div>
        {tab !== "Lender norms" && <div className="table-toolbar"><SearchBox value={q} onChange={setQ} placeholder={tab === "Matches" ? "Search loan-ready clients..." : "Search applications..."}/>{tab === "Applications" && <label className="select-wrap"><select aria-label="Filter applications by lender" value={lenderFilter} onChange={(e) => setLenderFilter(e.target.value)}><option>All lenders</option>{data.lenders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select><ChevronDown size={13}/></label>}</div>}
        {tab === "Matches" && <div className="loan-matches">
          {searched.map((client) => {
            const results = matchLenders(data.lenders, client);
            const eligible = results.filter((r) => r.eligible);
            const best = eligible[0];
            const progress = documentProgress(data.loanDocuments.filter((d) => d.clientId === client.id));
            return (
              <div className="loan-match-row" key={client.id}>
                <div className="loan-client">
                  <Avatar name={client.name} color={client.color} size={37}/>
                  <div><b>{client.name}</b><small>{client.employmentType} · CIBIL {client.creditScore} · age {client.age}</small></div>
                </div>
                <div className="loan-figures">
                  <span><small>Property budget</small><b>{money(client.budget)}</b></span>
                  <span><small>Down payment</small><b>{money(client.downPayment)}</b></span>
                  <span><small>Monthly income</small><b>{money(client.monthlyIncome + client.coApplicantIncome)}</b></span>
                </div>
                <div className="loan-fit">
                  {best ? <><span className="fit-score">{best.score}<small>/100</small></span><div><b>{best.lender.name} <em>{formatRate(best.rateBps)}</em></b><small>{eligible.length} eligible · up to {money(best.maxLoan)} · EMI {money(best.recommendedEmi)}</small></div></> : <><span className="fit-score low">0<small>/100</small></span><div><b>No lender match yet</b><small>{results[0]?.reasons[0] || "Add income and down-payment inputs."}</small></div></>}
                </div>
                <div className="loan-docs-mini"><div><span style={{ width: `${progress.pct}%` }}/></div><small>{progress.verified}/{progress.required} docs verified</small></div>
                <div className="loan-row-actions">
                  <button className="btn secondary mini-btn" onClick={() => open({ kind: "loanMatches", id: client.id })}>View matches <ArrowRight size={12}/></button>
                  <button className="icon-btn outlined" aria-label={`Edit loan inputs for ${client.name}`} onClick={() => open({ kind: "loanIntake", id: client.id })}><Settings2 size={14}/></button>
                </div>
              </div>
            );
          })}
          {!searched.length && <Empty icon={Landmark} title="No loan-ready clients in this view">Enable the home-loan option while adding a client, then add income and down-payment inputs.</Empty>}
        </div>}
        {tab === "Applications" && <div className="table-scroll">
          <table className="data-table loan-app-table">
            <thead><tr><th>Client</th><th>Lender</th><th>Amount</th><th>EMI · rate</th><th>Documents</th><th>Stage</th><th>Updated</th><th aria-label="Open"/></tr></thead>
            <tbody>{apps.map((a) => {
              const client = data.clients.find((c) => c.id === a.clientId);
              const lender = data.lenders.find((l) => l.id === a.lenderId);
              const progress = documentProgress(data.loanDocuments.filter((d) => d.clientId === a.clientId), a.id);
              return (
                <tr key={a.id} className="clickable" onClick={() => open({ kind: "loanDetail", id: a.id })} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && open({ kind: "loanDetail", id: a.id })}>
                  <td><div className="person-cell"><Avatar name={client?.name || "Client"} color={client?.color} size={30}/><span><b>{client?.name}</b><small>{a.employmentType} · CIBIL {a.creditScore}</small></span></div></td>
                  <td><div className="lender-cell"><span className="lender-logo" style={{ background: `${lender?.color}16`, color: lender?.color }}>{lender?.name.slice(0, 2).toUpperCase()}</span><span><b>{lender?.name}</b><small>{lender?.lenderType}</small></span></div></td>
                  <td><span className="amount-cell"><b>{money(a.requestedAmount)}</b><small>eligible {money(a.eligibleAmount)}</small></span></td>
                  <td><span className="amount-cell"><b>{money(a.emi)}</b><small>{formatRate(a.rateBps)} · {a.tenureMonths / 12} yrs</small></span></td>
                  <td><div className="doc-progress-cell"><div><span style={{ width: `${progress.pct}%` }}/></div><small>{progress.verified}/{progress.required} verified</small></div></td>
                  <td><span className={`stage ${statusClass(a.status)}`}><i/>{a.status}</span></td>
                  <td className="nowrap muted">{relativeDay(a.updatedAt, new Date(data.now))}</td>
                  <td><ArrowUpRight size={14} className="row-arrow"/></td>
                </tr>
              );
            })}</tbody>
          </table>
          {!apps.length && <Empty icon={FileText} title="No applications in this view">Start one from a client’s lender matches.</Empty>}
        </div>}
        {tab === "Lender norms" && <LenderNorms lenders={data.lenders} canEdit={data.permissions.manageBusiness} onAdd={() => open({ kind: "lenderNorm" })} onEdit={(id) => open({ kind: "lenderNorm", id })}/>}
      </section>
    </div>
  );
}

function LenderNorms({ lenders, canEdit, onAdd, onEdit }: { lenders: Lender[]; canEdit: boolean; onAdd: () => void; onEdit: (id: number) => void }) {
  return <div className="lender-norms">
    <div className="lender-norms-head">
      <div><b>Lender policy panel</b><span>Norms used by the eligibility engine. Actual sanction remains at the lender’s discretion.</span></div>
      {canEdit ? <button className="btn primary mini-btn" onClick={onAdd}><Plus size={13}/>Add lender</button> : <span className="status-pill">Admin editing</span>}
    </div>
    <div className="lender-grid">
      {lenders.map((l) => (
        <div className={`panel lender-card ${l.active ? "" : "inactive"}`} key={l.id}>
          <div className="lender-card-head">
            <span className="lender-logo lg" style={{ background: `${l.color}16`, color: l.color }}>{l.name.slice(0, 2).toUpperCase()}</span>
            <div><b>{l.name}</b><small>{l.lenderType} · {l.approvalDays}-day approval</small></div>
            <span className={`status-pill ${l.active ? "enabled" : ""}`}>{l.active ? "Active" : "Paused"}</span>
          </div>
          <div className="lender-rate"><b>{formatRate(l.rateBps)}<small> p.a.</small></b><span>{l.maxFoir}% FOIR · CIBIL {l.minCibil}+ · LTV {l.maxLtv}%</span></div>
          <div className="lender-specs">
            <span><Wallet size={12}/>Income ≥ {money(l.minMonthlyIncome)}</span>
            <span><Percent size={12}/>Fee {(l.processingFeeBps / 100).toFixed(2)}%</span>
            <span><Building2 size={12}/>Up to {money(l.maxLoanAmount)}</span>
            <span><UserRound size={12}/>{l.employmentTypes.split(",").join(" · ")}</span>
            <span><FileCheck2 size={12}/>{l.maxTenure / 12} yr max · age {l.maxAgeAtMaturity}</span>
            {l.nriAllowed && <span><BadgeCheck size={12}/>NRI accepted</span>}
          </div>
          {l.notes && <p className="lender-notes">{l.notes}</p>}
          {canEdit && <button className="text-action" onClick={() => onEdit(l.id)}><Settings2 size={12}/>Edit norms</button>}
        </div>
      ))}
    </div>
  </div>;
}

export function LoanMatches({ clientId }: { clientId: number }) {
  const { data, close, open, act, busy } = useCRM();
  const client = data.clients.find((c) => c.id === clientId);
  if (!client) return null;
  const results = matchLenders(data.lenders, client);
  const eligible = results.filter((r) => r.eligible);
  const applications = data.loanApplications.filter((a) => a.clientId === clientId);
  return (
    <Modal title="Lender matches" subtitle={`${client.name} · ${client.employmentType} · CIBIL ${client.creditScore}`} onClose={close} wide>
      <div className="modal-body">
        <div className="loan-summary-grid">
          <div><small>Property budget</small><b>{money(client.budget)}</b></div>
          <div><small>Down payment</small><b>{money(client.downPayment)}</b></div>
          <div><small>Monthly income</small><b>{money(client.monthlyIncome + client.coApplicantIncome)}</b></div>
          <div><small>Existing EMI</small><b>{money(client.existingEmi)}</b></div>
        </div>
        <div className="match-summary-note"><Sparkles size={15}/><span><b>{eligible.length} of {results.length} lenders match.</b> Scored on rate, headroom, CIBIL margin, fee, and approval speed. This is an indicative assessment, not a sanction.</span></div>
        <div className="lender-match-list">
          {results.map((result) => {
            const applied = applications.some((a) => a.lenderId === result.lender.id && !["Rejected", "Withdrawn"].includes(a.status));
            return (
              <div className={`lender-match ${result.eligible ? "" : "ineligible"}`} key={result.lender.id}>
                <div className="lender-match-head">
                  <span className="lender-logo" style={{ background: `${result.lender.color}16`, color: result.lender.color }}>{result.lender.name.slice(0, 2).toUpperCase()}</span>
                  <div><b>{result.lender.name}</b><small>{result.lender.lenderType} · approval in {result.lender.approvalDays} days</small></div>
                  {result.badges.map((b) => <span key={b} className="fit-badge">{b}</span>)}
                  <span className={`fit-score ${result.eligible ? "" : "low"}`}>{result.score}<small>/100</small></span>
                </div>
                {result.eligible ? <div className="lender-match-stats">
                  <span><small>Eligible up to</small><b>{money(result.maxLoan)}</b></span>
                  <span><small>Indicative EMI</small><b>{money(result.recommendedEmi)}</b></span>
                  <span><small>Interest rate</small><b>{formatRate(result.rateBps)}</b></span>
                  <span><small>Tenure</small><b>{result.tenure / 12} yrs</b></span>
                  <span><small>LTV · FOIR</small><b>{result.ltv}% · {result.foir}%</b></span>
                  <span><small>Processing fee</small><b>{money(result.processingFee)}</b></span>
                </div> : <div className="ineligible-reasons">{result.reasons.map((r) => <span key={r}><X size={12}/>{r}</span>)}</div>}
                {result.eligible && result.warnings.length > 0 && <div className="match-warnings">{result.warnings.map((w) => <span key={w}><Wallet size={12}/>{w}</span>)}</div>}
                <div className="lender-match-foot">
                  <small><ShieldCheck size={12}/>{result.eligible ? "Norms satisfied" : "Not currently eligible"} · final approval subject to lender verification</small>
                  {result.eligible && (applied ? <span className="status-pill enabled">Application started</span> : <button className="btn primary mini-btn" disabled={busy} onClick={() => open({ kind: "newApplication", id: client.id, lenderId: result.lender.id })}>Start application <ArrowRight size={12}/></button>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="modal-footer"><button className="btn secondary" onClick={() => open({ kind: "loanIntake", id: client.id })}><Settings2 size={13}/>Adjust inputs</button><button className="btn primary" onClick={() => open({ kind: "vaultClient", clientId: client.id })}><FileText size={14}/>Open vault</button></div>
    </Modal>
  );
}

export function LoanDetail({ id }: { id: number }) {
  const { data, close, open, act, busy } = useCRM();
  const [rejecting, setRejecting] = useState(false);
  const application = data.loanApplications.find((a) => a.id === id);
  if (!application) return null;
  const client = data.clients.find((c) => c.id === application.clientId);
  const lender = data.lenders.find((l) => l.id === application.lenderId);
  const documents = data.loanDocuments.filter((d) => d.clientId === application.clientId && d.applicationId === application.id);
  const progress = documentProgress(documents, application.id);
  return (
    <Modal title="Home-loan application" subtitle={`Application #${String(application.id).padStart(4, "0")} · ${lender?.name}`} onClose={close} wide>
      <div className="modal-body">
        <div className="loan-app-header">
          <div><span className="soft-badge">{application.status}</span><h3>{client?.name}</h3><p>{client?.phone} · {application.employmentType} · CIBIL {application.creditScore}</p></div>
          <div className="loan-app-amount"><small>Requested loan</small><b>{money(application.requestedAmount)}</b><em>{formatRate(application.rateBps)} · {application.tenureMonths / 12} yrs</em></div>
        </div>
        <div className="loan-summary-grid">
          <div><small>Indicative EMI</small><b>{money(application.emi)}</b></div>
          <div><small>Eligible up to</small><b>{money(application.eligibleAmount)}</b></div>
          <div><small>Down payment</small><b>{money(application.downPayment)}</b></div>
          <div><small>LTV · FOIR</small><b>{application.ltv}% · {application.foir}%</b></div>
        </div>
        <div className="profile-section-head"><h3>Document checklist</h3><small>{progress.verified} of {progress.required} verified</small></div>
        <div className="vault-progress"><div><span style={{ width: `${progress.pct}%` }}/></div><small>{progress.pct}% complete · {progress.pending} awaiting upload</small></div>
        <div className="detail-doc-list">
          {documents.map((d) => (
            <div className="detail-doc-row" key={d.id}>
              <span className={`notice-icon ${d.status === "Verified" ? "mint" : d.status === "Rejected" ? "apricot" : d.status === "Uploaded" ? "lilac" : "neutral"}`}><FileText size={15}/></span>
              <span><b>{d.name}</b><small>{d.category} · {d.fileName || "Awaiting upload"}{d.size ? ` · ${(d.size / 1024).toFixed(0)} KB` : ""}</small></span>
              <span className={`status-pill ${d.status === "Verified" ? "enabled" : ""}`}>{d.status}</span>
              <button className="text-action" onClick={() => open({ kind: "uploadDoc", clientId: application.clientId, applicationId: application.id, category: d.category, docName: d.name })}>Upload</button>
            </div>
          ))}
        </div>
        {application.notes && <div className="client-notes"><b>Application notes</b><p>{application.notes}</p></div>}
        {activeStage(application.status) && <div className="stage-control"><label className="field">Move application<select value={application.status} onChange={(e) => act("loan.update", { id: application.id, status: e.target.value })}>{LOAN_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="field">Sanctioned amount (₹ lakh)<input type="number" min="0" step="0.1" defaultValue={application.sanctionedAmount ? application.sanctionedAmount / 100000 : ""} onBlur={(e) => e.target.value && act("loan.update", { id: application.id, sanctionedAmount: Math.round(Number(e.target.value) * 100000) })}/></label>
          <label className="field">Notes<input defaultValue={application.notes} maxLength={2000} onBlur={(e) => e.target.value !== application.notes && act("loan.update", { id: application.id, notes: e.target.value })}/></label>
        </div>}
        {rejecting && <div className="confirm-box"><b>Mark application rejected?</b><p>Add a reason for the client record. The document vault remains available.</p><textarea rows={2} defaultValue={application.rejectedReason} onChange={(e) => { application.rejectedReason = e.target.value; }} placeholder="Reason for rejection"/><div><button className="btn danger mini-btn" disabled={busy} onClick={async () => { const r = await act("loan.update", { id: application.id, status: "Rejected", rejectedReason: application.rejectedReason }); if (r.ok) close(); }}>Confirm rejection</button><button className="text-action" onClick={() => setRejecting(false)}>Keep application</button></div></div>}
      </div>
      <div className="modal-footer">
        {activeStage(application.status) && <button className="btn secondary" onClick={() => setRejecting(true)}>Reject</button>}
        <button className="btn secondary" onClick={() => open({ kind: "vaultClient", clientId: application.clientId })}><FileText size={14}/>Document vault</button>
        <button className="btn primary" onClick={() => open({ kind: "loanMatches", id: application.clientId })}><Sparkles size={14}/>Alternative lenders</button>
      </div>
    </Modal>
  );
}
const activeStage = (s: string) => ["Documents pending", "Submitted", "Under review"].includes(s);

export function ClientLoanCard({ client }: { client: Client }) {
  const { data, open } = useCRM();
  if (!client.loanRequired) return data.permissions.manageLoans ? (
    <button className="loan-invite" onClick={() => open({ kind: "loanIntake", id: client.id })}>
      <span className="large-icon neutral"><Landmark size={16}/></span>
      <span><b>Add home-loan details</b><small>Income, credit, and down payment unlock lender matching.</small></span>
      <ArrowRight size={14}/>
    </button>
  ) : null;
  const matches = matchLenders(data.lenders, client);
  const eligible = matches.filter((m) => m.eligible);
  const best = eligible[0];
  const docs = data.loanDocuments.filter((d) => d.clientId === client.id);
  const progress = documentProgress(docs);
  const application = data.loanApplications.find((a) => a.clientId === client.id && !["Rejected", "Withdrawn"].includes(a.status));
  return (
    <div className="client-loan-card">
      <div className="client-loan-head"><span className="large-icon mint"><Landmark size={17}/></span><div><b>Home loan</b><small>{money(client.monthlyIncome + client.coApplicantIncome)}/mo · CIBIL {client.creditScore} · {client.employmentType}</small></div><span className={`status-pill ${application ? "enabled" : ""}`}>{application ? "Applied" : `${eligible.length} matches`}</span></div>
      <div className="client-loan-body">
        <div><small>Indicative eligibility</small><b>{best ? money(best.maxLoan) : "Add inputs"}</b></div>
        <div><small>Best rate</small><b>{best ? formatRate(best.rateBps) : "—"}</b></div>
        <div><small>Down payment</small><b>{money(client.downPayment)}</b></div>
      </div>
      <div className="vault-progress"><div><span style={{ width: `${progress.pct}%` }}/></div><small>{progress.verified}/{progress.required} loan documents verified</small></div>
      <div className="client-loan-actions">
        <button className="btn secondary mini-btn" onClick={() => open({ kind: "loanMatches", id: client.id })}><Sparkles size={12}/>Lender matches</button>
        <button className="btn secondary mini-btn" onClick={() => open({ kind: "vaultClient", clientId: client.id })}><FileText size={12}/>Documents</button>
      </div>
    </div>
  );
}
