"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Check, FileUp, Info, Landmark, LoaderCircle, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import { useCRM, type ActionResult } from "./context";
import { Modal } from "./ui";
import { money } from "@/lib/model";
import { emiFor, evaluateLender, formatRate, LOAN_DOC_CHECKLIST, LOAN_EMPLOYMENT, LENDER_TYPES, matchLenders } from "@/lib/loans";

type Fields = Record<string, FormDataEntryValue>;
function LoanForm({ title, subtitle, children, submit, onSave, wide = false }: { title: string; subtitle: string; children: ReactNode; submit: string; onSave: (f: Fields) => Promise<ActionResult>; wide?: boolean }) {
  const { close, busy } = useCRM();
  const [error, setError] = useState("");
  return <Modal title={title} subtitle={subtitle} onClose={close} wide={wide}>
    <form onSubmit={async (e) => {
      e.preventDefault(); setError("");
      const result = await onSave(Object.fromEntries(new FormData(e.currentTarget)));
      if (result.ok) close(); else setError(result.message || "Please check the details.");
    }}>
      <div className="modal-body form-body"><fieldset disabled={busy}>{children}</fieldset>{error && <p className="form-error" role="alert">{error}</p>}</div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={close}>Cancel</button><button type="submit" className="btn primary" disabled={busy}>{busy && <LoaderCircle size={14} className="spin"/>}{submit}</button></div>
    </form>
  </Modal>;
}

export function LoanIntakeDialog({ clientId }: { clientId?: number }) {
  const { data, act } = useCRM();
  const client = data.clients.find((c) => c.id === clientId);
  return <LoanForm title={client ? "Home-loan inputs" : "Loan readiness intake"} subtitle={client ? `Update financing inputs for ${client.name}.` : "Pick a client and capture their financing profile."} submit="Recalculate matches" wide
    onSave={(f) => act("loan.profile", {
      id: Number(f.clientId || clientId), budget: Math.round(Number(f.budget || 0) * 100000),
      monthlyIncome: Number(f.monthlyIncome || 0), coApplicantIncome: Number(f.coApplicantIncome || 0),
      existingEmi: Number(f.existingEmi || 0), employmentType: f.employmentType, creditScore: Number(f.creditScore || 750),
      downPayment: Math.round(Number(f.downPayment || 0) * 100000), age: Number(f.age || 32), loanTenure: Number(f.loanTenure || 240),
      nri: f.nri === "on", loanNotes: f.loanNotes, loanRequired: true,
    })}>
    <label className="field">Client <em>*</em><select name="clientId" defaultValue={String(clientId || "")} required><option value="" disabled>Select a client</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.location || "Area pending"}</option>)}</select></label>
    <div className="form-grid">
      <label className="field">Property budget (₹ lakh)<input name="budget" type="number" min="1" step="0.5" required defaultValue={client?.budget ? client.budget / 100000 : ""} placeholder="120"/></label>
      <label className="field">Down payment (₹ lakh)<input name="downPayment" type="number" min="0" step="0.5" defaultValue={client?.downPayment ? client.downPayment / 100000 : ""} placeholder="25"/></label>
      <label className="field">Applicant monthly income (₹)<input name="monthlyIncome" type="number" min="0" step="1000" required defaultValue={client?.monthlyIncome || ""} placeholder="120000"/></label>
      <label className="field">Co-applicant monthly income (₹)<input name="coApplicantIncome" type="number" min="0" step="1000" defaultValue={client?.coApplicantIncome || ""} placeholder="45000"/></label>
      <label className="field">Existing monthly EMIs (₹)<input name="existingEmi" type="number" min="0" step="500" defaultValue={client?.existingEmi || ""} placeholder="0"/></label>
      <label className="field">Employment type<select name="employmentType" defaultValue={client?.employmentType || "Salaried"}>{LOAN_EMPLOYMENT.map((e) => <option key={e}>{e}</option>)}</select></label>
      <label className="field">Credit score (CIBIL)<input name="creditScore" type="number" min="300" max="900" defaultValue={client?.creditScore || 750}/></label>
      <label className="field">Applicant age<input name="age" type="number" min="18" max="80" defaultValue={client?.age || 32}/></label>
      <label className="field">Preferred tenure<select name="loanTenure" defaultValue={String(client?.loanTenure || 240)}>{[120, 180, 240, 300, 360].map((m) => <option key={m} value={m}>{m / 12} years</option>)}</select></label>
      <label className="checkbox-label field" style={{ alignSelf: "end", paddingBottom: 8 }}><input type="checkbox" name="nri" defaultChecked={client?.nri}/><span>NRI applicant</span></label>
    </div>
    <label className="field">Financing notes<textarea name="loanNotes" rows={2} maxLength={1500} defaultValue={client?.loanNotes} placeholder="Co-applicant details, income documentation, or special circumstances..."/></label>
    <div className="form-tip"><Sparkles size={16}/>Inputs are scored against every active lender’s income, FOIR, CIBIL, LTV, age, tenure, and employment norms.</div>
  </LoanForm>;
}

export function NewApplicationDialog({ clientId, lenderId }: { clientId?: number; lenderId?: number }) {
  const { data, act, open } = useCRM();
  const loanClients = data.clients.filter((c) => c.loanRequired);
  const [selected, setSelected] = useState(String(clientId || ""));
  const [chosenLender, setChosenLender] = useState(String(lenderId || ""));
  const client = data.clients.find((c) => c.id === Number(selected));
  const results = useMemo(() => client ? matchLenders(data.lenders, client) : [], [client, data.lenders]);
  const eligible = results.filter((r) => r.eligible);
  const selectedResult = eligible.find((r) => r.lender.id === Number(chosenLender));
  const needed = client ? Math.max(0, client.budget - client.downPayment) : 0;
  const amount = selectedResult ? Math.min(selectedResult.maxLoan, needed || selectedResult.maxLoan) : 0;
  if (!loanClients.length) return <LoanForm title="Start a loan application" subtitle="No loan-ready clients yet." submit="Close" onSave={async () => ({ ok: true })}><div className="auto-empty"><Info size={16}/><span>Enable the home-loan option on a client and add income and down-payment inputs first.</span></div><button type="button" className="btn secondary" onClick={() => open({ kind: "loanIntake" })}>Add loan inputs</button></LoanForm>;
  return <LoanForm title="Start a loan application" subtitle="Only lenders whose current norms the client satisfies can be selected." submit="Create application" wide
    onSave={(f) => act("loan.apply", { clientId: Number(f.clientId), lenderId: Number(f.lenderId), requestedAmount: Math.round(Number(f.requestedAmount || 0) * 100000), notes: f.notes, propertyId: f.propertyId ? Number(f.propertyId) : null })}>
    <div className="form-grid">
      <label className="field">Loan-ready client<select name="clientId" required value={selected} onChange={(e) => { setSelected(e.target.value); setChosenLender(""); }}><option value="" disabled>Select a client</option>{loanClients.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.employmentType}</option>)}</select></label>
      <label className="field">Eligible lender<select name="lenderId" required value={chosenLender} onChange={(e) => setChosenLender(e.target.value)} disabled={!client}><option value="" disabled>{client ? eligible.length ? "Select a lender" : "No eligible lender yet" : "Select a client first"}</option>{eligible.map((r) => <option key={r.lender.id} value={r.lender.id}>{r.lender.name} · {formatRate(r.rateBps)} · up to {money(r.maxLoan)}</option>)}</select></label>
      <label className="field">Requested amount (₹ lakh)<input name="requestedAmount" type="number" min="1" step="0.5" required defaultValue={amount ? amount / 100000 : ""} key={amount}/></label>
      <label className="field">Property <small>Optional</small><select name="propertyId"><option value="">Not linked yet</option>{data.properties.filter((p) => p.available).map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.price)}</option>)}</select></label>
    </div>
    {selectedResult ? <div className="loan-summary-grid"><div><small>Eligible up to</small><b>{money(selectedResult.maxLoan)}</b></div><div><small>Indicative EMI</small><b>{money(emiFor(amount, selectedResult.rateBps, selectedResult.tenure))}</b></div><div><small>Rate</small><b>{formatRate(selectedResult.rateBps)}</b></div><div><small>Tenure</small><b>{selectedResult.tenure / 12} yrs</b></div></div> : client ? <div className="auto-empty"><Info size={16}/><span>{eligible.length ? "Choose a lender to size the application." : "No lender currently satisfies this client's inputs. Adjust the loan inputs or down payment."}</span></div> : null}
    <label className="field">Application notes<textarea name="notes" rows={2} maxLength={2000} placeholder="Expected possession, co-applicant, or lender coordination notes..."/></label>
    <div className="form-tip"><ShieldCheck size={16}/>Creating the application starts a document checklist and records the eligibility snapshot. A lender’s final sanction can differ.</div>
  </LoanForm>;
}

export function LenderNormDialog({ id }: { id?: number }) {
  const { data, act } = useCRM();
  const lender = data.lenders.find((l) => l.id === id);
  return <LoanForm title={lender ? `Edit ${lender.name} norms` : "Add a lender or financer"} subtitle="Norms are illustrative configuration for the eligibility engine." submit={lender ? "Save norms" : "Add lender"} wide
    onSave={(f) => act(lender ? "lender.update" : "lender.add", {
      id: lender?.id, name: f.name, lenderType: f.lenderType,
      minMonthlyIncome: Number(f.minMonthlyIncome || 0), maxFoir: Number(f.maxFoir || 50),
      minCibil: Number(f.minCibil || 700), maxAgeAtMaturity: Number(f.maxAgeAtMaturity || 65),
      maxTenure: Number(f.maxTenure || 360), rateBps: Math.round(Number(f.rateBps || 8.5) * 100),
      processingFeeBps: Math.round(Number(f.processingFeeBps || 0.5) * 100),
      maxLtv: Number(f.maxLtv || 85), minPropertyValue: Math.round(Number(f.minPropertyValue || 0) * 100000),
      maxLoanAmount: Math.round(Number(f.maxLoanAmount || 1000) * 100000),
      employmentTypes: ["Salaried", "Self-employed", "Business owner"].filter((e) => f[`employment_${e}`] === "on"),
      nriAllowed: f.nriAllowed === "on", approvalDays: Number(f.approvalDays || 10), active: f.active === "on", notes: f.notes,
    })}>
    <div className="form-grid">
      <label className="field">Lender name <em>*</em><input name="name" required maxLength={100} defaultValue={lender?.name} placeholder="e.g. HDFC Bank"/></label>
      <label className="field">Institution type<select name="lenderType" defaultValue={lender?.lenderType || "Bank"}>{LENDER_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="field">Annual interest rate (%)<input name="rateBps" type="number" min="5" max="20" step="0.05" required defaultValue={lender ? lender.rateBps / 100 : 8.5}/></label>
      <label className="field">Processing fee (%)<input name="processingFeeBps" type="number" min="0" max="10" step="0.05" defaultValue={lender ? lender.processingFeeBps / 100 : 0.5}/></label>
      <label className="field">Maximum FOIR (%)<input name="maxFoir" type="number" min="20" max="70" defaultValue={lender?.maxFoir || 50}/></label>
      <label className="field">Minimum CIBIL score<input name="minCibil" type="number" min="300" max="900" defaultValue={lender?.minCibil || 700}/></label>
      <label className="field">Minimum monthly income (₹)<input name="minMonthlyIncome" type="number" min="0" step="1000" defaultValue={lender?.minMonthlyIncome || 30000}/></label>
      <label className="field">Maximum LTV (%)<input name="maxLtv" type="number" min="40" max="95" defaultValue={lender?.maxLtv || 85}/></label>
      <label className="field">Minimum property value (₹ lakh)<input name="minPropertyValue" type="number" min="0" step="1" defaultValue={lender ? lender.minPropertyValue / 100000 : 15}/></label>
      <label className="field">Maximum loan (₹ lakh)<input name="maxLoanAmount" type="number" min="1" step="1" defaultValue={lender ? lender.maxLoanAmount / 100000 : 1000}/></label>
      <label className="field">Maximum tenure (months)<input name="maxTenure" type="number" min="60" max="480" step="12" defaultValue={lender?.maxTenure || 360}/></label>
      <label className="field">Maximum age at maturity<input name="maxAgeAtMaturity" type="number" min="45" max="80" defaultValue={lender?.maxAgeAtMaturity || 65}/></label>
      <label className="field">Approval timeline (days)<input name="approvalDays" type="number" min="1" max="60" defaultValue={lender?.approvalDays || 10}/></label>
    </div>
    <div className="field">Accepted employment
      <div className="check-row">{["Salaried", "Self-employed", "Business owner"].map((e) => <label key={e} className="checkbox-label"><input type="checkbox" name={`employment_${e}`} defaultChecked={(lender?.employmentTypes || "Salaried,Self-employed").includes(e)}/><span>{e}</span></label>)}</div>
    </div>
    <div className="check-row"><label className="checkbox-label"><input type="checkbox" name="nriAllowed" defaultChecked={lender?.nriAllowed}/><span>Accepts NRI applications</span></label><label className="checkbox-label"><input type="checkbox" name="active" defaultChecked={lender?.active ?? true}/><span>Active in matching</span></label></div>
    <label className="field">Policy notes<textarea name="notes" rows={2} maxLength={1000} defaultValue={lender?.notes} placeholder="Approved projects, customer segment, or documentation preferences..."/></label>
  </LoanForm>;
}

export function UploadDocDialog({ clientId, applicationId, category, docName }: { clientId?: number; applicationId?: number; category?: string; docName?: string }) {
  const { data, act, notify } = useCRM();
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const categories = [...new Set([...LOAN_DOC_CHECKLIST.map((d) => d.category), "Other"])];
  return <LoanForm title="Upload to document vault" subtitle="Files are access-checked and downloadable only through an authenticated route." submit="Upload securely"
    onSave={async (f) => {
      const file = (f.file as File | undefined);
      if (!file || !file.size) return { ok: false, message: "Choose a file to upload." };
      if (file.size > 2.5 * 1024 * 1024) return { ok: false, message: "Each document must be 2.5 MB or smaller." };
      const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"];
      if (!allowed.includes(file.type)) return { ok: false, message: "Use a PDF, JPEG, PNG, WebP, or plain-text file." };
      const data64 = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] || ""); r.onerror = () => reject(new Error("Could not read the file.")); r.readAsDataURL(file); });
      const result = await act("doc.upload", {
        clientId: Number(f.clientId), applicationId: f.applicationId ? Number(f.applicationId) : null,
        category: f.category, name: f.docName, fileName: file.name, mimeType: file.type, size: file.size, data: data64, notes: f.notes,
      });
      if (result.ok) notify("Document encrypted in the workspace vault");
      return result;
    }}>
    <label className="field">Client <em>*</em><select name="clientId" required defaultValue={String(clientId || "")}><option value="" disabled>Select a loan-ready client</option>{data.clients.filter((c) => c.loanRequired).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <div className="form-grid">
      <label className="field">Category<select name="category" defaultValue={category || "Identity"}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="field">Document name<input name="docName" required maxLength={140} defaultValue={docName} placeholder="e.g. PAN card"/></label>
      <label className="field">Link to application <small>Optional</small><select name="applicationId" defaultValue={String(applicationId || "")}><option value="">Client-level document</option>{data.loanApplications.map((a) => <option key={a.id} value={a.id}>#{a.id} · {data.lenders.find((l) => l.id === a.lenderId)?.name}</option>)}</select></label>
    </div>
    <label className="field">Choose file <em>*</em><input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp,text/plain" required onChange={(e) => setFileName(e.target.files?.[0]?.name || "")}/><small>PDF or image · maximum 2.5 MB. Files are stored inside PostgreSQL and never exposed as public URLs.</small></label>
    {fileName && <div className="upload-preview"><FileUp size={16}/><span>{fileName}</span></div>}
    <label className="field">Notes <small>Optional</small><input name="notes" maxLength={1000} placeholder="e.g. Latest bank statement"/></label>
    {error && <p className="form-error">{error}</p>}
    <div className="form-tip"><ShieldCheck size={16}/>Only roles with document-vault access and the client’s assigned advisor can open this file.</div>
  </LoanForm>;
}

export function ReviewDocDialog({ id, status }: { id: number; status: string }) {
  const { data, act } = useCRM();
  const document = data.loanDocuments.find((d) => d.id === id);
  const ownerName = document ? data.clients.find((c) => c.id === document.clientId)?.name : "";
  return <LoanForm title={status === "Verified" ? "Verify document" : "Reject document"} subtitle={document ? `${document.name} · ${ownerName}` : "Document review"} submit={status === "Verified" ? "Mark verified" : "Mark rejected"}
    onSave={(f) => act("doc.review", { id, status, notes: f.notes })}>
    {document?.fileName && <div className="upload-preview"><Check size={16}/><span>{document.fileName} · {(document.size / 1024).toFixed(0)} KB</span></div>}
    <label className="field">Review note <small>Optional</small><textarea name="notes" rows={3} maxLength={1000} defaultValue={document?.notes} placeholder={status === "Verified" ? "Checked against the latest statement." : "Describe what needs to be corrected."}/></label>
    <div className="form-tip"><Info size={16}/>Verification confirms the file was checked by an advisor. It does not represent lender approval.</div>
  </LoanForm>;
}

export function DeleteDocDialog({ id }: { id: number }) {
  const { data, act, busy } = useCRM();
  const document = data.loanDocuments.find((d) => d.id === id);
  const { close } = useCRM();
  return <Modal title="Remove document" onClose={close}>
    <div className="modal-body">
      <div className="confirm-box"><b>{document?.name}</b><p>This clears the uploaded file and returns the checklist item to Pending. The action is recorded in the audit log.</p></div>
    </div>
    <div className="modal-footer"><button className="btn secondary" onClick={close}>Keep document</button><button className="btn danger" disabled={busy} onClick={async () => { if ((await act("doc.delete", { id })).ok) close(); }}>Remove file</button></div>
  </Modal>;
}
