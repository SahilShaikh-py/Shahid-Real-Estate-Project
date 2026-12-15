"use client";
import { csvList, rateLabel } from "@/lib/loan-model";
import { dateLabel, money } from "@/lib/model";
import {
  CalendarCheck2,
  ChevronDown,
  MapPin,
  Pencil,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";
import { Heading, SearchBox } from "../WorkPages";
import { useCRM } from "../context";
import { Select } from "../ui";
import { AdvisoryNote, FinanceEmpty, LenderMark } from "./shared";
export default function LendersPage() {
  const { data, open, act, busy } = useCRM();
  const [q, setQ] = useState(""),
    [type, setType] = useState("All lenders"),
    [show, setShow] = useState("Active policies");
  const list = data.finance.lenders.filter(
    (l) =>
      (show === "All policies" || l.active) &&
      (type === "All lenders" || l.kind === type) &&
      `${l.name} ${l.product} ${l.cities}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const canManage = data.permissions.manageLenders;
  return (
    <div className="page-enter">
      <Heading
        title="Lenders & norms"
        description="Your lending partners. Your underwriting rules. One consistent matching engine."
      >
        {canManage && (
          <button
            className="btn primary"
            onClick={() => open({ kind: "lenderEdit" })}
          >
            <Plus size={16} />
            Add lender
          </button>
        )}
      </Heading>
      <div className="lender-policy-banner">
        <span className="large-icon mint">
          <SlidersHorizontal size={23} />
        </span>
        <div>
          <h3>Set the policy. Let the matches follow.</h3>
          <p>
            Configure income, credit, FOIR, LTV and documentation requirements
            once. Every client assessment recalculates against the current
            norms.
          </p>
        </div>
        <span className="policy-count">
          <b>{data.finance.lenders.filter((l) => l.active).length}</b>active
          policies
        </span>
      </div>
      <div className="inventory-toolbar">
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search lender, product, or service city..."
        />
        <div className="filter-group">
          <Select
            label="Lender type"
            value={type}
            onChange={setType}
            values={[
              "All lenders",
              "Bank",
              "Housing finance",
              "NBFC",
              "Financer",
            ]}
          />
          <Select
            label="Lender activity"
            value={show}
            onChange={setShow}
            values={["Active policies", "All policies"]}
          />
        </div>
      </div>
      <div className="lender-catalogue">
        {list.map((l) => (
          <article
            className={`panel lender-policy-card ${!l.active ? "paused" : ""}`}
            key={l.id}
          >
            <div className="policy-header">
              <LenderMark lender={l} size={43} />
              <div>
                <h3>{l.name}</h3>
                <p>
                  {l.kind} · {l.product}
                </p>
              </div>
              {canManage ? (
                <button
                  className="icon-btn outlined"
                  aria-label={`Edit ${l.name} norms`}
                  onClick={() => open({ kind: "lenderEdit", id: l.id })}
                >
                  <Pencil size={14} />
                </button>
              ) : (
                <span className="soft-badge">Read-only</span>
              )}
            </div>
            <div className="lender-rate">
              <div>
                <small>Indicative rate</small>
                <b>
                  {rateLabel(l.rateBps)}
                  <em> p.a.</em>
                </b>
              </div>
              <span className={`status-pill ${l.active ? "enabled" : ""}`}>
                {l.active ? "Active policy" : "Paused"}
              </span>
            </div>
            <div className="policy-stat-grid">
              <span>
                <small>Minimum credit score</small>
                <b>{l.minCreditScore}+</b>
              </span>
              <span>
                <small>Minimum net income</small>
                <b>
                  ₹{l.minMonthlyIncome.toLocaleString("en-IN")}
                  <em>/mo</em>
                </b>
              </span>
              <span>
                <small>Maximum FOIR</small>
                <b>{l.maxFoir}%</b>
              </span>
              <span>
                <small>Maximum LTV</small>
                <b>{l.maxLtv}%</b>
              </span>
            </div>
            <div className="policy-micro-details">
              <span>
                Age{" "}
                <b>
                  {l.minAge}–{l.maxAgeAtMaturity} at maturity
                </b>
              </span>
              <span>
                Tenure <b>Up to {l.maxTenureYears} years</b>
              </span>
              <span>
                Loan range{" "}
                <b>
                  {money(l.minAmount)} – {money(l.maxAmount)}
                </b>
              </span>
              <span>
                Work history <b>{l.minEmploymentMonths} months minimum</b>
              </span>
            </div>
            <div className="lender-employments">
              {csvList(l.employments).map((e) => (
                <span key={e}>{e}</span>
              ))}
            </div>
            <div className="policy-location">
              <MapPin size={12} />
              {l.cities}
            </div>
            <details className="policy-docs">
              <summary>
                {csvList(l.requiredDocuments).length} base document requirements
                <ChevronDown size={12} />
              </summary>
              <p>
                {l.requiredDocuments}. Income and co-applicant documents are
                added automatically where applicable.
              </p>
            </details>
            <div className="policy-footer">
              <span>
                <CalendarCheck2 size={12} />
                {l.demo
                  ? "Illustrative norms"
                  : `Reviewed ${dateLabel(l.reviewedAt)}`}
              </span>
              {canManage && (
                <button
                  disabled={busy}
                  className={`policy-switch ${l.active ? "on" : ""}`}
                  onClick={() =>
                    act("lender.toggle", { id: l.id, active: !l.active })
                  }
                  role="switch"
                  aria-checked={l.active}
                  aria-label={`${l.active ? "Pause" : "Activate"} ${l.name}`}
                >
                  <i />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!list.length && (
        <FinanceEmpty
          title="No lender policies found"
          text="Adjust your filters, or add your first lending partner and its eligibility norms."
        />
      )}
      <AdvisoryNote />
    </div>
  );
}
