"use client";
import {
  DAY,
  SOURCES,
  SOURCE_COLORS,
  periodStart,
  money,
  relativeDay,
  timeLabel,
  type Lead,
} from "@/lib/model";
import {
  ArrowDownRight,
  ArrowRight,
  Check,
  ArrowUpRight,
  CalendarCheck2,
  CalendarDays,
  ChevronDown,
  Clock3,
  Handshake,
  Landmark,
  MapPin,
  MoreHorizontal,
  Plus,
  Target,
  UsersRound,
  Zap,
} from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useCRM } from "./context";
import {
  Avatar,
  Empty,
  Modal,
  PanelHead,
  Select,
  Source,
  Stage,
  downloadCSV,
} from "./ui";

function curve(points: number[][]) {
  if (!points.length) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const before = points[Math.max(0, i - 1)],
      a = points[i],
      b = points[i + 1],
      after = points[Math.min(points.length - 1, i + 2)];
    d += ` C ${a[0] + (b[0] - before[0]) / 6} ${a[1] + (b[1] - before[1]) / 6}, ${b[0] - (after[0] - a[0]) / 6} ${b[1] - (after[1] - a[1]) / 6}, ${b[0]} ${b[1]}`;
  }
  return d;
}
function Spark({ index, color }: { index: number; color: string }) {
  const id = useId().replaceAll(":", "");
  const values = [
    [32, 28, 31, 21, 23, 13, 15, 7, 10, 3],
    [34, 27, 30, 18, 22, 13, 16, 6, 11, 3],
    [33, 32, 24, 29, 19, 22, 14, 17, 7, 6],
    [34, 26, 29, 19, 21, 13, 15, 7, 10, 2],
  ][index];
  const d = curve(values.map((y, i) => [i * 9, y]));
  return (
    <svg className="sparkline" viewBox="0 0 82 42" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".21" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L 81 42 L 0 42Z`} fill={`url(#${id})`} />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
function LeadChart() {
  const { data } = useCRM();
  const [range, setRange] = useState("Last 6 months");
  const [hover, setHover] = useState<number | null>(null);
  const chart = useMemo(() => {
    const now = new Date(data.now);
    const list: {
      label: string;
      axis: string;
      total: number;
      qualified: number;
    }[] = [];
    if (range === "Last 6 months") {
      for (let n = 5; n >= 0; n--) {
        const start = new Date(now.getFullYear(), now.getMonth() - n, 1);
        const end =
          n === 0
            ? new Date(+now + 1)
            : new Date(start.getFullYear(), start.getMonth() + 1, 1);
        const mid = (+start + +end) / 2;
        for (let half = 0; half < 2; half++) {
          const a = half ? mid : +start;
          const b = half ? +end : mid;
          const ls = data.leads.filter(
            (l) => Date.parse(l.createdAt) >= a && Date.parse(l.createdAt) < b,
          );
          list.push({
            label: `${start.toLocaleDateString("en-US", { month: "short" })} ${new Date(a).getDate()}–${new Date(b - 1).getDate()}`,
            axis: half
              ? ""
              : start.toLocaleDateString("en-US", { month: "short" }),
            total: ls.length,
            qualified: ls.filter((l) => l.stage !== "New").length,
          });
        }
      }
    } else {
      const days = range === "Last 7 days" ? 7 : 30;
      const steps = range === "Last 7 days" ? 7 : 10;
      const e = new Date(now);
      e.setHours(23, 59, 59, 999);
      const start = +e - days * DAY + 1;
      for (let i = 0; i < steps; i++) {
        const a = start + ((i * days) / steps) * DAY,
          b = a + (days / steps) * DAY;
        const ls = data.leads.filter(
          (l) => Date.parse(l.createdAt) >= a && Date.parse(l.createdAt) < b,
        );
        const label = new Date(a).toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
        });
        list.push({
          label,
          axis:
            days === 7
              ? new Date(a).toLocaleDateString("en-US", { weekday: "short" })
              : i % 2 === 0
                ? label
                : "",
          total: ls.length,
          qualified: ls.filter((l) => l.stage !== "New").length,
        });
      }
    }
    return list;
  }, [data.leads, data.now, range]);
  const max = Math.max(4, ...chart.map((x) => x.total));
  const increment = max > 80 ? 40 : max > 30 ? 15 : max > 15 ? 10 : 5;
  const top = Math.ceil(max / increment / 4) * increment * 4;
  const coords = (key: "total" | "qualified") =>
    chart.map((v, i) => [
      (i / (chart.length - 1)) * 600,
      158 - (v[key] / top) * 150,
    ]);
  const total = coords("total"),
    qualified = coords("qualified");
  const lineA = curve(total),
    lineB = curve(qualified);
  return (
    <section className="panel performance-panel">
      <div className="panel-head">
        <div>
          <h2>Lead performance</h2>
          <p>Acquisition and qualification over time</p>
        </div>
        <Select
          label="Chart time range"
          value={range}
          onChange={(v) => {
            setRange(v);
            setHover(null);
          }}
          values={["Last 6 months", "Last 30 days", "Last 7 days"]}
        />
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-line" />
          Total leads
        </span>
        <span>
          <i className="legend-line lavender" />
          Qualified leads
        </span>
      </div>
      <div className="plot">
        <div className="y-labels">
          {[4, 3, 2, 1, 0].map((i) => (
            <span key={i}>{(top * i) / 4}</span>
          ))}
        </div>
        <div className="plot-area" onMouseLeave={() => setHover(null)}>
          <svg
            viewBox="0 0 600 164"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Total and qualified lead trends for the ${range.toLowerCase()}`}
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setHover(
                Math.max(
                  0,
                  Math.min(
                    chart.length - 1,
                    Math.round(
                      ((e.clientX - r.left) / r.width) * (chart.length - 1),
                    ),
                  ),
                ),
              );
            }}
          >
            <defs>
              <linearGradient id="leads-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#64c8a3" stopOpacity=".28" />
                <stop offset="1" stopColor="#d5eee3" stopOpacity=".03" />
              </linearGradient>
              <linearGradient id="qual-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#b8a8e3" stopOpacity=".13" />
                <stop offset="1" stopColor="#e7e0f5" stopOpacity=".05" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => (
              <line
                key={i}
                x1="0"
                x2="600"
                y1={8 + i * 37.5}
                y2={8 + i * 37.5}
                stroke="#e5e9e8"
                strokeDasharray="3 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={`${lineA} L 600 158 L 0 158Z`} fill="url(#leads-fill)" />
            <path d={`${lineB} L 600 158 L 0 158Z`} fill="url(#qual-fill)" />
            <path
              d={lineA}
              fill="none"
              stroke="#168c64"
              strokeWidth="2.65"
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
            />
            <path
              d={lineB}
              fill="none"
              stroke="#aa93cf"
              strokeWidth="2.1"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
            />
            {hover !== null && (
              <>
                <line
                  x1={total[hover][0]}
                  x2={total[hover][0]}
                  y1="5"
                  y2="158"
                  stroke="#9aada3"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={total[hover][0]}
                  cy={total[hover][1]}
                  r="4.5"
                  fill="#168c64"
                  stroke="white"
                  strokeWidth="2"
                />
              </>
            )}
          </svg>
          {hover !== null && (
            <div
              className="chart-tooltip"
              style={{
                left: `${Math.min(79, Math.max(12, (hover / (chart.length - 1)) * 100))}%`,
              }}
            >
              <strong>{chart[hover].label}</strong>
              <span>
                {chart[hover].total} total · {chart[hover].qualified} qualified
              </span>
            </div>
          )}
          <div
            className={`x-labels ${range === "Last 6 months" ? "months" : ""}`}
          >
            {chart
              .filter((v) => v.axis)
              .map((v, i) => (
                <span key={i}>{v.axis}</span>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
function Sources({ leads }: { leads: Lead[] }) {
  const [details, setDetails] = useState(false);
  const share: { source: string; color: string; count: number }[] = SOURCES.map(
    (source, i) => ({
      source,
      color: SOURCE_COLORS[i],
      count: leads.filter((l) => l.source === source).length,
    }),
  );
  const other = leads.length - share.reduce((n, s) => n + s.count, 0);
  if (other) share.push({ source: "Other", count: other, color: "#91a5b8" });
  const circumference = Math.PI * 2 * 57;
  return (
    <section className="panel sources-panel">
      <div className="panel-head">
        <div>
          <h2>Lead sources</h2>
          <p>Your lead acquisition channels</p>
        </div>
        <button
          className="icon-btn subtle"
          aria-label="View lead source details"
          onClick={() => setDetails(true)}
        >
          <MoreHorizontal size={19} />
        </button>
      </div>
      <div className="source-visual">
        <svg
          viewBox="0 0 152 152"
          className="donut"
          role="img"
          aria-label="Lead distribution by source"
        >
          <circle
            cx="76"
            cy="76"
            r="57"
            fill="none"
            stroke="#ecf1ee"
            strokeWidth="21"
          />
          {share.map((s, i) => {
            const len = (s.count / Math.max(1, leads.length)) * circumference;
            const off = share.slice(0, i).reduce((a, x) => a + (x.count / Math.max(1, leads.length)) * circumference, 0);
            return s.count > 0 ? (
              <circle
                key={s.source}
                cx="76"
                cy="76"
                r="57"
                fill="none"
                stroke={s.color}
                strokeWidth="21"
                strokeDasharray={`${Math.max(0, len - 3)} ${circumference - Math.max(0, len - 3)}`}
                strokeDashoffset={-off}
                transform="rotate(-90 76 76)"
              />
            ) : null;
          })}
        </svg>
        <div className="donut-label">
          <strong>{leads.length.toLocaleString()}</strong>
          <span>Total leads</span>
        </div>
      </div>
      <div className="source-legend">
        {share.map((s) => (
          <button
            key={s.source}
            onClick={() => setDetails(true)}
            title={`${s.count} leads from ${s.source}`}
          >
            <span>
              <i style={{ background: s.color }} />
              {s.source}
            </span>
            <b>
              {Math.round((s.count / Math.max(1, leads.length)) * 100)}
              <small>%</small>
            </b>
          </button>
        ))}
      </div>
      {details && (
        <Modal
          title="Lead source breakdown"
          subtitle="Performance across your selected reporting period."
          onClose={() => setDetails(false)}
        >
          <div className="modal-body">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Leads</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {share.map((s) => (
                  <tr key={s.source}>
                    <td>
                      <Source source={s.source} />
                    </td>
                    <td>{s.count}</td>
                    <td>
                      {Math.round((s.count / Math.max(1, leads.length)) * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              className="btn secondary full"
              onClick={() =>
                downloadCSV("lead-sources.csv", [
                  ["Source", "Leads"],
                  ...share.map((s) => [s.source, String(s.count)]),
                ])
              }
            >
              Export source report
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
export default function Dashboard() {
  const { data, go, open, openLead } = useCRM();
  const [period, setPeriod] = useState("This month");
  const now = new Date(data.now),
    start = periodStart(period, now),
    end =
      period === "Last month"
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : new Date(+now + 1);
  const filtered = data.leads.filter(
    (l) => Date.parse(l.createdAt) >= +start && Date.parse(l.createdAt) < +end,
  );
  const prevStart =
    period === "This month" || period === "Last month"
      ? new Date(start.getFullYear(), start.getMonth() - 1, 1)
      : new Date(+start - 7 * DAY);
  const previous =
    period === "All time"
      ? []
      : data.leads.filter(
          (l) =>
            Date.parse(l.createdAt) >= +prevStart &&
            Date.parse(l.createdAt) < +start,
        );
  const visitEnd =
    period === "This month"
      ? +new Date(now.getFullYear(), now.getMonth() + 1, 1)
      : period === "This week"
        ? +start + 7 * DAY
        : period === "All time"
          ? Infinity
          : +end;
  const visitCount = (a: number, b: number) =>
    data.visits.filter(
      (v) =>
        v.status !== "Cancelled" &&
        Date.parse(v.scheduledAt) >= a &&
        Date.parse(v.scheduledAt) < b,
    ).length;
  const count = (ls: Lead[], i: number) =>
    i === 0
      ? ls.length
      : i === 1
        ? ls.filter((l) => l.stage !== "New").length
        : i === 2
          ? ls.filter((l) => l.stage === "Site visit").length
          : ls.filter((l) => l.stage === "Deal closed").length;
  const cards = [
    { title: "Total leads", Icon: UsersRound, tint: "mint", color: "#379e7a" },
    { title: "Qualified leads", Icon: Target, tint: "lilac", color: "#aa89ce" },
    {
      title: "Site visits",
      Icon: CalendarCheck2,
      tint: "apricot",
      color: "#dfa06c",
    },
    { title: "Deals closed", Icon: Handshake, tint: "sky", color: "#789fcf" },
  ];
  const nextVisit = data.visits.find(
    (v) => v.status === "Scheduled" && Date.parse(v.scheduledAt) >= +now,
  );
  const nextProperty = data.properties.find(
    (p) => p.id === nextVisit?.propertyId,
  );
  const visitor = data.leads.find((l) => l.id === nextVisit?.leadId);
  return (
    <div className="dashboard page-enter">
      <div className="page-heading">
        <div>
          <div className="title-line">
            <h1>Dashboard overview</h1>
            <span className="live-badge">
              <i />
              Live
            </span>
          </div>
          <p>
            Welcome back, {data.currentMember.name.split(" ")[0]}. Here’s your
            business at a glance.
          </p>
        </div>
        <div className="heading-actions">
          <label className="date-filter">
            <CalendarDays size={15} />
            <select
              aria-label="Dashboard reporting period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {["This month", "This week", "Last month", "All time"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
            <ChevronDown size={13} />
          </label>
          <button
            className="btn primary"
            onClick={() => open({ kind: "addLead" })}
          >
            <Plus size={16} />
            Add lead
          </button>
        </div>
      </div>
      {data.business.whatsappStatus === "Not configured" ? (
        <button className="setup-strip" onClick={() => go("Business profile")}>
          <span className="setup-strip-icon"><Zap size={19}/></span>
          <span><b>Turn your business details into an automated WhatsApp desk</b><small>Add your profile once — qualification, matching, routing and reminders configure themselves.</small></span>
          <span className="setup-strip-cta">Complete business profile <ArrowRight size={14}/></span>
        </button>
      ) : (
        <button className="setup-strip ready" onClick={() => go("Business profile")}>
          <span className="setup-strip-icon"><Check size={18}/></span>
          <span><b>{data.business.name}’s WhatsApp desk is {data.business.whatsappStatus === "Connected" ? "live" : "auto-configured"}</b><small>{data.connections.WhatsApp ? "Qualification, matching, routing and reminders are running from your business profile." : "Qualification, matching, routing and reminder copy are ready. Add Meta credentials to send live messages."}</small></span>
          <span className="setup-strip-cta">Review autopilot <ArrowRight size={14}/></span>
        </button>
      )}
      <div className="stats-grid">
        {cards.map(({ title, Icon, tint, color }, i) => {
          const value =
              i === 2 ? visitCount(+start, visitEnd) : count(filtered, i),
            prev =
              i === 2 ? visitCount(+prevStart, +start) : count(previous, i);
          const growth = prev ? ((value - prev) / prev) * 100 : 0;
          const Up = growth >= 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <div className="stat-card" key={title}>
              <div className="stat-top">
                <span className={`stat-icon ${tint}`}>
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                <span>{title}</span>
              </div>
              <div className="stat-value">{value.toLocaleString()}</div>
              <Spark index={i} color={color} />
              <div className="stat-foot">
                {period !== "All time" && prev > 0 ? (
                  <>
                    <span className={`trend ${growth < 0 ? "negative" : ""}`}>
                      <Up size={11} strokeWidth={2.3} />
                      {Math.abs(growth).toFixed(1)}%
                    </span>
                    <span>
                      vs last {period === "This week" ? "week" : "month"}
                    </span>
                  </>
                ) : (
                  <span>
                    {period === "All time"
                      ? "Across your workspace"
                      : i === 2
                        ? `${data.visits.filter((v) => v.status === "Scheduled").length} upcoming visits`
                        : "In this reporting period"}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="dashboard-columns analysis-row">
        <LeadChart />
        <Sources leads={filtered} />
      </div>
      <div className="dashboard-columns lower-row">
        <section className="panel recent-panel">
          <PanelHead
            title="Recent leads"
            subtitle="The latest leads in your inbox"
            action="View all"
            onAction={() => go("Lead inbox")}
          />
          <div className="table-scroll">
            <table className="recent-table">
              <thead>
                <tr>
                  <th>Lead name</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th aria-label="Open lead" />
                </tr>
              </thead>
              <tbody>
                {data.leads.slice(0, 5).map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => openLead(l.id)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") openLead(l.id);
                    }}
                  >
                    <td>
                      <div className="person-cell">
                        <Avatar name={l.name} color={l.color} />
                        <span>
                          <b>{l.name}</b>
                          <small>{l.location || "Location pending"}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <Source source={l.source} />
                    </td>
                    <td>
                      <Stage stage={l.stage} />
                    </td>
                    <td>
                      <ArrowUpRight className="row-arrow" size={14} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.leads.length && (
              <Empty title="No leads yet">
                Add a lead to start your workspace.
              </Empty>
            )}
          </div>
        </section>
        <section className="panel visit-preview">
          <div className="panel-head">
            <div>
              <h2>Upcoming site visits</h2>
              <p>Your next property walkthrough</p>
            </div>
            <button
              className="icon-btn outlined mini"
              aria-label="View all site visits"
              onClick={() => go("Site visits")}
            >
              <ArrowUpRight size={15} />
            </button>
          </div>
          {nextVisit && nextProperty && visitor ? (
            <button
              className="featured-visit"
              onClick={() => open({ kind: "visitDetail", id: nextVisit.id })}
            >
              <div className="visit-photo">
                <img src={nextProperty.image} alt={nextProperty.name} />
                <span className="photo-tag">
                  <span />
                  {relativeDay(nextVisit.scheduledAt, now)}
                </span>
              </div>
              <div className="featured-title">
                <h3>{nextProperty.name}</h3>
                <ArrowUpRight size={15} />
              </div>
              <div className="property-address">
                <MapPin size={13} />
                {nextProperty.location}, {nextProperty.city}
              </div>
              <div className="visit-preview-foot">
                <span>
                  <Clock3 size={13} />
                  {timeLabel(nextVisit.scheduledAt)}
                </span>
                <span>
                  <Avatar name={visitor.name} size={20} color={visitor.color} />
                  {visitor.name}
                </span>
              </div>
            </button>
          ) : (
            <Empty icon={CalendarDays} title="Your calendar is clear">
              <button
                className="text-action"
                onClick={() => open({ kind: "bookVisit" })}
              >
                Book a site visit <ArrowRight size={14} />
              </button>
            </Empty>
          )}
        </section>
      </div>
      {data.permissions.manageLoans && data.clients.some((c) => c.loanRequired) ? (() => {
        const loanClients = data.clients.filter((c) => c.loanRequired);
        const active = data.loanApplications.filter((a) => ["Documents pending", "Submitted", "Under review"].includes(a.status));
        const sanctioned = data.loanApplications.filter((a) => ["Sanctioned", "Disbursed"].includes(a.status));
        return (
          <section className="panel loan-desk-strip">
            <div className="loan-strip-head"><span className="large-icon mint"><Landmark size={19}/></span><div><h2>Home-loan desk</h2><p>{loanClients.length} clients exploring finance · {data.lenders.filter((l) => l.active).length} active lenders</p></div><button className="text-action" onClick={() => go("Home loans")}>Open loan desk <ArrowUpRight size={14}/></button></div>
            <div className="loan-strip-metrics">
              <div><small>Active applications</small><b>{active.length}</b><em>{money(active.reduce((n, a) => n + a.requestedAmount, 0))} requested</em></div>
              <div><small>Sanctioned</small><b>{sanctioned.length}</b><em>{money(sanctioned.reduce((n, a) => n + (a.sanctionedAmount || a.requestedAmount), 0))}</em></div>
              <div><small>Docs awaiting review</small><b>{data.loanDocuments.filter((d) => d.status === "Uploaded").length}</b><em>Verify in the vault</em></div>
              <div><small>Loan-ready files</small><b>{data.loanDocuments.filter((d) => d.status === "Verified").length}</b><em>Verified documents</em></div>
            </div>
          </section>
        );
      })() : null}
      <section className="panel client-coverage">
        <div className="coverage-intro">
          <span className="large-icon mint"><UsersRound size={20}/></span>
          <div><h2>Master client coverage</h2><p>{data.clients.length} relationships · {data.clients.filter((c) => c.ownerId).length} with an owner</p></div>
          <button className="text-action" onClick={() => go("Clients")}>Open client book <ArrowUpRight size={14}/></button>
        </div>
        <div className="coverage-body">
          <div className="coverage-bar"><span style={{ width: `${data.clients.length ? Math.round((data.clients.filter((c) => c.ownerId).length / data.clients.length) * 100) : 0}%` }}/></div>
          <div className="coverage-owners">
            {data.members.slice(0, 4).map((m) => {
              const total = data.clients.filter((c) => c.ownerId === m.id).length;
              return <span key={m.id}><Avatar name={m.name} color={m.color} size={23}/>{m.name.split(" ")[0]}<b>{total}</b></span>;
            })}
            {data.clients.some((c) => !c.ownerId) && <button className="unassigned-chip" onClick={() => go("Clients")}><i/>{data.clients.filter((c) => !c.ownerId).length} unassigned</button>}
          </div>
        </div>
      </section>
      <div className="dashboard-foot">
        <span>
          <i />
          Workspace up to date
        </span>
        <span>
          Powered by <b>EstateFlow</b>
        </span>
      </div>
    </div>
  );
}
