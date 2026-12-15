"use client";
import {
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  EMPLOYMENTS,
  PROPERTY_TYPES,
  PURPOSES,
  csvList,
  docReadiness,
  fileSize,
  rateLabel,
} from "@/lib/loan-model";
import { dateLabel, money } from "@/lib/model";
import {
  ArrowRight,
  FileCheck2,
  FileText,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { useCRM } from "../context";
import { Modal } from "../ui";
import LoanCase from "./LoanCase";
import { LoanIntakeFields, loanFormData } from "./LoanIntake";
import { COMMODITIES, COLLATERALS, VERTICALS } from "@/lib/operations-model";
import { AdvisoryNote, FinanceStatus, LenderMark } from "./shared";

function FinanceIntakeDialog() {
  const { data, modal, open, close, act, busy } = useCRM();
  const [clientId, setClientId] = useState(String(modal?.clientId || "")),
    [error, setError] = useState("");
  const c = data.clients.find((c) => c.id === Number(clientId)),
    profile = data.finance.profiles.find(
      (p) => p.clientId === Number(clientId),
    );
  return (
    <Modal
      title={profile ? "Update loan intake" : "Start a home-loan case"}
      subtitle="A few financial details unlock explainable lender matches."
      onClose={close}
      wide
      className="finance-form-modal"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const f = Object.fromEntries(new FormData(e.currentTarget));
          const res = await act("loan.save", {
            clientId: Number(clientId),
            ...loanFormData(f),
          });
          if (res.ok)
            open({
              kind: "loanCase",
              clientId: Number(clientId),
              tab: "Lender matches",
            });
          else setError(res.message || "Could not save the intake.");
        }}
      >
        <div className="modal-body form-body">
          <fieldset disabled={busy || !data.permissions.manageLoans}>
            <label className="field">
              Client <em>*</em>
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
              >
                <option value="">Choose a client</option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.homeLoan ? " · Existing loan case" : ""}
                  </option>
                ))}
              </select>
            </label>
            {c ? (
              <LoanIntakeFields
                key={clientId}
                profile={profile}
                budget={c.budget}
                city={data.business.city}
              />
            ) : (
              <div className="loan-select-hint">
                <Landmark size={24} />
                <span>
                  Select a client to assess affordability, lender fit, and
                  document requirements.
                </span>
              </div>
            )}
          </fieldset>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn secondary" type="button" onClick={close}>
            Cancel
          </button>
          <button
            className="btn primary"
            type="submit"
            disabled={!c || busy || !data.permissions.manageLoans}
          >
            <Sparkles size={14} />
            Save & find lenders
          </button>
        </div>
      </form>
    </Modal>
  );
}
function LenderFormDialog() {
  const { data, modal, close, act, busy } = useCRM();
  const l = data.finance.lenders.find((l) => l.id === modal?.id);
  const [error, setError] = useState("");
  const number = (
    name: string,
    label: string,
    value: number,
    min: number,
    max: number,
    step = "1",
  ) => (
    <label className="field" key={name}>
      {label}
      <input
        type="number"
        name={name}
        defaultValue={value}
        required
        min={min}
        max={max}
        step={step}
      />
    </label>
  );
  const checks = (
    name: string,
    label: string,
    options: readonly string[],
    value: string,
  ) => (
    <div className="field policy-checkbox-field">
      <span>{label}</span>
      <div>
        {options.map((v) => (
          <label className="checkbox-label" key={v}>
            <input
              name={name}
              type="checkbox"
              value={v}
              defaultChecked={csvList(value).includes(v)}
            />
            {v}
          </label>
        ))}
      </div>
    </div>
  );
  return (
    <Modal
      title={l ? `Edit ${l.name} norms` : "Add bank or financer"}
      subtitle="These rules immediately drive client eligibility suggestions."
      onClose={close}
      wide
      className="finance-form-modal lender-form-modal"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const f = new FormData(e.currentTarget),
            v = Object.fromEntries(f);
          const res = await act("lender.save", {
            ...v,
            id: l?.id,
            active: v.active === "on",
            minAmount: Math.round(Number(v.minAmount) * 100000),
            maxAmount: Math.round(Number(v.maxAmount) * 100000),
            purposes: f.getAll("purposes").join(", "),
            employments: f.getAll("employments").join(", "),
            propertyTypes: f.getAll("propertyTypes").join(", "),
            requiredDocuments: f.getAll("requiredDocuments").join(", "),
          });
          if (res.ok) close();
          else setError(res.message || "Could not save policy.");
        }}
      >
        <div className="modal-body form-body">
          <fieldset disabled={busy || !data.permissions.manageLenders}>
            <div className="finance-form-section">
              <span>01</span>
              <div>
                <h3>Lending partner</h3>
                <p>The identity and indicative product terms.</p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field">
                Lender name
                <input
                  required
                  name="name"
                  maxLength={100}
                  defaultValue={l?.name}
                  placeholder="Bank or finance company"
                />
              </label>
              <label className="field">
                Lender type
                <select name="kind" defaultValue={l?.kind || "Bank"}>
                  {["Bank", "Housing finance", "NBFC", "Financer"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Loan product
                <input
                  name="product"
                  defaultValue={l?.product || "Home purchase loan"}
                  maxLength={120}
                />
              </label>
              {number(
                "turnaroundDays",
                "Indicative review time (days)",
                l?.turnaroundDays || 7,
                1,
                90,
              )}
              {number(
                "rate",
                "Indicative annual rate (%)",
                (l?.rateBps || 850) / 100,
                1,
                30,
                "0.01",
              )}
              {number(
                "fee",
                "Processing fee (%)",
                (l?.feeBps ?? 50) / 100,
                0,
                5,
                "0.01",
              )}
            </div>
            <div className="finance-form-section">
              <span>02</span>
              <div>
                <h3>Eligibility norms</h3>
                <p>Set the hard limits used by the matching engine.</p>
              </div>
            </div>
            <div className="form-grid">
              {number(
                "minCreditScore",
                "Minimum credit score",
                l?.minCreditScore || 700,
                300,
                900,
              )}
              {number(
                "minMonthlyIncome",
                "Minimum monthly net income (₹)",
                l?.minMonthlyIncome || 25000,
                1000,
                20000000,
              )}
              {number("maxFoir", "Maximum FOIR (%)", l?.maxFoir || 50, 10, 80)}
              {number("maxLtv", "Maximum LTV (%)", l?.maxLtv || 80, 10, 95)}
              {number(
                "minAge",
                "Minimum applicant age",
                l?.minAge || 21,
                18,
                60,
              )}
              {number(
                "maxAgeAtMaturity",
                "Maximum age at maturity",
                l?.maxAgeAtMaturity || 65,
                21,
                85,
              )}
              {number(
                "minEmploymentMonths",
                "Minimum work history (months)",
                l?.minEmploymentMonths ?? 12,
                0,
                120,
              )}
              {number(
                "maxTenureYears",
                "Maximum tenure (years)",
                l?.maxTenureYears || 30,
                1,
                35,
              )}
              {number(
                "minAmount",
                "Minimum loan (₹ lakh)",
                (l?.minAmount || 500000) / 100000,
                0.5,
                10000,
                "0.01",
              )}
              {number(
                "maxAmount",
                "Maximum loan (₹ lakh)",
                (l?.maxAmount || 50000000) / 100000,
                0.5,
                20000,
                "0.01",
              )}
            </div>
            <div className="lender-form-help">
              <ShieldCheck size={14} />
              <span>
                <b>FOIR</b> includes the proposed EMI and existing obligations,
                divided by combined net income. <b>LTV</b> limits the loan as a
                percentage of property value.
              </span>
            </div>
            {checks(
              "purposes",
              "Supported loan purposes",
              PURPOSES,
              l?.purposes || "Home purchase",
            )}
            {checks(
              "employments",
              "Accepted employment types",
              EMPLOYMENTS,
              l?.employments || "Salaried, Self-employed, Professional",
            )}
            {checks(
              "propertyTypes",
              "Accepted property types",
              PROPERTY_TYPES,
              l?.propertyTypes || "Apartment, Villa, Townhouse",
            )}
            <label className="field">
              Supported cities
              <input
                name="cities"
                defaultValue={l?.cities || "All cities"}
                maxLength={400}
              />
              <small>Comma-separated exact city names, or “All cities”.</small>
            </label>
            <div className="finance-form-section">
              <span>03</span>
              <div>
                <h3>Documents & coordination</h3>
                <p>Required files form each matched client’s checklist.</p>
              </div>
            </div>
            {checks(
              "requiredDocuments",
              "Required base documents",
              DOCUMENT_TYPES,
              l?.requiredDocuments ||
                "Identity proof, PAN card, Address proof, Bank statement, Property papers",
            )}
            <div className="form-grid">
              <label className="field">
                Relationship manager
                <input
                  name="contactName"
                  defaultValue={l?.contactName}
                  maxLength={100}
                  placeholder="Optional"
                />
              </label>
              <label className="field">
                Contact email
                <input
                  type="email"
                  name="contactEmail"
                  defaultValue={l?.contactEmail}
                  maxLength={200}
                  placeholder="Optional"
                />
              </label>
            </div>
            <label className="field">
              Internal policy notes
              <textarea
                name="notes"
                defaultValue={l?.notes}
                maxLength={2000}
                rows={3}
              />
            </label>
            <label className="checkbox-label">
              <input
                name="active"
                type="checkbox"
                defaultChecked={l?.active ?? true}
              />
              Include this lender in automatic matching
            </label>
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn secondary" onClick={close}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={busy || !data.permissions.manageLenders}
          >
            <Save size={14} />
            Save lender norms
          </button>
        </div>
      </form>
    </Modal>
  );
}
function UploadDocumentDialog() {
  const { data, modal, close, open, refresh, notify } = useCRM();
  const [clientId, setClientId] = useState(String(modal?.clientId || "")),
    [category, setCategory] = useState(modal?.category || "Identity proof"),
    [file, setFile] = useState<File | null>(null),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const c = data.clients.find((c) => c.id === Number(clientId));
  const send = async (form: HTMLFormElement, sample: boolean) => {
    setError("");
    setUploading(true);
    try {
      const f = new FormData(form);
      f.set("clientId", clientId);
      f.set("category", category);
      if (sample) f.set("sample", "true");
      else if (file) f.set("file", file);
      const res = await fetch("/api/vault", { method: "POST", body: f });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed.");
      notify(json.message);
      await refresh();
      if (modal?.clientId)
        open({
          kind: "loanCase",
          clientId: Number(clientId),
          tab: "Documents",
        });
      else close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not upload the file.");
    } finally {
      setUploading(false);
    }
  };
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <Modal
      title="Add a vault document"
      subtitle="PDF, JPG, or PNG · Maximum 5 MB per file"
      onClose={() => {
        if (!uploading) close();
      }}
    >
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          void send(e.currentTarget, false);
        }}
      >
        <div className="modal-body form-body">
          <fieldset disabled={uploading}>
            <div className="form-grid">
              <label className="field">
                Client
                <select
                  required
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    setFile(null);
                  }}
                >
                  <option value="">Choose a client</option>
                  {data.clients
                    .filter((c) => c.homeLoan)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                Document category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {DOCUMENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
            <div
              className={`vault-dropzone ${file ? "has-file" : ""} ${!data.finance.vaultReady ? "disabled" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (data.finance.vaultReady)
                  setFile(e.dataTransfer.files[0] || null);
              }}
            >
              <span>
                <Upload size={23} />
              </span>
              <b>{file ? file.name : "Drop a document here"}</b>
              <small>
                {file
                  ? fileSize(file.size)
                  : "or choose a PDF, JPG or PNG from your device"}
              </small>
              <input
                ref={ref}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                disabled={!data.finance.vaultReady}
                aria-label="Choose document file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                className="btn secondary mini-btn"
                disabled={!data.finance.vaultReady}
                onClick={() => ref.current?.click()}
              >
                {file ? "Change file" : "Browse files"}
              </button>
            </div>
            {!data.finance.vaultReady && (
              <div className="vault-upload-mode">
                <LockKeyhole size={16} />
                <span>
                  <b>
                    {data.finance.privateWorkspace
                      ? "Enable the encrypted vault"
                      : "Safe sample workspace"}
                  </b>
                  <p>
                    {data.finance.privateWorkspace
                      ? "Ask your administrator to set a 64-character hex CRM_VAULT_KEY on the server."
                      : "Real financial documents are blocked in the open demo. You can add a generated sample PDF to try the full review flow."}
                  </p>
                </span>
              </div>
            )}
            <label className="field">
              Expiry date <small>Optional</small>
              <input
                type="date"
                name="expiresAt"
                min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
              />
            </label>
            <label className="field">
              Document note
              <textarea
                name="note"
                rows={2}
                maxLength={1500}
                placeholder="Validity, missing pages, or context for the reviewer..."
              />
            </label>
            <div className="intake-security">
              <ShieldCheck size={13} />
              Files are visible only to authorized users in this client’s scope.
            </div>
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="btn secondary"
            disabled={uploading}
            onClick={close}
          >
            Cancel
          </button>
          {c?.demo && !data.finance.vaultReady ? (
            <button
              type="button"
              className="btn primary"
              disabled={uploading}
              onClick={() => formRef.current && send(formRef.current, true)}
            >
              {uploading ? (
                <LoaderCircle size={14} className="spin" />
              ) : (
                <Plus size={14} />
              )}
              Add sample PDF
            </button>
          ) : (
            <button
              type="submit"
              className="btn primary"
              disabled={uploading || !file || !c || !data.finance.vaultReady}
            >
              {uploading ? (
                <LoaderCircle size={14} className="spin" />
              ) : (
                <Upload size={14} />
              )}
              Upload & encrypt
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
function ReviewDocumentDialog() {
  const { data, modal, close, open, act, busy } = useCRM();
  const doc = data.finance.documents.find((d) => d.id === modal?.id);
  const [status, setStatus] = useState(doc?.status || "Pending review"),
    [note, setNote] = useState(doc?.note || ""),
    [confirm, setConfirm] = useState(false);
  if (!doc) return null;
  const client = data.clients.find((c) => c.id === doc.clientId);
  return (
    <Modal
      title="Document review"
      subtitle="Verification is an advisor review, not automated identity validation."
      onClose={close}
    >
      <div className="modal-body">
        <div className="review-doc-identity">
          <span className="file-type-icon pdf">
            <FileText size={23} />
            <small>{doc.mimeType === "application/pdf" ? "PDF" : "IMG"}</small>
          </span>
          <span>
            <b>{doc.name}</b>
            <small>
              {client?.name} · {doc.category} · {fileSize(doc.size)}
            </small>
          </span>
        </div>
        <div className="document-meta">
          <span>
            <small>Storage</small>
            <b>
              {doc.demo ? "Generated sample file" : "Encrypted in PostgreSQL"}
            </b>
          </span>
          <span>
            <small>Added</small>
            <b>{dateLabel(doc.createdAt)}</b>
          </span>
          <span>
            <small>Expiry</small>
            <b>{doc.expiresAt ? dateLabel(doc.expiresAt) : "Not specified"}</b>
          </span>
          <span>
            <small>Review status</small>
            <FinanceStatus value={doc.status} />
          </span>
        </div>
        <label className="field">
          Review outcome
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {DOCUMENT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="field review-note">
          Reviewer notes
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={1500}
            placeholder="Describe the correction needed, or record your verification checks."
          />
        </label>
        {confirm ? (
          <div className="delete-document-confirm">
            <b>Permanently delete this file?</b>
            <p>
              The encrypted contents will be removed. Its audit event remains.
            </p>
            <button
              className="btn danger mini-btn"
              disabled={busy}
              onClick={async () => {
                if ((await act("document.delete", { id: doc.id })).ok) close();
              }}
            >
              Yes, delete permanently
            </button>
            <button className="text-action" onClick={() => setConfirm(false)}>
              Keep document
            </button>
          </div>
        ) : (
          <button
            className="delete-document-link"
            onClick={() => setConfirm(true)}
          >
            <Trash2 size={12} />
            Delete document
          </button>
        )}
      </div>
      <div className="modal-footer">
        <button
          className="btn secondary"
          onClick={() =>
            open({ kind: "loanCase", clientId: doc.clientId, tab: "Documents" })
          }
        >
          Back to checklist
        </button>
        <button
          className="btn primary"
          disabled={busy || !data.permissions.reviewDocuments}
          onClick={async () => {
            if ((await act("document.review", { id: doc.id, status, note })).ok)
              open({
                kind: "loanCase",
                clientId: doc.clientId,
                tab: "Documents",
              });
          }}
        >
          <FileCheck2 size={14} />
          Save review
        </button>
      </div>
    </Modal>
  );
}
function ApplicationDialog() {
  const { data, modal, open, close, act, busy } = useCRM();
  const app = data.finance.applications.find((a) => a.id === modal?.id);
  const [error, setError] = useState("");
  if (!app) return null;
  const c = data.clients.find((c) => c.id === app.clientId),
    lender = data.finance.lenders.find((l) => l.id === app.lenderId),
    profile = data.finance.profiles.find((p) => p.clientId === app.clientId);
  if (!c || !lender) return null;
  const docs = docReadiness(
    profile,
    data.finance.documents.filter((d) => d.clientId === app.clientId),
    lender,
  );
  const transitions: Record<string, string[]> = {
    Draft: ["Documents pending", "Ready for submission", "Withdrawn"],
    "Documents pending": ["Draft", "Ready for submission", "Withdrawn"],
    "Ready for submission": [
      "Draft",
      "Documents pending",
      "Submitted",
      "Withdrawn",
    ],
    Submitted: ["Under review", "Declined", "Withdrawn"],
    "Under review": [
      "Documents pending",
      "Sanctioned",
      "Declined",
      "Withdrawn",
    ],
    Sanctioned: ["Disbursed", "Withdrawn"],
    Disbursed: [],
    Declined: ["Draft"],
    Withdrawn: ["Draft"],
  };
  return (
    <Modal
      title="Loan application"
      subtitle="Track work completed with your lender. This is not a bank submission portal."
      onClose={close}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          setError("");
          const r = await act("loan.application.update", {
            ...f,
            id: app.id,
            sanctionedAmount: Math.round(
              Number(f.sanctionedAmount || 0) * 100000,
            ),
          });
          if (r.ok)
            open({ kind: "loanCase", clientId: c.id, tab: "Applications" });
          else setError(r.message || "Could not update application.");
        }}
      >
        <div className="modal-body form-body">
          <div className="application-lender">
            <LenderMark lender={lender} size={43} />
            <span>
              <b>{lender.name}</b>
              <small>
                {c.name} · Local application #{app.id}
              </small>
            </span>
            <FinanceStatus value={app.status} />
          </div>
          <div className="application-snapshot">
            <span>
              <small>Requested amount</small>
              <b>{money(app.requestedAmount)}</b>
            </span>
            <span>
              <small>Rate snapshot</small>
              <b>{rateLabel(app.rateBps)}</b>
            </span>
            <span>
              <small>Tenure</small>
              <b>{app.tenureYears} years</b>
            </span>
          </div>
          <div
            className={`application-docs ${docs.complete ? "complete" : ""}`}
          >
            <FileCheck2 size={16} />
            <span>
              <b>
                {docs.verified} of {docs.total} document checks complete
              </b>
              <small>
                {docs.complete
                  ? "The document checklist is ready for lender verification."
                  : "All required documents must be verified before marking ready or submitted."}
              </small>
            </span>
            <button
              type="button"
              className="text-action"
              onClick={() =>
                open({ kind: "loanCase", clientId: c.id, tab: "Documents" })
              }
            >
              View <ArrowRight size={12} />
            </button>
          </div>
          <label className="field">
            Application stage
            <select name="status" defaultValue={app.status}>
              {[app.status, ...(transitions[app.status] || [])].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Lender reference number
            <input
              name="reference"
              defaultValue={app.reference}
              placeholder="Required from Submitted onward"
              maxLength={120}
            />
          </label>
          <label className="field">
            Sanctioned amount (₹ lakh)
            <input
              type="number"
              name="sanctionedAmount"
              defaultValue={
                app.sanctionedAmount ? app.sanctionedAmount / 100000 : ""
              }
              min="0"
              max={app.requestedAmount / 100000}
              step="0.01"
              placeholder="Required for Sanctioned or Disbursed"
            />
          </label>
          <label className="field">
            Application notes
            <textarea
              name="notes"
              defaultValue={app.notes}
              rows={3}
              maxLength={3000}
              placeholder="Lender feedback, submission date, or remaining conditions..."
            />
          </label>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <AdvisoryNote compact />
        </div>
        <div className="modal-footer">
          <button className="btn secondary" type="button" onClick={close}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={busy || !data.permissions.manageLoans}
          >
            <Save size={14} />
            Save application
          </button>
        </div>
      </form>
    </Modal>
  );
}
export default function FinanceDialogs() {
  const { modal } = useCRM();
  if (!modal) return null;
  if (modal.kind === "loanCase")
    return <LoanCase clientId={modal.clientId || 0} initialTab={modal.tab} />;
  if (modal.kind === "loanIntake") return <FinanceIntakeDialog />;
  if (modal.kind === "lenderEdit") return <LenderFormDialog />;
  if (modal.kind === "documentUpload") return <UploadDocumentDialog />;
  if (modal.kind === "documentReview") return <ReviewDocumentDialog />;
  if (modal.kind === "loanApplication") return <ApplicationDialog />;
  return null;
}
