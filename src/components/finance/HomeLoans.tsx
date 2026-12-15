"use client";
import { lenderMatches } from "@/lib/loan-eligibility";
import { VERTICALS, formatVertical } from "@/lib/operations-model";
import { docReadiness, profileStrength, rateLabel } from "@/lib/loan-model";
import { money } from "@/lib/model";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileCheck2,
  FolderLock,
  HandCoins,
  Landmark,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCRM } from "../context";
import { Avatar, Select } from "../ui";
import { Heading, SearchBox } from "../WorkPages";
import EmiPlanner from "./EmiPlanner";
import {
  AdvisoryNote,
  FinanceEmpty,
  FinanceStatus,
  LenderMark,
} from "./shared";
export default function HomeLoansPage() {
  const { data, open, go } = useCRM();
  const [tab, setTab] = useState("Loan overview"),
    [q, setQ] = useState(""),
    [filter, setFilter] = useState("All cases"),
    [page, setPage] = useState(0),
    [vertical, setVertical] = useState("All verticals");
  const cases = useMemo(
    () =>
      data.finance.profiles
        .map((profile) => {
          const client = data.clients.find((c) => c.id === profile.clientId);
          if (!client?.homeLoan) return null;
          const matches = lenderMatches(profile, data.finance.lenders),
            strong = matches.filter((m) => m.status === "Strong match");
          const docs = docReadiness(
            profile,
            data.finance.documents.filter(
              (d) => d.clientId === profile.clientId,
            ),
          );
          const apps = data.finance.applications.filter(
            (a) => a.clientId === profile.clientId,
          );
          return { profile, client, matches, strong, docs, apps };
        })
        .filter((c) => c !== null),
    [data],
  );
  const requested = cases.reduce((n, c) => n + c.profile.requestedAmount, 0),
    matchCount = cases.reduce((n, c) => n + c.strong.length, 0),
    pendingDocs = data.finance.documents.filter(
      (d) => d.status === "Pending review",
    ).length;
  const rows = cases.filter(
    (c) =>
      (vertical === "All verticals" || c.profile.vertical === vertical) &&
      `${c.client.name} ${c.client.location} ${c.profile.city}`
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (filter === "All cases" ||
        (filter === "Strong matches" && c.strong.length > 0) ||
        (filter === "Needs information" && profileStrength(c.profile) < 100) ||
        (filter === "Documents complete" && c.docs.complete)),
  );
  const size = 7,
    pages = Math.max(1, Math.ceil(rows.length / size)),
    safe = Math.min(page, pages - 1);
  const ready = cases.filter((c) => c.docs.complete).length;
  const attention = cases
    .filter((c) => !c.docs.complete || profileStrength(c.profile) < 100)
    .slice(0, 3);
  const appList = data.finance.applications.filter((a) =>
    data.clients
      .find((c) => c.id === a.clientId)
      ?.name.toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <div className="page-enter home-loans-page">
      <Heading
        title="Lending desk"
        description="Real estate, MSME and agro-produce finance — one intake, one policy engine, one client record."
      >
        <button className="btn secondary" onClick={() => go("Lenders & norms")}>
          <SlidersHorizontal size={15} />
          Lender norms
        </button>
        {data.permissions.manageLoans && (
          <button
            className="btn primary"
            onClick={() => open({ kind: "loanIntake" })}
          >
            <Plus size={16} />
            New loan case
          </button>
        )}
      </Heading>
      <section className="financing-hero">
        <div className="financing-hero-copy">
          <span className="finance-eyebrow">
            <i />
            YOUR CONNECTED LENDING DESK
          </span>
          <h2>
            Better financing.
            <br />A smoother path home.
          </h2>
          <p>
            Turn client requirements into explainable lender matches.
            <br className="desktop-only" /> Keep every policy, document, and
            application in step.
          </p>
          <div className="financing-steps">
            {[
              "Client intake",
              "Lender match",
              "Document check",
              "Application",
            ].map((s, i) => (
              <span key={s}>
                <i>{i === 0 ? <Check size={11} /> : i + 1}</i>
                {s}
                {i < 3 && <ChevronRight size={12} />}
              </span>
            ))}
          </div>
        </div>
        <div className="hero-finance-art" aria-hidden="true">
          <div className="finance-orbit orbit-one" />
          <div className="finance-orbit orbit-two" />
          <div className="finance-art-center">
            <Landmark size={39} strokeWidth={1.3} />
          </div>
          <div className="floating-finance-card top">
            <span>
              <BadgeCheck size={17} />
            </span>
            <div>
              <b>Right lender. Clear reasons.</b>
              <small>Matched to your client’s profile</small>
            </div>
          </div>
          <div className="floating-finance-card bottom">
            <span>
              <FolderLock size={17} />
            </span>
            <div>
              <b>Documents, protected.</b>
              <small>One permission-controlled vault</small>
            </div>
          </div>
        </div>
      </section>
      <div className="finance-kpis">
        {[
          {
            label: "Active loan cases",
            value: String(cases.length),
            hint: "Clients seeking financing",
            Icon: UsersRound,
            tint: "mint",
          },
          {
            label: "Financing requested",
            value: money(requested),
            hint: "Across your client book",
            Icon: HandCoins,
            tint: "sky",
          },
          {
            label: "Strong lender matches",
            value: String(matchCount),
            hint: `From ${data.finance.lenders.filter((l) => l.active).length} active lender policies`,
            Icon: Sparkles,
            tint: "lilac",
          },
          {
            label: "Documents to review",
            value: String(pendingDocs),
            hint: `${ready} ${ready === 1 ? "case is" : "cases are"} document-ready`,
            Icon: FileCheck2,
            tint: "apricot",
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
      <div className="vertical-filter" aria-label="Filter by lending vertical">
        {["All verticals", ...VERTICALS].map((v) => (
          <button key={v} className={vertical === v ? "active" : ""} onClick={() => { setVertical(v); setPage(0); }}>
            {v === "All verticals" ? "All verticals" : formatVertical(v)}
            <small>{v === "All verticals" ? cases.length : cases.filter((c) => c.profile.vertical === v).length}</small>
          </button>
        ))}
      </div>
      <div className="finance-page-tabs">
        {["Loan overview", "Applications", "EMI planner"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={tab === t ? "active" : ""}
          >
            {t === "EMI planner" ? (
              <Calculator size={14} />
            ) : t === "Applications" ? (
              <Landmark size={14} />
            ) : (
              <UsersRound size={14} />
            )}{" "}
            {t}
            {t === "Applications" && (
              <small>{data.finance.applications.length}</small>
            )}
          </button>
        ))}
        <span>
          <ShieldCheck size={12} />
          Consent-first financing
        </span>
      </div>
      {tab === "EMI planner" ? (
        <EmiPlanner />
      ) : tab === "Applications" ? (
        <section className="panel finance-app-list">
          <div className="table-toolbar">
            <div>
              <h2>Application tracking</h2>
              <p>Advisor-recorded milestones. No automatic bank submission.</p>
            </div>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Find an applicant..."
            />
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Client / reference</th>
                  <th>Lender</th>
                  <th>Requested</th>
                  <th>Rate snapshot</th>
                  <th>Stage</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {appList.map((a) => {
                  const c = data.clients.find((c) => c.id === a.clientId),
                    l = data.finance.lenders.find((l) => l.id === a.lenderId);
                  if (!c || !l) return null;
                  return (
                    <tr
                      key={a.id}
                      className="clickable"
                      onClick={() =>
                        open({ kind: "loanApplication", id: a.id })
                      }
                    >
                      <td>
                        <div className="person-cell">
                          <Avatar name={c.name} color={c.color} />
                          <span>
                            <b>{c.name}</b>
                            <small>
                              {a.reference ||
                                `Draft #${String(a.id).padStart(4, "0")}`}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="lender-name-inline">
                          <LenderMark lender={l} size={25} />
                          {l.name}
                        </span>
                      </td>
                      <td>{money(a.requestedAmount)}</td>
                      <td>{rateLabel(a.rateBps)}</td>
                      <td>
                        <FinanceStatus value={a.status} />
                      </td>
                      <td>
                        <ArrowUpRight size={14} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!appList.length && (
            <FinanceEmpty
              title="No applications yet"
              text="Open a client’s lender matches and create a local draft to start tracking."
            />
          )}
        </section>
      ) : (
        <div className="loan-overview-grid">
          <section className="panel loan-case-list">
            <div className="panel-head">
              <div>
                <h2>Your financing pipeline</h2>
                <p>One place for every home-loan conversation.</p>
              </div>
              <span className="soft-badge">{cases.length} cases</span>
            </div>
            <div className="table-toolbar">
              <SearchBox
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(0);
                }}
                placeholder="Search client or property location..."
              />
              <Select
                label="Loan case filter"
                value={filter}
                onChange={(v) => {
                  setFilter(v);
                  setPage(0);
                }}
                values={[
                  "All cases",
                  "Strong matches",
                  "Needs information",
                  "Documents complete",
                ]}
              />
            </div>
            <div className="table-scroll">
              <table className="data-table loan-cases-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Loan required</th>
                    <th>Lender fit</th>
                    <th>Documents</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(safe * size, (safe + 1) * size).map((c) => (
                    <tr
                      key={c.client.id}
                      className="clickable"
                      tabIndex={0}
                      onClick={() =>
                        open({ kind: "loanCase", clientId: c.client.id })
                      }
                      onKeyDown={(e) =>
                        e.key === "Enter" &&
                        open({ kind: "loanCase", clientId: c.client.id })
                      }
                    >
                      <td>
                        <div className="person-cell">
                          <Avatar name={c.client.name} color={c.client.color} />
                          <span>
                            <b>{c.client.name}</b>
                            <small>
                              {formatVertical(c.profile.vertical)} · {c.profile.city}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="requirement-cell">
                          <b>{money(c.profile.requestedAmount)}</b>
                          <small>{c.profile.tenureYears}-year tenure</small>
                        </span>
                      </td>
                      <td>
                        {c.strong.length ? (
                          <span className="loan-match-pill">
                            <Sparkles size={11} />
                            {c.strong.length}{" "}
                            {c.strong.length === 1 ? "match" : "matches"}
                          </span>
                        ) : (
                          <FinanceStatus
                            value={
                              profileStrength(c.profile) < 100
                                ? "Needs information"
                                : "Outside norms"
                            }
                          />
                        )}
                      </td>
                      <td>
                        <div className="loan-doc-progress">
                          <span>
                            <i style={{ width: `${c.docs.percent}%` }} />
                          </span>
                          <small>
                            {c.docs.verified}/{c.docs.total}
                          </small>
                        </div>
                      </td>
                      <td>
                        <ArrowUpRight size={14} className="row-arrow" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <FinanceEmpty
                title="No loan cases in this view"
                text="Choose home-loan assistance when creating a client, or start a new loan case."
              />
            )}
            <div className="pagination">
              <span>
                {rows.length ? safe * size + 1 : 0}–
                {Math.min((safe + 1) * size, rows.length)} of {rows.length} loan
                cases
              </span>
              <div>
                <button
                  className="icon-btn outlined"
                  disabled={safe === 0}
                  onClick={() => setPage(safe - 1)}
                  aria-label="Previous loan page"
                >
                  <ChevronLeft size={14} />
                </button>
                <span>
                  {safe + 1} / {pages}
                </span>
                <button
                  className="icon-btn outlined"
                  disabled={safe >= pages - 1}
                  onClick={() => setPage(safe + 1)}
                  aria-label="Next loan page"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </section>
          <aside className="loan-insights">
            <section className="panel loan-next-actions">
              <div className="panel-head">
                <div>
                  <h2>Keep things moving</h2>
                  <p>The next step for your clients.</p>
                </div>
                <Clock3 size={16} />
              </div>
              {attention.map((c) => (
                <button
                  className="loan-next-action"
                  key={c.client.id}
                  onClick={() =>
                    open({
                      kind: "loanCase",
                      clientId: c.client.id,
                      tab:
                        profileStrength(c.profile) < 100
                          ? "Overview"
                          : "Documents",
                    })
                  }
                >
                  <Avatar
                    name={c.client.name}
                    color={c.client.color}
                    size={29}
                  />
                  <span>
                    <b>{c.client.name}</b>
                    <small>
                      {profileStrength(c.profile) < 100
                        ? "Complete the financial intake"
                        : `${c.docs.total - c.docs.verified} document checks remaining`}
                    </small>
                  </span>
                  <ChevronRight size={13} />
                </button>
              ))}
              {!attention.length && (
                <p className="empty-inline">
                  All your active cases are document-ready.
                </p>
              )}
              <button
                className="insight-footer"
                onClick={() => go("Document vault")}
              >
                Open document vault <ArrowRight size={13} />
              </button>
            </section>
            <section className="panel loan-partner-snapshot">
              <div className="panel-head">
                <div>
                  <h2>Your lending network</h2>
                  <p>Current indicative policies.</p>
                </div>
              </div>
              {data.finance.lenders
                .filter((l) => l.active)
                .slice(0, 3)
                .map((l) => (
                  <div className="partner-snapshot-row" key={l.id}>
                    <LenderMark lender={l} size={31} />
                    <span>
                      <b>{l.name}</b>
                      <small>{l.kind}</small>
                    </span>
                    <strong>
                      {rateLabel(l.rateBps)}
                      <small> p.a.</small>
                    </strong>
                  </div>
                ))}
              <button
                className="insight-footer"
                onClick={() => go("Lenders & norms")}
              >
                View all lender norms <ArrowRight size={13} />
              </button>
            </section>
          </aside>
        </div>
      )}
      <AdvisoryNote />
    </div>
  );
}
