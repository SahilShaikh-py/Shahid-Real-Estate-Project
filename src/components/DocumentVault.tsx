"use client";
import { useMemo, useState } from "react";
import {
  ArrowDownToLine, ArrowUpRight, BadgeCheck, Check, CheckCircle2, CircleSlash2,
  FileCheck2, FileClock, FileText, Files, Landmark, LockKeyhole, Search, ShieldCheck,
  Trash2, Upload, UserRound, X,
} from "lucide-react";
import { useCRM } from "./context";
import { Avatar, Empty, Modal } from "./ui";
import { Heading, SearchBox } from "./WorkPages";
import { dateLabel, relativeDay, timeLabel, type Client } from "@/lib/model";
import { documentProgress, LOAN_DOC_CHECKLIST } from "@/lib/loans";

const docTone = (status: string) => status === "Verified" ? "mint" : status === "Rejected" ? "apricot" : status === "Uploaded" ? "lilac" : "neutral";
export default function DocumentVaultPage() {
  const { data, open, notify } = useCRM();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [clientFilter, setClientFilter] = useState("All clients");
  const canView = data.permissions.viewDocuments;
  const canManage = data.permissions.manageLoans;
  const loanClients = data.clients.filter((c) => c.loanRequired);
  const docs = useMemo(() => data.loanDocuments.filter((d) => {
    const client = data.clients.find((c) => c.id === d.clientId);
    return (status === "All statuses" || d.status === status)
      && (clientFilter === "All clients" || String(d.clientId) === clientFilter)
      && `${d.name} ${d.category} ${d.fileName} ${client?.name}`.toLowerCase().includes(q.toLowerCase());
  }), [data.loanDocuments, data.clients, status, clientFilter, q]);
  const verified = data.loanDocuments.filter((d) => d.status === "Verified").length;
  const awaiting = data.loanDocuments.filter((d) => d.status === "Pending").length;
  const inReview = data.loanDocuments.filter((d) => d.status === "Uploaded").length;
  const completeClients = loanClients.filter((c) => documentProgress(data.loanDocuments.filter((d) => d.clientId === c.id)).pct === 100).length;
  if (!canView) return (
    <div className="page-enter"><Heading title="Document vault" description="Secure storage for client loan documentation."/><div className="panel"><Empty icon={LockKeyhole} title="Vault access required">Your role does not include viewing loan documents. Ask an administrator to update your access.</Empty></div></div>
  );
  const download = async (id: number, name: string) => {
    const res = await fetch(`/api/documents/${id}`);
    if (!res.ok) { const body = await res.json().catch(() => ({})); notify(body.error || "This document has no uploaded file yet."); return; }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Document downloaded from the secure vault");
  };
  return (
    <div className="page-enter">
      <Heading title="Document vault" description="Private, permission-scoped custody of every home-loan document.">
        <button className="btn secondary" onClick={() => open({ kind: "uploadDoc" })}><Upload size={15}/>Upload document</button>
      </Heading>
      <div className="vault-hero">
        <div className="vault-hero-icon"><ShieldCheck size={26}/></div>
        <div className="vault-hero-copy">
          <span className="hero-eyebrow"><i/>SECURE DOCUMENT CUSTODY</span>
          <h2>Everything the lender needs, in one verified vault.</h2>
          <p>Uploads are access-checked and tied to the client’s assigned book. Files download through an authenticated route — never a public URL.</p>
        </div>
        <div className="vault-hero-badges">
          <span><LockKeyhole size={13}/>Role-restricted</span>
          <span><CheckCircle2 size={13}/>Review workflow</span>
          <span><ShieldCheck size={13}/>No public links</span>
        </div>
      </div>
      <div className="client-kpis vault-kpis">
        {[
          { label: "Verified documents", value: verified, hint: "Ready for submission", Icon: FileCheck2, tint: "mint" },
          { label: "Awaiting review", value: inReview, hint: "Uploaded, not verified", Icon: FileClock, tint: "lilac" },
          { label: "Pending upload", value: awaiting, hint: "Client action required", Icon: Upload, tint: "apricot" },
          { label: "Complete files", value: `${completeClients}/${loanClients.length}`, hint: "All checks verified", Icon: BadgeCheck, tint: "sky" },
        ].map(({ label, value, hint, Icon, tint }) => (
          <div className="panel client-kpi" key={label}><span className={`large-icon ${tint}`}><Icon size={19}/></span><span><small>{label}</small><b>{value}</b><em>{hint}</em></span></div>
        ))}
      </div>
      <div className="vault-layout">
        <section className="panel">
          <div className="table-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search documents or clients..."/>
            <div className="filter-group">
              <label className="select-wrap"><select aria-label="Filter documents by status" value={status} onChange={(e) => setStatus(e.target.value)}>{["All statuses", "Verified", "Uploaded", "Pending", "Rejected"].map((s) => <option key={s}>{s}</option>)}</select></label>
              <label className="select-wrap"><select aria-label="Filter documents by client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}><option>All clients</option>{loanClients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table vault-table">
              <thead><tr><th>Document</th><th>Client</th><th>Category</th><th>Status</th><th>Uploaded</th><th>Actions</th></tr></thead>
              <tbody>{docs.map((d) => {
                const client = data.clients.find((c) => c.id === d.clientId);
                return (
                  <tr key={d.id}>
                    <td><div className="person-cell"><span className={`notice-icon ${docTone(d.status)}`}><FileText size={15}/></span><span><b>{d.name}</b><small>{d.fileName ? `${d.fileName} · ${(d.size / 1024).toFixed(0)} KB` : "No file uploaded"}</small></span></div></td>
                    <td><div className="owner-chip"><Avatar name={client?.name || "Client"} color={client?.color} size={22}/>{client?.name}</div></td>
                    <td><span className="soft-badge">{d.category}</span></td>
                    <td><span className={`status-pill ${d.status === "Verified" ? "enabled" : ""}`}>{d.status}</span></td>
                    <td className="muted nowrap">{d.updatedAt ? relativeDay(d.updatedAt, new Date(data.now)) : "—"}</td>
                    <td><div className="doc-actions">
                      {d.fileName ? <button className="icon-btn outlined" aria-label={`Download ${d.name}`} onClick={() => download(d.id, d.fileName)}><ArrowDownToLine size={13}/></button> : null}
                      {canManage && <button className="icon-btn outlined" aria-label={`Upload ${d.name}`} onClick={() => open({ kind: "uploadDoc", clientId: d.clientId, applicationId: d.applicationId ?? undefined, category: d.category, docName: d.name })}><Upload size={13}/></button>}
                      {canManage && d.status === "Uploaded" && <><button className="icon-btn outlined success" aria-label={`Verify ${d.name}`} onClick={() => open({ kind: "reviewDoc", id: d.id, status: "Verified" })}><Check size={13}/></button><button className="icon-btn outlined" aria-label={`Reject ${d.name}`} onClick={() => open({ kind: "reviewDoc", id: d.id, status: "Rejected" })}><X size={13}/></button></>}
                      {canManage && d.fileName && <button className="icon-btn outlined danger" aria-label={`Remove ${d.name}`} onClick={() => open({ kind: "deleteDoc", id: d.id })}><Trash2 size={13}/></button>}
                    </div></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {!docs.length && <Empty icon={Files} title="No documents in this view">Upload a client document or adjust the filters.</Empty>}
        </section>
        <aside className="vault-side">
          <section className="panel">
            <div className="panel-head"><div><h2>Client files</h2><p>Checklist completeness by client</p></div><Landmark size={17} color="#6f8b73"/></div>
            <div className="vault-client-list">
              {loanClients.slice(0, 8).map((c) => {
                const progress = documentProgress(data.loanDocuments.filter((d) => d.clientId === c.id));
                return <button key={c.id} onClick={() => open({ kind: "vaultClient", clientId: c.id })}><Avatar name={c.name} color={c.color} size={28}/><span><b>{c.name}</b><small>{progress.verified}/{progress.required} verified</small></span><span className="mini-progress"><i style={{ width: `${progress.pct}%` }}/></span><ArrowUpRight size={13}/></button>;
              })}
            </div>
          </section>
          <section className="panel trust-card"><ShieldCheck size={20}/><div><b>Handle documents responsibly</b><p>Store only what the lender requires, keep consent on file, and remove documents when no longer needed. Download access is logged by the host’s request logs; this demo does not issue public document URLs.</p></div></section>
        </aside>
      </div>
    </div>
  );
}

export function VaultClient({ clientId }: { clientId: number }) {
  const { data, close, open, act, busy } = useCRM();
  const client = data.clients.find((c) => c.id === clientId);
  if (!client) return null;
  const docs = data.loanDocuments.filter((d) => d.clientId === clientId);
  const progress = documentProgress(docs);
  const canManage = data.permissions.manageLoans;
  return (
    <Modal title="Client document vault" subtitle={`${client.name} · ${progress.verified} of ${progress.required} verified`} onClose={close} wide>
      <div className="modal-body">
        <div className="vault-progress"><div><span style={{ width: `${progress.pct}%` }}/></div><small>{progress.pct}% complete · {progress.pending} awaiting upload</small></div>
        <div className="detail-doc-list">{docs.map((d) => (
          <div className="detail-doc-row" key={d.id}>
            <span className={`notice-icon ${docTone(d.status)}`}><FileText size={15}/></span>
            <span><b>{d.name}</b><small>{d.category} · {d.fileName || "Awaiting upload"}{d.fileName ? ` · ${(d.size / 1024).toFixed(0)} KB` : ""}{d.verifiedAt ? ` · verified ${dateLabel(d.verifiedAt)}` : ""}</small></span>
            <span className={`status-pill ${d.status === "Verified" ? "enabled" : ""}`}>{d.status}</span>
            {d.fileName ? <button className="text-action" onClick={async () => { const res = await fetch(`/api/documents/${d.id}`); if (!res.ok) return; const url = URL.createObjectURL(await res.blob()); const a = document.createElement("a"); a.href = url; a.download = d.fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Download</button> : canManage ? <button className="text-action" onClick={() => open({ kind: "uploadDoc", clientId, category: d.category, docName: d.name })}>Upload</button> : null}
          </div>
        ))}
        {!docs.length && <Empty icon={Files} title="No checklist yet">Upload a first document to begin the vault.</Empty>}</div>
        <div className="form-tip"><ShieldCheck size={16}/>Only your role and assigned client scope can open these files. Each upload must be a PDF or image under 2.5 MB.</div>
      </div>
      <div className="modal-footer">{canManage && <button className="btn secondary" onClick={() => open({ kind: "uploadDoc", clientId })}><Upload size={14}/>Upload</button>}<button className="btn primary" onClick={() => open({ kind: "loanMatches", id: clientId })}><Landmark size={14}/>Lender matches</button></div>
    </Modal>
  );
}
