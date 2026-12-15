"use client";
import {
  DAY,
  STAGES,
  dateLabel,
  due,
  money,
  periodStart,
  relativeDay,
  stageClass,
  timeLabel,
} from "@/lib/model";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  Building2,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Columns3,
  LayoutList,
  ListChecks,
  MapPin,
  Maximize,
  MessageCircle,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Zap,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useCRM } from "./context";
import { Avatar, Empty, Select, Source, Stage, downloadCSV } from "./ui";

export function Heading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search-box">
      <Search size={16} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange("")}>
          <X size={13} />
        </button>
      )}
    </label>
  );
}
export function LeadInbox() {
  const { data, open, openLead, notify } = useCRM();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("All leads");
  const [source, setSource] = useState("All sources");
  const [stage, setStage] = useState("All stages");
  const [page, setPage] = useState(0);
  const unread = data.leads.filter((l) => l.unread).length;
  const qualified = data.leads.filter((l) => l.stage !== "New").length;
  const rows = data.leads.filter(
    (l) =>
      (tab !== "Unread" || l.unread) &&
      (tab !== "Qualified" || l.stage !== "New") &&
      (source === "All sources" || l.source === source) &&
      (stage === "All stages" || l.stage === stage) &&
      `${l.name} ${l.email} ${l.phone} ${l.location}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const pageSize = 12,
    pages = Math.max(1, Math.ceil(rows.length / pageSize)),
    safePage = Math.min(page, pages - 1);
  const reset = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(0);
  };
  return (
    <div className="page-enter">
      <Heading
        title="Lead inbox"
        description="Every enquiry, every channel, in one connected inbox."
      >
        <button
          className="btn secondary"
          onClick={() => {
            downloadCSV("estateflow-leads.csv", [
              [
                "Name",
                "Email",
                "Phone",
                "Source",
                "Stage",
                "Budget (INR)",
                "Location",
              ],
              ...rows.map((l) => [
                l.name,
                l.email,
                l.phone,
                l.source,
                l.stage,
                String(l.budget),
                l.location,
              ]),
            ]);
            notify(`${rows.length} leads exported`);
          }}
        >
          <ArrowDownToLine size={15} />
          Export
        </button>
        <button
          className="btn primary"
          onClick={() => open({ kind: "addLead" })}
        >
          <Plus size={16} />
          Add lead
        </button>
      </Heading>
      <section className="panel">
        <div className="tabs">
          {[
            ["All leads", data.leads.length],
            ["Unread", unread],
            ["Qualified", qualified],
          ].map(([s, n]) => (
            <button
              key={s}
              className={tab === s ? "active" : ""}
              onClick={() => {
                setTab(String(s));
                setPage(0);
              }}
            >
              {s}
              <small>{Number(n).toLocaleString()}</small>
            </button>
          ))}
        </div>
        <div className="table-toolbar">
          <SearchBox
            value={q}
            onChange={reset(setQ)}
            placeholder="Search leads..."
          />
          <div className="filter-group">
            <Select
              label="Filter by source"
              value={source}
              onChange={reset(setSource)}
              values={[
                "All sources",
                ...new Set(data.leads.map((l) => l.source)),
              ]}
            />
            <Select
              label="Filter by stage"
              value={stage}
              onChange={reset(setStage)}
              values={["All stages", ...STAGES]}
            />
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table inbox-table">
            <thead>
              <tr>
                <th>Lead name</th>
                <th>Source</th>
                <th>Budget</th>
                <th>Assigned to</th>
                <th>Status</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .slice(safePage * pageSize, (safePage + 1) * pageSize)
                .map((l) => {
                  const owner = data.members.find((m) => m.id === l.memberId);
                  return (
                    <tr
                      key={l.id}
                      className="clickable"
                      tabIndex={0}
                      onClick={() => openLead(l.id)}
                      onKeyDown={(e) => e.key === "Enter" && openLead(l.id)}
                    >
                      <td>
                        <div className="person-cell">
                          <Avatar name={l.name} color={l.color} />
                          <span>
                            <b>
                              {l.name}
                              {l.unread && <i className="unread-dot" />}
                            </b>
                            <small>{l.location || l.phone || l.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <Source source={l.source} />
                      </td>
                      <td className="nowrap">
                        {data.permissions.viewFinancials
                          ? money(l.budget)
                          : "Restricted"}
                      </td>
                      <td>
                        <span className="owner-chip">
                          <Avatar
                            name={owner?.name || "Team"}
                            color={owner?.color}
                            size={22}
                          />
                          {owner?.name.split(" ")[0]}
                        </span>
                      </td>
                      <td>
                        <Stage stage={l.stage} />
                      </td>
                      <td className="muted nowrap">
                        {relativeDay(l.createdAt, new Date(data.now))}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <Empty title="No matching leads">
            Try a different search or filter, or add your first lead.
          </Empty>
        )}
        <div className="pagination">
          <span>
            Showing{" "}
            <b>
              {rows.length ? safePage * pageSize + 1 : 0}–
              {Math.min((safePage + 1) * pageSize, rows.length)}
            </b>{" "}
            of {rows.length.toLocaleString()} leads
          </span>
          <div>
            <button
              className="icon-btn outlined"
              disabled={safePage === 0}
              aria-label="Previous page"
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <span>
              {safePage + 1} / {pages}
            </span>
            <button
              className="icon-btn outlined"
              disabled={safePage >= pages - 1}
              aria-label="Next page"
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
export function Inventory() {
  const { data, open } = useCRM();
  const [q, setQ] = useState("");
  const [type, setType] = useState("All types");
  const [location, setLocation] = useState("All locations");
  const items = data.properties.filter(
    (p) =>
      (type === "All types" || p.type === type) &&
      (location === "All locations" || p.location === location) &&
      `${p.name} ${p.location} ${p.city}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <div className="page-enter">
      <Heading
        title="Property inventory"
        description="Your available homes, ready to match with the right buyers."
      >
        {data.permissions.manageInventory && (
          <button
            className="btn primary"
            onClick={() => open({ kind: "addProperty" })}
          >
            <Plus size={16} />
            Add property
          </button>
        )}
      </Heading>
      <div className="inventory-toolbar">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search properties or neighborhoods..."
        />
        <div className="filter-group">
          <Select
            label="Property type"
            value={type}
            onChange={setType}
            values={["All types", "Apartment", "Villa", "Townhouse"]}
          />
          <Select
            label="Property location"
            value={location}
            onChange={setLocation}
            values={[
              "All locations",
              ...new Set(data.properties.map((p) => p.location)),
            ]}
          />
        </div>
      </div>
      <div className="list-caption">
        <b>{items.length} properties</b>
        <span>In your inventory</span>
      </div>
      <div className="property-grid">
        {items.map((p) => (
          <button
            className="property-card panel"
            key={p.id}
            onClick={() => open({ kind: "property", id: p.id })}
          >
            <div className="property-cover">
              <img src={p.image} alt={p.name} />
              <span className="photo-tag">
                <i />
                {p.available ? "Available" : "Unavailable"}
              </span>
              <span className="property-type">{p.type}</span>
            </div>
            <div className="property-info">
              <div className="property-card-title">
                <h3>{p.name}</h3>
                <ArrowUpRight size={16} />
              </div>
              <div className="property-address">
                <MapPin size={13} />
                {p.location}, {p.city}
              </div>
              <div className="property-specs">
                <span>
                  <BedDouble size={15} />
                  {p.beds} BHK
                </span>
                <span>
                  <Maximize size={14} />
                  {p.area.toLocaleString()} sq ft
                </span>
              </div>
              <div className="property-price">
                {money(p.price)}
                <span>
                  View details <ArrowRight size={13} />
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
      {!items.length && (
        <Empty icon={Building2} title="No properties found">
          Try another neighborhood or property type.
        </Empty>
      )}
    </div>
  );
}
export function SiteVisits() {
  const { data, open } = useCRM();
  const [tab, setTab] = useState("Scheduled"),
    [layout, setLayout] = useState("List"),
    [selected, setSelected] = useState("");
  const [month, setMonth] = useState(
    () =>
      new Date(
        new Date(data.now).getFullYear(),
        new Date(data.now).getMonth(),
        1,
      ),
  );
  const active = data.visits.filter((v) => v.status === tab);
  const list = active
    .filter(
      (v) => !selected || new Date(v.scheduledAt).toDateString() === selected,
    )
    .sort((a, b) =>
      tab === "Scheduled"
        ? a.scheduledAt.localeCompare(b.scheduledAt)
        : b.scheduledAt.localeCompare(a.scheduledAt),
    );
  const cells = Array.from(
    { length: 42 },
    (_, i) =>
      new Date(
        month.getFullYear(),
        month.getMonth(),
        i - ((month.getDay() + 6) % 7) + 1,
      ),
  );
  return (
    <div className="page-enter">
      <Heading
        title="Site visits"
        description="Coordinate property walkthroughs and keep your team on schedule."
      >
        <button
          className="btn primary"
          onClick={() => open({ kind: "bookVisit" })}
        >
          <CalendarPlus size={16} />
          Book site visit
        </button>
      </Heading>
      <section className="panel">
        <div className="visits-top">
          <div className="tabs">
            {["Scheduled", "Completed", "Cancelled"].map((t) => (
              <button
                key={t}
                className={t === tab ? "active" : ""}
                onClick={() => {
                  setTab(t);
                  setSelected("");
                }}
              >
                {t}
                <small>
                  {data.visits.filter((v) => v.status === t).length}
                </small>
              </button>
            ))}
          </div>
          <div className="segmented compact">
            <button
              aria-label="List view"
              className={layout === "List" ? "active" : ""}
              onClick={() => {
                setLayout("List");
                setSelected("");
              }}
            >
              <LayoutList size={15} />
            </button>
            <button
              aria-label="Calendar view"
              className={layout === "Calendar" ? "active" : ""}
              onClick={() => setLayout("Calendar")}
            >
              <CalendarDays size={15} />
            </button>
          </div>
        </div>
        {layout === "Calendar" && (
          <div className="calendar">
            <div className="calendar-title">
              <h3>
                {month.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </h3>
              <div>
                <button
                  className="icon-btn outlined"
                  aria-label="Previous month"
                  onClick={() =>
                    setMonth(
                      new Date(month.getFullYear(), month.getMonth() - 1, 1),
                    )
                  }
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  className="icon-btn outlined"
                  aria-label="Next month"
                  onClick={() =>
                    setMonth(
                      new Date(month.getFullYear(), month.getMonth() + 1, 1),
                    )
                  }
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
            <div className="calendar-grid">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
                <b className="weekday" key={w}>
                  {w}
                </b>
              ))}
              {cells.map((d) => {
                const n = active.filter(
                  (v) =>
                    new Date(v.scheduledAt).toDateString() === d.toDateString(),
                ).length;
                return (
                  <button
                    key={+d}
                    className={`${d.getMonth() !== month.getMonth() ? "outside" : ""} ${selected === d.toDateString() ? "selected" : ""}`}
                    onClick={() =>
                      setSelected(
                        selected === d.toDateString() ? "" : d.toDateString(),
                      )
                    }
                  >
                    <b>{d.getDate()}</b>
                    {n > 0 && (
                      <span>
                        {n} visit{n > 1 ? "s" : ""}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {selected && (
          <div className="selected-day">
            {selected}
            <button className="text-action" onClick={() => setSelected("")}>
              Clear date <X size={12} />
            </button>
          </div>
        )}
        <div className="visit-list">
          {list.map((v) => {
            const p = data.properties.find((x) => x.id === v.propertyId),
              l = data.leads.find((x) => x.id === v.leadId);
            if (!p || !l) return null;
            return (
              <button
                className="visit-row"
                key={v.id}
                onClick={() => open({ kind: "visitDetail", id: v.id })}
              >
                <div className="date-tile">
                  <small>
                    {new Date(v.scheduledAt).toLocaleDateString("en-US", {
                      month: "short",
                    })}
                  </small>
                  <b>{new Date(v.scheduledAt).getDate()}</b>
                </div>
                <img src={p.image} alt={p.name} />
                <div className="visit-row-title">
                  <h3>{p.name}</h3>
                  <span>
                    <MapPin size={12} />
                    {p.location}, {p.city}
                  </span>
                </div>
                <div className="visit-row-person">
                  <Avatar name={l.name} color={l.color} size={27} />
                  {l.name}
                </div>
                <span className="time-pill">
                  <Clock3 size={13} />
                  {timeLabel(v.scheduledAt)}
                </span>
                <ChevronRight size={15} />
              </button>
            );
          })}
        </div>
        {!list.length && (
          <Empty
            icon={CalendarDays}
            title={`No ${tab.toLowerCase()} visits${selected ? " on this day" : ""}`}
          >
            Book a site visit to bring a buyer one step closer to their new
            home.
          </Empty>
        )}
      </section>
    </div>
  );
}
export function Pipeline() {
  const { data, open, openLead, act } = useCRM();
  const [q, setQ] = useState(""),
    [period, setPeriod] = useState("This month"),
    [over, setOver] = useState(""),
    [limits, setLimits] = useState<Record<string, number>>({});
  const filtered = data.leads.filter(
    (l) =>
      Date.parse(l.createdAt) >= +periodStart(period, new Date(data.now)) &&
      `${l.name} ${l.location}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="page-enter">
      <Heading
        title="Sales pipeline"
        description="A clear view of every opportunity, from first enquiry to closing."
      >
        <button
          className="btn primary"
          onClick={() => open({ kind: "addLead" })}
        >
          <Plus size={16} />
          Add lead
        </button>
      </Heading>
      <div className="inventory-toolbar">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search your pipeline..."
        />
        <Select
          label="Pipeline reporting period"
          value={period}
          onChange={setPeriod}
          values={["This month", "This week", "All time"]}
        />
      </div>
      <p className="board-hint">
        <Columns3 size={14} />
        Drag a lead between columns to update its stage, or open a profile to
        make a change.
      </p>
      <div className="kanban">
        {STAGES.map((stage) => {
          const ls = filtered.filter((l) => l.stage === stage),
            limit = limits[stage] || 6;
          return (
            <section
              key={stage}
              className={`kanban-column ${stageClass(stage)} ${over === stage ? "drag-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(stage);
              }}
              onDragLeave={() => setOver("")}
              onDrop={async (e) => {
                e.preventDefault();
                setOver("");
                const id = Number(e.dataTransfer.getData("text/plain"));
                if (data.leads.some((l) => l.id === id && l.stage !== stage))
                  await act("lead.stage", { id, stage });
              }}
            >
              <div className="kanban-title">
                <i />
                <h3>{stage}</h3>
                <small>{ls.length}</small>
              </div>
              <div className="pipeline-value">
                {data.permissions.viewFinancials
                  ? money(ls.reduce((n, l) => n + l.budget, 0))
                  : "Restricted"}{" "}
                <span>
                  {data.permissions.viewFinancials
                    ? "pipeline value"
                    : "financials hidden"}
                </span>
              </div>
              {ls.slice(0, limit).map((l) => (
                <button
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", String(l.id));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => setOver("")}
                  className="kanban-card"
                  key={l.id}
                  onClick={() => openLead(l.id)}
                >
                  <div className="person-cell">
                    <Avatar name={l.name} color={l.color} size={28} />
                    <b>{l.name}</b>
                  </div>
                  <p>
                    <MapPin size={12} />
                    {l.location || "Not specified"}
                  </p>
                  <strong>
                    {data.permissions.viewFinancials ? money(l.budget) : "—"}
                  </strong>
                  <div className="kanban-foot">
                    <Source source={l.source} />
                    <ArrowUpRight size={13} />
                  </div>
                </button>
              ))}
              {!ls.length && <div className="drop-empty">Drop a lead here</div>}
              {ls.length > limit && (
                <button
                  className="load-more"
                  onClick={() => setLimits({ ...limits, [stage]: limit + 8 })}
                >
                  Show {Math.min(8, ls.length - limit)} more{" "}
                  <ChevronDownSmall />
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
function ChevronDownSmall() {
  return <span aria-hidden="true">↓</span>;
}
export function FollowUps() {
  const { data, openLead, act, busy, go } = useCRM();
  const [tab, setTab] = useState("Due now");
  const now = Date.parse(data.now);
  const list = data.leads.filter((l) =>
    due(l, data.settings.followupDays, now),
  );
  const history = data.activities.filter((a) => a.kind === "followup");
  return (
    <div className="page-enter">
      <Heading
        title="Follow-ups"
        description="Keep the conversation going with timely, personalized reminders."
      >
        <button className="btn secondary" onClick={() => go("Automations")}>
          <SlidersHorizontal size={15} />
          Manage automation
        </button>
      </Heading>
      <div className="info-banner">
        <span className="banner-icon">
          <Zap size={20} />
        </span>
        <div>
          <b>
            {data.settings.followup
              ? "Automatic follow-ups are enabled"
              : "Automatic follow-ups are paused"}
          </b>
          <p>
            Opted-in leads receive a reminder after {data.settings.followupDays}{" "}
            days without a reply. Sample leads generate drafts only.
          </p>
        </div>
        <span
          className={`status-pill ${data.settings.followup ? "enabled" : ""}`}
        >
          {data.settings.followup ? "Active" : "Paused"}
        </span>
      </div>
      <section className="panel">
        <div className="tabs">
          {[
            ["Due now", list.length],
            ["Activity log", history.length],
          ].map(([t, n]) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(String(t))}
            >
              {t}
              <small>{n}</small>
            </button>
          ))}
        </div>
        {tab === "Due now" ? (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Last conversation</th>
                    <th>Pipeline stage</th>
                    <th>Next action</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <button
                          className="person-cell left"
                          onClick={() => openLead(l.id)}
                        >
                          <Avatar name={l.name} color={l.color} />
                          <span>
                            <b>{l.name}</b>
                            <small>{l.location}</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className="inline-icon">
                          <Clock3 size={13} />
                          {Math.floor(
                            (now -
                              Math.max(
                                Date.parse(l.lastInboundAt || l.createdAt),
                                Date.parse(l.lastContactAt || l.createdAt),
                              )) /
                              DAY,
                          )}{" "}
                          days ago
                        </span>
                      </td>
                      <td>
                        <Stage stage={l.stage} />
                      </td>
                      <td>
                        <button
                          disabled={busy}
                          className="btn mini-btn secondary"
                          onClick={() => act("lead.followup", { id: l.id })}
                        >
                          <MessageCircle size={13} />
                          {l.demo || !data.connections.WhatsApp
                            ? "Create draft"
                            : "Follow up"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!list.length && (
              <Empty icon={ListChecks} title="You’re all caught up">
                No leads are waiting for a follow-up right now.
              </Empty>
            )}
          </>
        ) : (
          <div className="followup-history">
            {history.map((a) => {
              const l = data.leads.find((l) => l.id === a.leadId);
              return (
                <button
                  key={a.id}
                  className="history-row"
                  onClick={() => openLead(a.leadId)}
                >
                  <span className="notice-icon mint">
                    <MessageCircle size={16} />
                  </span>
                  <span>
                    <b>{l?.name}</b>
                    <p>{a.body}</p>
                    <small>
                      {dateLabel(a.createdAt)} · {timeLabel(a.createdAt)}
                    </small>
                  </span>
                  <span className="status-pill">{a.status}</span>
                </button>
              );
            })}
            {!history.length && (
              <Empty icon={MessageCircle} title="No follow-ups recorded yet">
                Completed reminders and saved drafts will appear here.
              </Empty>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
