"use client";
import { dateLabel, money, relativeDay } from "@/lib/model";
import {
  ArrowDownToLine,
  ArrowUpRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Filter,
  Landmark,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  UserCheck,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCRM } from "./context";
import { Avatar, Empty, Modal, Select, Source, Stage } from "./ui";
import { Heading, SearchBox } from "./WorkPages";

const TYPES = ["All types", "Buyer", "Investor", "Tenant", "Seller"];
const STATUSES = ["All statuses", "Active", "Nurturing", "Archived"];

export default function ClientsPage() {
  const { data, open, openLead, notify, act, busy } = useCRM();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("All clients");
  const [type, setType] = useState("All types");
  const [status, setStatus] = useState("All statuses");
  const [owner, setOwner] = useState("All advisors");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [assignTo, setAssignTo] = useState("");
  const perms = data.permissions;
  const unassigned = data.clients.filter((c) => !c.ownerId).length;
  const mine = data.clients.filter(
    (c) => c.ownerId === data.currentMember.id,
  ).length;
  const buyers = data.clients.filter(
    (c) => c.clientType === "Buyer" && c.status === "Active",
  ).length;

  const rows = useMemo(
    () =>
      data.clients.filter((c) => {
        if (tab === "Unassigned" && c.ownerId) return false;
        if (tab === "My clients" && c.ownerId !== data.currentMember.id)
          return false;
        if (tab === "Active" && c.status !== "Active") return false;
        if (type !== "All types" && c.clientType !== type) return false;
        if (status !== "All statuses" && c.status !== status) return false;
        if (
          owner !== "All advisors" &&
          String(c.ownerId ?? "Unassigned") !== owner
        )
          return false;
        return `${c.name} ${c.email} ${c.phone} ${c.company} ${c.location} ${c.tags}`
          .toLowerCase()
          .includes(q.toLowerCase());
      }),
    [data.clients, data.currentMember.id, tab, type, status, owner, q],
  );
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safe = Math.min(page, pages - 1);
  const shown = rows.slice(safe * pageSize, (safe + 1) * pageSize);
  const allShownSelected =
    shown.length > 0 && shown.every((c) => selected.includes(c.id));

  const exportClients = async () => {
    const res = await fetch("/api/export?type=clients");
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      notify(j.error || "Export is not available for your role.");
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "estateflow-clients.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`${rows.length} visible clients exported`);
  };
  return (
    <div className="page-enter">
      <Heading
        title="Master clients"
        description="One clean source of truth for every relationship, owner, and requirement."
      >
        {perms.exportData && (
          <button className="btn secondary" onClick={exportClients}>
            <ArrowDownToLine size={15} />
            Export
          </button>
        )}
        <button
          className="btn primary"
          onClick={() => open({ kind: "addClient" })}
        >
          <UserRoundPlus size={16} />
          Add client
        </button>
      </Heading>
      <div className="client-kpis">
        {[
          {
            label: "In your book",
            value: data.clients.length,
            hint: perms.viewAllClients
              ? "All client relationships"
              : "Assigned to you",
            Icon: UsersRound,
            tint: "mint",
          },
          {
            label: "Active buyers",
            value: buyers,
            hint: "Ready for a shortlist",
            Icon: Sparkles,
            tint: "lilac",
          },
          {
            label: "Assigned to me",
            value: mine,
            hint: "Your personal portfolio",
            Icon: UserCheck,
            tint: "sky",
          },
          {
            label: "Need an owner",
            value: unassigned,
            hint: perms.assignClients
              ? "Assign from the table"
              : "Visible to administrators",
            Icon: CircleUserRound,
            tint: "apricot",
          },
        ].map(({ label, value, hint, Icon, tint }) => (
          <div className="panel client-kpi" key={label}>
            <span className={`large-icon ${tint}`}>
              <Icon size={19} />
            </span>
            <span>
              <small>{label}</small>
              <b>{value}</b>
              <em>{hint}</em>
            </span>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="tabs">
          {[
            ["All clients", data.clients.length],
            ["My clients", mine],
            ["Unassigned", unassigned],
            [
              "Active",
              data.clients.filter((c) => c.status === "Active").length,
            ],
          ].map(([label, n]) => (
            <button
              key={String(label)}
              className={tab === label ? "active" : ""}
              onClick={() => {
                setTab(String(label));
                setPage(0);
              }}
            >
              {label}
              <small>{Number(n)}</small>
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
            placeholder="Search clients, tags, or neighborhoods..."
          />
          <div className="filter-group">
            <Select
              label="Client type"
              value={type}
              onChange={(v) => {
                setType(v);
                setPage(0);
              }}
              values={TYPES}
            />
            <Select
              label="Client status"
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(0);
              }}
              values={STATUSES}
            />
            {perms.viewAllClients && (
              <label className="select-wrap">
                <select
                  aria-label="Client owner"
                  value={owner}
                  onChange={(e) => {
                    setOwner(e.target.value);
                    setPage(0);
                  }}
                >
                  <option>All advisors</option>
                  <option value="Unassigned">Unassigned</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} />
              </label>
            )}
          </div>
        </div>
        {perms.assignClients && selected.length > 0 && (
          <div className="bulk-bar">
            <span>
              <Check size={14} />
              {selected.length} selected
            </span>
            <select
              aria-label="Assign selected clients to"
              value={assignTo}
              onChange={(e) => setAssignTo(e.target.value)}
            >
              <option value="">Unassigned queue</option>
              {data.members
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.role}
                  </option>
                ))}
            </select>
            <button
              className="btn primary mini-btn"
              disabled={busy}
              onClick={async () => {
                const res = await act("client.bulkAssign", {
                  ids: selected,
                  ownerId: assignTo ? Number(assignTo) : null,
                });
                if (res.ok) {
                  setSelected([]);
                  setAssignTo("");
                }
              }}
            >
              <UserCheck size={13} />
              Assign {selected.length}
            </button>
            <button className="text-action" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
        )}
        <div className="table-scroll">
          <table className="data-table client-table">
            <thead>
              <tr>
                {perms.assignClients && (
                  <th className="check-cell">
                    <input
                      type="checkbox"
                      aria-label="Select all visible clients"
                      checked={allShownSelected}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [
                                ...new Set([
                                  ...selected,
                                  ...shown.map((c) => c.id),
                                ]),
                              ]
                            : selected.filter(
                                (id) => !shown.some((c) => c.id === id),
                              ),
                        )
                      }
                    />
                  </th>
                )}
                <th>Client</th>
                <th>Requirement</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Engagement</th>
                <th>Updated</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const ownerRecord = data.members.find(
                  (m) => m.id === c.ownerId,
                );
                const linked = data.leads.filter(
                  (l) => l.clientId === c.id,
                ).length;
                return (
                  <tr
                    key={c.id}
                    className="clickable"
                    onClick={() => open({ kind: "client", id: c.id })}
                    tabIndex={0}
                    onKeyDown={(e) =>
                      e.key === "Enter" && open({ kind: "client", id: c.id })
                    }
                  >
                    {perms.assignClients && (
                      <td
                        className="check-cell"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${c.name}`}
                          checked={selected.includes(c.id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, c.id]
                                : selected.filter((id) => id !== c.id),
                            )
                          }
                        />
                      </td>
                    )}
                    <td>
                      <div className="person-cell">
                        <Avatar name={c.name} color={c.color} />
                        <span>
                          <b>
                            {c.name}
                            {c.consent && (
                              <i
                                className="consent-dot"
                                title="WhatsApp opted in"
                              />
                            )}
                            {c.homeLoan && (
                              <span
                                className="client-loan-tag"
                                title="Home-loan assistance requested"
                              >
                                <Landmark size={10} />
                              </span>
                            )}
                          </b>
                          <small>
                            {c.clientType} ·{" "}
                            {linked
                              ? `${linked} enquir${linked === 1 ? "y" : "ies"}`
                              : c.company || c.email || c.phone}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="requirement-cell">
                        <b>{money(c.budget)}</b>
                        <small>
                          {c.location || "Area pending"} ·{" "}
                          {c.beds ? `${c.beds} BHK` : "Any size"}
                        </small>
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {perms.assignClients ? (
                        <select
                          className="inline-select"
                          aria-label={`Assign ${c.name}`}
                          value={String(c.ownerId ?? "")}
                          onChange={async (e) => {
                            const payload = e.target.value
                              ? Number(e.target.value)
                              : null;
                            await act("client.assign", {
                              id: c.id,
                              ownerId: payload,
                            });
                          }}
                        >
                          <option value="">Unassigned</option>
                          {data.members
                            .filter((m) => m.active)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="owner-chip">
                          {ownerRecord ? (
                            <>
                              <Avatar
                                name={ownerRecord.name}
                                color={ownerRecord.color}
                                size={22}
                              />
                              {ownerRecord.name.split(" ")[0]}
                            </>
                          ) : (
                            "Unassigned"
                          )}
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`stage ${c.status === "Active" ? "deal-closed" : c.status === "Nurturing" ? "site-visit" : "new"}`}
                      >
                        <i />
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <div className="score-cell">
                        <div>
                          <i style={{ width: `${c.score}%` }} />
                        </div>
                        <small>{c.score}</small>
                      </div>
                    </td>
                    <td className="muted nowrap">
                      {relativeDay(c.updatedAt, new Date(data.now))}
                    </td>
                    <td>
                      <ArrowUpRight className="row-arrow" size={14} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <Empty icon={UsersRound} title="No clients in this view">
            Adjust the filters or add a master client.
          </Empty>
        )}
        <div className="pagination">
          <span>
            Showing{" "}
            <b>
              {rows.length ? safe * pageSize + 1 : 0}–
              {Math.min((safe + 1) * pageSize, rows.length)}
            </b>{" "}
            of {rows.length} clients
          </span>
          <div>
            <button
              className="icon-btn outlined"
              disabled={safe === 0}
              aria-label="Previous page"
              onClick={() => setPage(safe - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <span>
              {safe + 1} / {pages}
            </span>
            <button
              className="icon-btn outlined"
              disabled={safe >= pages - 1}
              aria-label="Next page"
              onClick={() => setPage(safe + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ClientProfile({ id }: { id: number }) {
  const { data, close, open, openLead, act, busy } = useCRM();
  const client = data.clients.find((c) => c.id === id);
  if (!client) return null;
  const owner = data.members.find((m) => m.id === client.ownerId);
  const linked = data.leads.filter((l) => l.clientId === client.id);
  const shortlist = data.properties
    .filter(
      (p) =>
        p.available &&
        (!client.budget || p.price <= client.budget) &&
        (!client.location ||
          `${p.location} ${p.city}`
            .toLowerCase()
            .includes(client.location.toLowerCase())) &&
        (!client.beds || p.beds === client.beds) &&
        (!client.area || p.area >= client.area),
    )
    .slice(0, 3);
  const tags = client.tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return (
    <Modal title="Master client" onClose={close} className="lead-drawer">
      <div className="drawer-scroll">
        <section className="profile-identity client-identity">
          <div className="profile-idline">
            <Avatar name={client.name} color={client.color} size={60} />
            <div>
              <small>
                CLIENT #{String(client.id).padStart(4, "0")} ·{" "}
                {client.source.toUpperCase()}
              </small>
              <h2>{client.name}</h2>
              <div className="badge-row">
                <span className="soft-badge">{client.clientType}</span>
                <span
                  className={`soft-badge ${client.status === "Active" ? "green" : ""}`}
                >
                  {client.status}
                </span>
                {client.consent && (
                  <span className="soft-badge green">
                    <BadgeCheck size={11} />
                    WhatsApp opted in
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="profile-contacts">
            {client.phone && (
              <a href={`tel:${client.phone}`}>
                <Phone size={13} />
                {client.phone}
              </a>
            )}
            {client.email && (
              <a href={`mailto:${client.email}`}>
                <Mail size={13} />
                {client.email}
              </a>
            )}
            {client.company && (
              <span>
                <BriefcaseBusiness size={13} />
                {client.company}
              </span>
            )}
          </div>
          <div className="profile-actions">
            <button
              className="btn secondary"
              onClick={() => open({ kind: "clientEdit", id: client.id })}
            >
              Edit details
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={async () => {
                const r = await act("client.lead", { id: client.id });
                if (r.ok && r.id) openLead(r.id);
              }}
            >
              <Sparkles size={14} />
              Open enquiry
            </button>
          </div>
        </section>
        <div className="profile-content">
          {data.permissions.viewLoans && data.permissions.viewFinancials && (
            <button
              className="client-finance-callout"
              onClick={() =>
                open({
                  kind: client.homeLoan ? "loanCase" : "loanIntake",
                  clientId: client.id,
                })
              }
            >
              <span className="large-icon mint">
                <Landmark size={20} />
              </span>
              <span>
                <b>
                  {client.homeLoan
                    ? "Home-loan assistance is active"
                    : "Help this client finance their home"}
                </b>
                <small>
                  {client.homeLoan
                    ? "View lender matches, documents and applications"
                    : "Record loan requirements and find matching lenders"}
                </small>
              </span>
              <ArrowUpRight size={15} />
            </button>
          )}
          <div className="client-owner-card">
            <div>
              <small>Relationship owner</small>
              <b>
                {owner ? (
                  <>
                    <Avatar name={owner.name} color={owner.color} size={22} />
                    {owner.name}
                  </>
                ) : (
                  "Unassigned"
                )}
              </b>
            </div>
            {data.permissions.assignClients && (
              <select
                aria-label="Reassign client"
                className="inline-select"
                value={String(client.ownerId ?? "")}
                onChange={(e) =>
                  act("client.assign", {
                    id: client.id,
                    ownerId: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">Unassigned</option>
                {data.members
                  .filter((m) => m.active)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            )}
          </div>
          <div className="client-score-row">
            <div
              className="score-orb"
              style={{ "--score": `${client.score}` } as React.CSSProperties}
            >
              <span>{client.score}</span>
            </div>
            <div>
              <b>Engagement score</b>
              <p>Based on requirement completeness, consent, and activity.</p>
              <small>
                Last updated {relativeDay(client.updatedAt, new Date(data.now))}
              </small>
            </div>
          </div>
          <div className="profile-section-head">
            <h3>Buying requirements</h3>
            <button
              className="text-action"
              onClick={() => open({ kind: "clientEdit", id: client.id })}
            >
              Edit
            </button>
          </div>
          <div className="requirements-grid">
            <div>
              <small>
                <Building2 size={13} />
                Budget
              </small>
              <b>{money(client.budget)}</b>
            </div>
            <div>
              <small>
                <MapPin size={13} />
                Preferred area
              </small>
              <b>{client.location || "Not set"}</b>
            </div>
            <div>
              <small>
                <UsersRound size={13} />
                Configuration
              </small>
              <b>{client.beds ? `${client.beds} BHK` : "Any"}</b>
            </div>
            <div>
              <small>
                <Filter size={13} />
                Minimum area
              </small>
              <b>
                {client.area ? `${client.area.toLocaleString()} sq ft` : "Any"}
              </b>
            </div>
          </div>
          {tags.length > 0 && (
            <div className="tag-row">
              {tags.map((t) => (
                <span key={t} className="tag-chip">
                  #{t}
                </span>
              ))}
            </div>
          )}
          {client.notes && (
            <div className="client-notes">
              <b>Advisor notes</b>
              <p>{client.notes}</p>
            </div>
          )}
          <div className="profile-section-head">
            <h3>Linked enquiries</h3>
            <small>{linked.length} in pipeline</small>
          </div>
          {linked.length ? (
            linked.map((l) => (
              <button
                key={l.id}
                className="linked-lead"
                onClick={() => openLead(l.id)}
              >
                <span>
                  <b>{l.name}</b>
                  <small>
                    {l.source} · {relativeDay(l.createdAt, new Date(data.now))}
                  </small>
                </span>
                <Stage stage={l.stage} />
                <ArrowUpRight size={14} />
              </button>
            ))
          ) : (
            <p className="empty-inline">
              No enquiries yet. Open one when the client is ready to view homes.
            </p>
          )}
          {shortlist.length > 0 && (
            <>
              <div className="profile-section-head">
                <h3>Suggested matches</h3>
                <small>From your inventory</small>
              </div>
              {shortlist.map((p) => (
                <button
                  key={p.id}
                  className="match-mini"
                  onClick={() =>
                    open({ kind: "property", id: p.id, clientId: client.id })
                  }
                >
                  <img src={p.image} alt={p.name} />
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {p.location} · {p.beds} BHK · {p.area.toLocaleString()} sq
                      ft
                    </small>
                  </span>
                  <strong>{money(p.price)}</strong>
                </button>
              ))}
            </>
          )}
          <div className="profile-meta">
            <div>
              <span>Client since</span>
              <b>{dateLabel(client.createdAt)}</b>
            </div>
            <div>
              <span>Last contact</span>
              <b>
                {client.lastContactAt
                  ? dateLabel(client.lastContactAt)
                  : "Not recorded"}
              </b>
            </div>
            <div>
              <span>Data source</span>
              <b>
                <Source source={client.source} />
              </b>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
