"use client";
import { useMemo, useState } from "react";
import { BarChart3, Building2, Download, Filter, Layers, UsersRound } from "lucide-react";
import { money } from "@/lib/model";
import { VERTICALS, formatVertical } from "@/lib/operations-model";
import { useCRM } from "../context";
import { Heading } from "../WorkPages";

type Row = (string | number)[];
const wonValue = (list: { status: string; grandTotal: number }[]) => list.filter((q) => ["Accepted", "Invoiced", "Paid"].includes(q.status)).reduce((n, q) => n + q.grandTotal, 0);
const TABS = [
  { id: "developer", label: "Developer-wise projects", Icon: Building2 },
  { id: "staff", label: "Staff-wise", Icon: UsersRound },
  { id: "funnel", label: "Funnel / pipeline", Icon: Filter },
  { id: "vertical", label: "Vertical-wise", Icon: Layers },
] as const;

function csv(name: string, head: string[], rows: Row[]) {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const blob = new Blob([[head, ...rows].map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
function Table({ head, rows, total }: { head: string[]; rows: Row[]; total?: Row }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr>{head.map((h, i) => <th key={h} style={i ? { textAlign: "right" } : undefined}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={head.length}>No data for this report yet.</td></tr>}
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={j ? { textAlign: "right" } : undefined}>{j === 0 ? <b>{c}</b> : c}</td>)}</tr>)}
          {total && rows.length > 0 && <tr>{total.map((c, j) => <td key={j} style={j ? { textAlign: "right" } : undefined}><b>{c}</b></td>)}</tr>}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportsPage() {
  const { data } = useCRM();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("developer");
  const quotes = data.operations.quotations;

  const report = useMemo(() => {
    // Developer-wise: inventory grouped by developer, with quotation traction and the agreed commission.
    const developers = new Map<string, typeof data.properties>();
    for (const p of data.properties) {
      const key = p.developer.trim() || "Unassigned developer";
      developers.set(key, [...(developers.get(key) || []), p]);
    }
    const developer: Row[] = [...developers].map(([name, props]) => {
      const ids = new Set(props.map((p) => p.id));
      const qs = quotes.filter((q) => q.propertyId && ids.has(q.propertyId));
      const agreement = data.operations.partnerAgreements.find((a) => a.developerName.toLowerCase() === name.toLowerCase() && a.status === "Active");
      return [name, props.length, props.filter((p) => p.available).length, money(props.reduce((n, p) => n + p.price, 0)), qs.length, money(wonValue(qs)), agreement ? `${(agreement.commissionBps / 100).toFixed(2)}%` : "—"];
    });
    // Staff-wise: workload and outcomes per team member.
    const staff: Row[] = data.members.filter((m) => m.active).map((m) => {
      const myLeads = data.leads.filter((l) => l.memberId === m.id);
      const myQuotes = quotes.filter((q) => q.createdById === m.id);
      const tasks = data.operations.tasks.filter((t) => t.assigneeId === m.id);
      return [m.name, m.role, data.clients.filter((c) => c.ownerId === m.id).length, myLeads.length, myLeads.filter((l) => l.stage === "Deal closed").length, myQuotes.length, tasks.filter((t) => t.status === "Completed").length + "/" + tasks.length];
    });
    // Funnel: every lead sits in exactly one stage, so stage counts are cumulative for conversion.
    const count = (s: string) => data.leads.filter((l) => l.stage === s).length;
    const stages = ["New", "Interested", "Site visit", "Deal closed"];
    const reached = stages.map((_, i) => stages.slice(i).reduce((n, s) => n + count(s), 0));
    const funnel = stages.map((s, i) => ({ stage: s, now: count(s), reached: reached[i], pct: reached[0] ? Math.round((reached[i] / reached[0]) * 100) : 0 }));
    // Vertical-wise: clients, financing and billing per business vertical.
    const vertical: Row[] = VERTICALS.map((v) => {
      const cs = data.clients.filter((c) => c.vertical === v);
      const ids = new Set(cs.map((c) => c.id));
      const profiles = data.finance.profiles.filter((p) => ids.has(p.clientId));
      const qs = quotes.filter((q) => ids.has(q.clientId));
      return [formatVertical(v) === "Real estate" ? "Real Estate" : formatVertical(v), cs.length, profiles.length, money(profiles.reduce((n, p) => n + p.requestedAmount, 0)), qs.length, money(wonValue(qs))];
    });
    return { developer, staff, funnel, vertical };
  }, [data, quotes]);

  const exports: Record<string, () => void> = {
    developer: () => csv("developer-wise-projects", ["Developer", "Projects", "Available", "Inventory value", "Quotations", "Won value", "Commission"], report.developer),
    staff: () => csv("staff-wise", ["Member", "Role", "Clients", "Leads", "Deals closed", "Quotations", "Tasks done"], report.staff),
    funnel: () => csv("funnel", ["Stage", "Currently in stage", "Reached stage or beyond", "% of leads"], report.funnel.map((f) => [f.stage, f.now, f.reached, f.pct])),
    vertical: () => csv("vertical-wise", ["Vertical", "Clients", "Loan cases", "Loan requested", "Quotations", "Won value"], report.vertical),
  };
  return (
    <div className="page-enter">
      <Heading title="Reports & analytics" description="Developer, staff, pipeline and vertical performance across the clients and leads you can access.">
        <button className="btn secondary" onClick={exports[tab]}><Download size={15} />Export CSV</button>
      </Heading>
      <section className="panel operations-table-panel">
        <div className="tabs">{TABS.map(({ id, label, Icon }) => <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}><Icon size={14} /> {label}</button>)}</div>
        {tab === "developer" && <Table head={["Developer", "Projects", "Available", "Inventory value", "Quotations", "Won value", "Commission"]} rows={report.developer} />}
        {tab === "staff" && <Table head={["Member", "Role", "Clients", "Leads", "Deals closed", "Quotations", "Tasks done"]} rows={report.staff} />}
        {tab === "vertical" && <Table head={["Vertical", "Clients", "Loan cases", "Loan requested", "Quotations", "Won value"]} rows={report.vertical} />}
        {tab === "funnel" && (
          <div className="modal-body">
            <p className="field-hint"><BarChart3 size={13} /> Sales funnel: leads that reached each stage or beyond, as a share of all leads. Sales value = accepted, invoiced and paid quotations: <b>{money(wonValue(quotes))}</b>.</p>
            {report.funnel.map((f) => (
              <div key={f.stage} style={{ margin: "12px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><b>{f.stage === "New" ? "Leads" : f.stage === "Deal closed" ? "Deal closed (sales)" : f.stage}</b><span>{f.reached} reached · {f.now} now · {f.pct}%</span></div>
                <div style={{ background: "var(--line, #e5e7eb)", borderRadius: 6, height: 10 }}><div style={{ width: `${f.pct}%`, height: 10, borderRadius: 6, background: "var(--accent, #4a8c6f)" }} /></div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
