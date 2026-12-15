"use client";
import { useState } from "react";
import { BadgeCheck, FileText, IndianRupee, Plus, ReceiptText, Wallet } from "lucide-react";
import { dateLabel, money } from "@/lib/model";
import { RECEIPT_METHODS } from "@/lib/operations-model";
import { useCRM } from "../context";
import { Modal } from "../ui";
import { Heading, SearchBox } from "../WorkPages";

/** Shared lookups for the Operations desk: quotations, invoices and receipts all live on the quotation record. */
function useBilling() {
  const { data } = useCRM();
  const quotes = data.operations.quotations;
  const receipts = data.operations.receipts;
  const paidOf = (id: number) => receipts.filter((r) => r.quotationId === id).reduce((n, r) => n + r.amount, 0);
  const clientName = (id: number) => data.clients.find((c) => c.id === id)?.name || "Client";
  return { data, quotes, receipts, paidOf, clientName };
}
const Kpis = ({ items }: { items: { label: string; value: string; hint: string; Icon: typeof Wallet; tint: string }[] }) => (
  <div className="finance-kpis">
    {items.map(({ label, value, hint, Icon, tint }) => (
      <div className="panel finance-kpi" key={label}>
        <span className={`stat-icon ${tint}`}><Icon size={18} /></span>
        <div><small>{label}</small><b>{value}</b><span>{hint}</span></div>
      </div>
    ))}
  </div>
);
const Empty = ({ text }: { text: string }) => (
  <div className="finance-empty"><span><FileText size={25} /></span><h3>Nothing here yet</h3><p>{text}</p></div>
);

export function InvoicingPage() {
  const { data, quotes, paidOf, clientName } = useBilling();
  const { act, busy } = useCRM();
  const [q, setQ] = useState("");
  const [receiptFor, setReceiptFor] = useState<number | null>(null);
  const can = data.permissions.manageInvoicing;
  const ready = quotes.filter((x) => x.status === "Shared" || x.status === "Accepted");
  const invoices = quotes.filter((x) => x.status === "Invoiced" || x.status === "Paid");
  const match = (x: (typeof quotes)[number]) => `${x.reference} ${x.invoiceNumber} ${clientName(x.clientId)}`.toLowerCase().includes(q.toLowerCase());
  const billed = invoices.reduce((n, x) => n + x.grandTotal, 0);
  const collected = invoices.reduce((n, x) => n + paidOf(x.id), 0);
  return (
    <div className="page-enter">
      <Heading title="Invoicing" description="Turn accepted quotations into invoices for clients and developers, then collect against them.">
        <SearchBox value={q} onChange={setQ} placeholder="Search invoice, quotation or client..." />
      </Heading>
      <Kpis items={[
        { label: "Invoices raised", value: String(invoices.length), hint: "Issued and paid", Icon: ReceiptText, tint: "mint" },
        { label: "Billed value", value: money(billed), hint: "Incl. GST", Icon: IndianRupee, tint: "lilac" },
        { label: "Collected", value: money(collected), hint: "Against receipts", Icon: BadgeCheck, tint: "sky" },
        { label: "Outstanding", value: money(billed - collected), hint: "Yet to be received", Icon: Wallet, tint: "apricot" },
      ]} />
      <section className="panel operations-table-panel">
        <div className="table-toolbar"><div><h2 className="operations-panel-title">Ready to invoice</h2><p>Shared or accepted quotations</p></div><span className="soft-badge">{ready.filter(match).length}</span></div>
        {ready.filter(match).length === 0 ? <Empty text="Share or accept a quotation to invoice it." /> : (
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Quotation</th><th>Client</th><th>Amount</th><th>Status</th><th /></tr></thead><tbody>
            {ready.filter(match).map((x) => (
              <tr key={x.id}><td><b>{x.reference}</b></td><td>{clientName(x.clientId)}</td><td>{money(x.grandTotal)}</td><td>{x.status}</td>
                <td>{can && <button className="btn primary mini-btn" disabled={busy} onClick={() => act("invoice.create", { id: x.id })}>Generate invoice</button>}</td></tr>
            ))}
          </tbody></table></div>
        )}
      </section>
      <section className="panel operations-table-panel">
        <div className="table-toolbar"><div><h2 className="operations-panel-title">Invoices</h2><p>Balance updates as receipts are recorded</p></div><span className="soft-badge">{invoices.filter(match).length}</span></div>
        {invoices.filter(match).length === 0 ? <Empty text="No invoices have been generated." /> : (
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Invoice</th><th>Client</th><th>Total</th><th>Received</th><th>Balance</th><th>Status</th><th /></tr></thead><tbody>
            {invoices.filter(match).map((x) => {
              const paid = paidOf(x.id);
              return (
                <tr key={x.id}><td><b>{x.invoiceNumber}</b><br /><small>{x.reference}</small></td><td>{clientName(x.clientId)}</td><td>{money(x.grandTotal)}</td><td>{money(paid)}</td><td>{money(x.grandTotal - paid)}</td><td>{x.status}</td>
                  <td>{can && x.status === "Invoiced" && <button className="btn secondary mini-btn" onClick={() => setReceiptFor(x.id)}><Plus size={13} />Receipt</button>}</td></tr>
              );
            })}
          </tbody></table></div>
        )}
      </section>
      {receiptFor !== null && <ReceiptModal invoiceId={receiptFor} onClose={() => setReceiptFor(null)} />}
    </div>
  );
}

export function MastersPage() {
  const { data, quotes, clientName } = useBilling();
  const { act, busy } = useCRM();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("All");
  const [editing, setEditing] = useState<number | null>(null);
  const can = data.permissions.manageBilling;
  const kind = (s: string) => (s === "Invoiced" || s === "Paid" ? "Invoice" : "Quotation");
  const rows = quotes.filter((x) => (tab === "All" || kind(x.status) === tab) && `${x.reference} ${x.invoiceNumber} ${clientName(x.clientId)}`.toLowerCase().includes(q.toLowerCase()));
  const editQuote = quotes.find((x) => x.id === editing);
  return (
    <div className="page-enter">
      <Heading title="Masters" description="Every generated quotation and invoice in one register. Accept, modify or cancel from here.">
        <SearchBox value={q} onChange={setQ} placeholder="Search reference, invoice or client..." />
      </Heading>
      <section className="panel operations-table-panel">
        <div className="tabs">{["All", "Quotation", "Invoice"].map((t) => <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}<small>{t === "All" ? quotes.length : quotes.filter((x) => kind(x.status) === t).length}</small></button>)}</div>
        {rows.length === 0 ? <Empty text="No quotations or invoices match." /> : (
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Type</th><th>Reference</th><th>Client</th><th>Total</th><th>Created</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            {rows.map((x) => {
              const open = x.status === "Draft" || x.status === "Shared";
              const cancellable = !["Invoiced", "Paid", "Cancelled", "Expired"].includes(x.status);
              return (
                <tr key={x.id}><td>{kind(x.status)}</td><td><b>{x.invoiceNumber || x.reference}</b>{x.invoiceNumber && <><br /><small>{x.reference}</small></>}</td><td>{clientName(x.clientId)}</td><td>{money(x.grandTotal)}</td><td>{dateLabel(x.createdAt)}</td><td>{x.status}</td>
                  <td>{can && <div className="row-actions">
                    {open && <button className="btn secondary mini-btn" disabled={busy} onClick={() => act("quotation.status", { id: x.id, status: "Accepted" })}>Accept</button>}
                    {open && <button className="btn secondary mini-btn" disabled={busy} onClick={() => setEditing(x.id)}>Modify</button>}
                    {cancellable && <button className="btn secondary mini-btn" disabled={busy} onClick={() => act("quotation.status", { id: x.id, status: "Cancelled" })}>Cancel</button>}
                  </div>}</td></tr>
              );
            })}
          </tbody></table></div>
        )}
      </section>
      {editQuote && <ModifyModal id={editQuote.id} note={editQuote.note} validUntil={editQuote.validUntil} title={editQuote.reference} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ModifyModal({ id, note, validUntil, title, onClose }: { id: number; note: string; validUntil: string | null; title: string; onClose: () => void }) {
  const { act, busy } = useCRM();
  const [form, setForm] = useState({ note, validUntil: validUntil ? validUntil.slice(0, 10) : "" });
  const [error, setError] = useState("");
  return (
    <Modal title={`Modify ${title}`} subtitle="Update the validity and client-facing note." onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); const r = await act("quotation.modify", { id, ...form }); if (r.ok) onClose(); else setError(r.message || "Could not update."); }}>
        <div className="modal-body form-body">
          <label className="field">Valid until<input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} /></label>
          <label className="field">Note<textarea rows={3} maxLength={2000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          {error && <p role="alert" className="form-error">{error}</p>}
        </div>
        <div className="modal-footer"><button type="button" className="btn secondary" onClick={onClose}>Close</button><button className="btn primary" disabled={busy}>Save changes</button></div>
      </form>
    </Modal>
  );
}

function ReceiptModal({ invoiceId, onClose }: { invoiceId?: number; onClose: () => void }) {
  const { quotes, paidOf, clientName } = useBilling();
  const { act, busy } = useCRM();
  const open = quotes.filter((x) => x.status === "Invoiced");
  const [id, setId] = useState(String(invoiceId ?? ""));
  const quote = open.find((x) => x.id === Number(id));
  const balance = quote ? quote.grandTotal - paidOf(quote.id) : 0;
  const [form, setForm] = useState({ amount: "", method: "Bank transfer", reference: "", note: "" });
  const [error, setError] = useState("");
  return (
    <Modal title="Record a receipt" subtitle="Receipts reduce the invoice balance and close it when fully paid." onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault(); setError("");
        if (!quote) return setError("Choose an invoice.");
        if (!Number(form.amount)) return setError("Enter the amount received.");
        const r = await act("receipt.create", { quotationId: quote.id, ...form, amount: Number(form.amount) });
        if (r.ok) onClose(); else setError(r.message || "Could not record the receipt.");
      }}>
        <div className="modal-body form-body">
          <label className="field">Invoice<select value={id} onChange={(e) => setId(e.target.value)}><option value="">Choose an invoice</option>{open.map((x) => <option key={x.id} value={x.id}>{x.invoiceNumber} · {clientName(x.clientId)}</option>)}</select></label>
          {quote && <p className="field-hint">Outstanding balance: <b>{money(balance)}</b></p>}
          <div className="form-grid">
            <label className="field">Amount received (₹)<input type="number" min={1} max={balance || undefined} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
            <label className="field">Mode<select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>{RECEIPT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
          </div>
          <label className="field">Reference / UTR / cheque no.<input maxLength={120} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></label>
          <label className="field">Note<input maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          {error && <p role="alert" className="form-error">{error}</p>}
        </div>
        <div className="modal-footer"><button type="button" className="btn secondary" onClick={onClose}>Close</button><button className="btn primary" disabled={busy}>Issue receipt</button></div>
      </form>
    </Modal>
  );
}

export function ReceiptsPage() {
  const { data, quotes, receipts, clientName } = useBilling();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const rows = receipts.filter((r) => {
    const quote = quotes.find((x) => x.id === r.quotationId);
    return `${r.receiptNumber} ${r.reference} ${quote?.invoiceNumber} ${clientName(r.clientId)}`.toLowerCase().includes(q.toLowerCase());
  });
  return (
    <div className="page-enter">
      <Heading title="Receipts" description="Track and issue payment receipts against invoices.">
        <SearchBox value={q} onChange={setQ} placeholder="Search receipt, invoice or client..." />
        {data.permissions.manageInvoicing && <button className="btn primary" onClick={() => setOpen(true)}><Plus size={16} />Record receipt</button>}
      </Heading>
      <Kpis items={[
        { label: "Receipts issued", value: String(receipts.length), hint: "All time", Icon: ReceiptText, tint: "mint" },
        { label: "Total received", value: money(receipts.reduce((n, r) => n + r.amount, 0)), hint: "Across all invoices", Icon: Wallet, tint: "sky" },
      ]} />
      <section className="panel operations-table-panel">
        {rows.length === 0 ? <Empty text="Receipts appear here once payments are recorded against an invoice." /> : (
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Receipt</th><th>Invoice</th><th>Client</th><th>Amount</th><th>Mode</th><th>Reference</th><th>Date</th></tr></thead><tbody>
            {rows.map((r) => <tr key={r.id}><td><b>{r.receiptNumber}</b></td><td>{quotes.find((x) => x.id === r.quotationId)?.invoiceNumber || "—"}</td><td>{clientName(r.clientId)}</td><td>{money(r.amount)}</td><td>{r.method}</td><td>{r.reference || "—"}</td><td>{dateLabel(r.receivedAt)}</td></tr>)}
          </tbody></table></div>
        )}
      </section>
      {open && <ReceiptModal onClose={() => setOpen(false)} />}
    </div>
  );
}
