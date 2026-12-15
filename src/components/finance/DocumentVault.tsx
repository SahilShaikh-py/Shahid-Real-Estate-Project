"use client";
import { docReadiness, fileSize, type LoanProfile } from "@/lib/loan-model";
import { relativeDay } from "@/lib/model";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FileClock,
  FileText,
  FolderLock,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { useCRM } from "../context";
import { Avatar } from "../ui";
import { Heading, SearchBox } from "../WorkPages";
import { FinanceEmpty, FinanceStatus } from "./shared";
export function DocumentChecklist({
  clientId,
  profile,
  lenderId,
}: {
  clientId: number;
  profile?: LoanProfile;
  lenderId?: number;
}) {
  const { data, open } = useCRM();
  const docs = data.finance.documents.filter((d) => d.clientId === clientId);
  const lender = data.finance.lenders.find((l) => l.id === lenderId);
  const ready = docReadiness(profile, docs, lender);
  return (
    <div className="document-checklist">
      <div className="doc-checklist-heading">
        <div>
          <h3>
            {ready.verified} of {ready.total} document checks complete
          </h3>
          <p>
            {lender
              ? `${lender.name}’s checklist`
              : "Base checklist plus employment-specific requirements"}
          </p>
        </div>
        <span className="checklist-percent">{ready.percent}%</span>
      </div>
      <div className="doc-readiness-track">
        <span style={{ width: `${ready.percent}%` }} />
      </div>
      <div className="doc-checklist-items">
        {ready.items.map((item) => {
          const expired =
            !!item.document?.expiresAt &&
            Date.parse(item.document.expiresAt) <= Date.now();
          return (
            <div
              className={`doc-check-item ${item.ready ? "complete" : ""}`}
              key={item.category}
            >
              <span className="doc-check-icon">
                {item.ready ? <Check size={13} /> : <FileText size={14} />}
              </span>
              <span>
                <b>{item.category}</b>
                <small>
                  {item.ready
                    ? "Verified and current"
                    : expired
                      ? "Expired — updated copy needed"
                      : item.document?.status === "Needs correction"
                        ? item.document.note || "Correction requested"
                        : item.document
                          ? "Uploaded · awaiting review"
                          : "Not uploaded yet"}
                </small>
              </span>
              {item.document && data.permissions.reviewDocuments ? (
                <button
                  className="text-action"
                  onClick={() =>
                    open({ kind: "documentReview", id: item.document!.id })
                  }
                >
                  {item.ready ? "View" : "Review"}
                  <ChevronRight size={12} />
                </button>
              ) : data.permissions.uploadDocuments && !item.ready ? (
                <button
                  className="text-action"
                  onClick={() =>
                    open({
                      kind: "documentUpload",
                      clientId,
                      category: item.category,
                    })
                  }
                >
                  {item.document ? "Replace" : "Upload"}
                  <Plus size={12} />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
export function DocumentTable({ clientId }: { clientId?: number }) {
  const { data, open, notify } = useCRM();
  const [tab, setTab] = useState("All documents"),
    [q, setQ] = useState(""),
    [client, setClient] = useState(""),
    [page, setPage] = useState(0);
  const base = data.finance.documents.filter(
    (d) => !clientId || d.clientId === clientId,
  );
  const docs = base.filter(
    (d) =>
      (!client || d.clientId === Number(client)) &&
      (tab === "All documents" ||
        (tab === "Awaiting review" && d.status === "Pending review") ||
        (tab === "Needs correction" && d.status === "Needs correction")) &&
      `${d.name} ${d.category} ${data.clients.find((c) => c.id === d.clientId)?.name}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const pageSize = clientId ? 8 : 10,
    pages = Math.max(1, Math.ceil(docs.length / pageSize)),
    safe = Math.min(page, pages - 1);
  const download = async (id: number, name: string) => {
    try {
      const res = await fetch(`/api/vault/${id}`);
      if (!res.ok) {
        const j = await res.json();
        notify(j.error || "Document download unavailable.");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify("Could not download this file. Please try again.");
    }
  };
  return (
    <section className="panel vault-file-panel">
      <div className="tabs">
        {["All documents", "Awaiting review", "Needs correction"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => {
              setTab(t);
              setPage(0);
            }}
          >
            {t}
            <small>
              {t === "All documents"
                ? base.length
                : base.filter(
                    (d) =>
                      d.status ===
                      (t === "Awaiting review"
                        ? "Pending review"
                        : "Needs correction"),
                  ).length}
            </small>
          </button>
        ))}
      </div>
      <div className="table-toolbar">
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(0);
          }}
          placeholder="Search file name, document type, or client..."
        />
        {!clientId && (
          <label className="select-wrap">
            <select
              aria-label="Filter vault by client"
              value={client}
              onChange={(e) => {
                setClient(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All clients</option>
              {data.clients
                .filter((c) => c.homeLoan)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      <div className="table-scroll">
        <table className="data-table vault-table">
          <thead>
            <tr>
              <th>Document</th>
              {!clientId && <th>Client</th>}
              <th>Status</th>
              <th>Added</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {docs.slice(safe * pageSize, (safe + 1) * pageSize).map((doc) => {
              const c = data.clients.find((c) => c.id === doc.clientId);
              const expired =
                !!doc.expiresAt && Date.parse(doc.expiresAt) < Date.now();
              return (
                <tr key={doc.id}>
                  <td>
                    <div className="vault-file-cell">
                      <span
                        className={`file-type-icon ${doc.mimeType === "application/pdf" ? "pdf" : "image"}`}
                      >
                        <FileText size={19} />
                        <small>
                          {doc.mimeType === "application/pdf" ? "PDF" : "IMG"}
                        </small>
                      </span>
                      <span>
                        <b>{doc.name}</b>
                        <small>
                          {doc.category} · {fileSize(doc.size)} ·{" "}
                          {doc.demo ? "Sample file" : "Encrypted"}
                        </small>
                      </span>
                    </div>
                  </td>
                  {!clientId && (
                    <td>
                      <button
                        className="owner-chip"
                        onClick={() =>
                          open({
                            kind: "loanCase",
                            clientId: doc.clientId,
                            tab: "Documents",
                          })
                        }
                      >
                        <Avatar
                          name={c?.name || "Client"}
                          color={c?.color}
                          size={24}
                        />
                        {c?.name}
                      </button>
                    </td>
                  )}
                  <td>
                    <FinanceStatus value={expired ? "Expired" : doc.status} />
                  </td>
                  <td className="muted nowrap">
                    {relativeDay(doc.createdAt, new Date(data.now))}
                  </td>
                  <td>
                    <div className="vault-file-actions">
                      <button
                        className="icon-btn outlined"
                        aria-label={`Download ${doc.name}`}
                        onClick={() => download(doc.id, doc.name)}
                      >
                        <ArrowDownToLine size={14} />
                      </button>
                      {data.permissions.reviewDocuments && (
                        <button
                          className="btn secondary mini-btn"
                          onClick={() =>
                            open({ kind: "documentReview", id: doc.id })
                          }
                        >
                          Review
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!docs.length && (
        <FinanceEmpty
          title="No documents in this view"
          text="Upload a supporting PDF or image, or adjust the search and review filters."
        />
      )}
      <div className="vault-table-foot">
        <span>
          <LockKeyhole size={12} />
          Scoped to your accessible client book
        </span>
        <span>
          {docs.length ? safe * pageSize + 1 : 0}–
          {Math.min((safe + 1) * pageSize, docs.length)} of {docs.length} files
        </span>
      </div>
      {pages > 1 && (
        <div className="pagination">
          <span>Files are private and access-logged.</span>
          <div>
            <button
              className="icon-btn outlined"
              aria-label="Previous document page"
              disabled={safe === 0}
              onClick={() => setPage(safe - 1)}
            >
              <ChevronLeft size={14} />
            </button>
            <span>
              {safe + 1} / {pages}
            </span>
            <button
              className="icon-btn outlined"
              aria-label="Next document page"
              disabled={safe >= pages - 1}
              onClick={() => setPage(safe + 1)}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
export default function DocumentVaultPage() {
  const { data, open, go } = useCRM();
  const docs = data.finance.documents,
    verified = docs.filter(
      (d) =>
        d.status === "Verified" &&
        (!d.expiresAt || Date.parse(d.expiresAt) > Date.now()),
    ).length;
  return (
    <div className="page-enter">
      <Heading
        title="Document vault"
        description="A controlled home for every client’s financing paperwork."
      >
        {data.permissions.uploadDocuments && (
          <button
            className="btn primary"
            onClick={() => open({ kind: "documentUpload" })}
          >
            <Upload size={15} />
            Add document
          </button>
        )}
      </Heading>
      <section className="vault-security-banner">
        <span className="vault-shield">
          <FolderLock size={30} strokeWidth={1.4} />
        </span>
        <div>
          <span className="finance-eyebrow">PRIVATE BY DESIGN</span>
          <h2>Every file, in the right hands.</h2>
          <p>
            {data.finance.vaultReady
              ? "AES-256-GCM encrypted storage · Authorized downloads · Review history"
              : "Explore with safe sample PDFs. Real uploads require private sign-in and a configured vault encryption key."}
          </p>
        </div>
        <span className={`vault-mode ${data.finance.vaultReady ? "live" : ""}`}>
          <ShieldCheck size={14} />
          {data.finance.vaultReady
            ? "Encrypted uploads enabled"
            : "Safe sample mode"}
        </span>
      </section>
      <div className="finance-kpis vault-kpis">
        {[
          {
            label: "Documents stored",
            value: docs.length,
            hint: `${new Set(docs.map((d) => d.clientId)).size} client vaults`,
            Icon: FileText,
            tint: "mint",
          },
          {
            label: "Verified & current",
            value: verified,
            hint: "Reviewed and within validity",
            Icon: FileCheck2,
            tint: "sky",
          },
          {
            label: "Awaiting review",
            value: docs.filter((d) => d.status === "Pending review").length,
            hint: "Ready for an authorized reviewer",
            Icon: FileClock,
            tint: "apricot",
          },
          {
            label: "Corrections requested",
            value: docs.filter((d) => d.status === "Needs correction").length,
            hint: "Help your clients complete the file",
            Icon: ShieldCheck,
            tint: "lilac",
          },
        ].map(({ label, value, hint, Icon, tint }) => (
          <div className="panel finance-kpi" key={label}>
            <span className={`stat-icon ${tint}`}>
              <Icon size={18} />
            </span>
            <div>
              <small>{label}</small>
              <b>{value}</b>
              <span>{hint}</span>
            </div>
          </div>
        ))}
      </div>
      <DocumentTable />
      <div className="vault-security-footer">
        <ShieldCheck size={15} />
        <p>
          Real documents are encrypted before storage and decrypted only after
          ownership and permission checks. Files are downloaded as attachments,
          never published as public URLs. Only permitted reviewers can verify or
          permanently delete a file.
        </p>
        {data.permissions.manageAccess && (
          <button className="text-action" onClick={() => go("Access control")}>
            Review access <ArrowRight size={12} />
          </button>
        )}
      </div>
    </div>
  );
}
