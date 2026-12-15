"use client";
import { lenderMatches } from "@/lib/loan-eligibility";
import { rateLabel, rupees, type LoanProfile } from "@/lib/loan-model";
import { money } from "@/lib/model";
import {
  ArrowRight,
  ChevronDown,
  Columns3,
  FileCheck2,
  Plus,
  Scale,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { useCRM } from "../context";
import {
  AdvisoryNote,
  FinanceEmpty,
  FinanceStatus,
  LenderMark,
  MatchScore,
  NormChecks,
} from "./shared";
export default function LenderMatches({ profile }: { profile: LoanProfile }) {
  const { data, act, busy, open } = useCRM();
  const [only, setOnly] = useState(false),
    [selected, setSelected] = useState<number[]>([]),
    [compare, setCompare] = useState(false);
  const all = lenderMatches(profile, data.finance.lenders),
    strong = all.filter((m) => m.status === "Strong match");
  const matches = only ? strong : all;
  return (
    <div className="lender-matches">
      <div className="matches-heading">
        <div>
          <h3>
            {strong.length} preliminary{" "}
            {strong.length === 1 ? "match" : "matches"}
          </h3>
          <p>Ranked by policy fit, then indicative interest rate.</p>
        </div>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => setOnly(e.target.checked)}
          />
          Strong matches only
        </label>
      </div>
      <AdvisoryNote compact />
      {selected.length > 0 && (
        <div className="lender-compare-bar">
          <span>
            <Scale size={14} />
            {selected.length} selected
          </span>
          <button
            className="btn primary mini-btn"
            disabled={selected.length < 2}
            onClick={() => setCompare(!compare)}
          >
            <Columns3 size={13} />
            {compare ? "Hide comparison" : "Compare lenders"}
          </button>
          <button
            className="text-action"
            onClick={() => {
              setSelected([]);
              setCompare(false);
            }}
          >
            Clear
          </button>
        </div>
      )}
      {compare && selected.length > 1 && (
        <div className="comparison-panel">
          <div className="comparison-title">
            <h3>Side-by-side comparison</h3>
            <small>For this client’s requested amount</small>
          </div>
          <div className="table-scroll">
            <table className="comparison-table">
              <thead>
                <tr>
                  <th>Policy / estimate</th>
                  {all
                    .filter((m) => selected.includes(m.lender.id))
                    .map((m) => (
                      <th key={m.lender.id}>
                        <LenderMark lender={m.lender} size={27} />
                        {m.lender.name}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {[
                  {
                    label: "Indicative rate",
                    get: (m: (typeof all)[number]) =>
                      `${rateLabel(m.lender.rateBps)} p.a.`,
                  },
                  {
                    label: "Monthly EMI",
                    get: (m: (typeof all)[number]) => rupees(m.emi),
                  },
                  {
                    label: "Estimated capacity",
                    get: (m: (typeof all)[number]) => money(m.maxLoan),
                  },
                  {
                    label: "Processing fee estimate",
                    get: (m: (typeof all)[number]) => rupees(m.fee),
                  },
                  {
                    label: "Maximum LTV",
                    get: (m: (typeof all)[number]) => `${m.lender.maxLtv}%`,
                  },
                  {
                    label: "Maximum FOIR",
                    get: (m: (typeof all)[number]) => `${m.lender.maxFoir}%`,
                  },
                  {
                    label: "Assessed tenure",
                    get: (m: (typeof all)[number]) =>
                      `${m.assessedYears} years`,
                  },
                  {
                    label: "Preliminary fit",
                    get: (m: (typeof all)[number]) => m.status,
                  },
                ].map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    {all
                      .filter((m) => selected.includes(m.lender.id))
                      .map((m) => (
                        <td key={m.lender.id}>{row.get(m)}</td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="match-lender-grid">
        {matches.map((m, i) => {
          const application = data.finance.applications.find(
            (a) =>
              a.clientId === profile.clientId && a.lenderId === m.lender.id,
          );
          return (
            <article
              className={`loan-lender-card ${m.status === "Strong match" ? "good-fit" : ""}`}
              key={m.lender.id}
            >
              {i === 0 && m.status === "Strong match" && (
                <div className="recommended-ribbon">
                  <Sparkles size={11} />
                  TOP POLICY FIT
                </div>
              )}
              <div className="loan-lender-head">
                <LenderMark lender={m.lender} />
                <div>
                  <h3>{m.lender.name}</h3>
                  <small>
                    {m.lender.kind}
                    {m.lender.demo ? " · Sample norms" : ""}
                  </small>
                </div>
                <label className="compare-checkbox">
                  <input
                    type="checkbox"
                    aria-label={`Compare ${m.lender.name}`}
                    checked={selected.includes(m.lender.id)}
                    disabled={
                      !selected.includes(m.lender.id) && selected.length >= 3
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, m.lender.id]
                          : selected.filter((id) => id !== m.lender.id),
                      )
                    }
                  />
                  <span>Compare</span>
                </label>
              </div>
              <div className="lender-fit-line">
                <FinanceStatus value={m.status} />
                <MatchScore match={m} />
              </div>
              <div className="match-figures">
                <div>
                  <small>Indicative interest</small>
                  <b>
                    {rateLabel(m.lender.rateBps)}
                    <em> p.a.</em>
                  </b>
                </div>
                <div>
                  <small>Estimated monthly EMI</small>
                  <b>{m.emi ? rupees(m.emi) : "—"}</b>
                </div>
              </div>
              <div className="capacity-line">
                <span>Estimated loan capacity</span>
                <b>{m.maxLoan ? money(m.maxLoan) : "More details needed"}</b>
              </div>
              <p className="match-explanation">
                {m.blockers.length
                  ? `Outside norms: ${m.blockers.slice(0, 3).join(", ")}${m.blockers.length > 3 ? ` +${m.blockers.length - 3} more` : ""}.`
                  : m.missing.length
                    ? `Complete ${m.missing.slice(0, 3).join(", ").toLowerCase()} to assess this policy.`
                    : "Your self-declared details meet all configured checks. Document and lender verification still required."}
              </p>
              <details className="lender-reasons">
                <summary>
                  View {m.checks.length} eligibility checks
                  <ChevronDown size={13} />
                </summary>
                <NormChecks match={m} />
              </details>
              <div className="lender-card-actions">
                <span>
                  <FileCheck2 size={12} />
                  {m.lender.turnaroundDays}-day indicative review
                </span>
                {application ? (
                  <button
                    className="text-action"
                    onClick={() =>
                      open({ kind: "loanApplication", id: application.id })
                    }
                  >
                    View application <ArrowRight size={12} />
                  </button>
                ) : (
                  <button
                    className="btn secondary mini-btn"
                    disabled={
                      busy ||
                      !data.permissions.manageLoans ||
                      m.status !== "Strong match"
                    }
                    onClick={async () => {
                      const r = await act("loan.application.create", {
                        clientId: profile.clientId,
                        lenderId: m.lender.id,
                      });
                      if (r.ok && r.id)
                        open({ kind: "loanApplication", id: r.id });
                    }}
                  >
                    <Plus size={12} />
                    Create draft
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!matches.length && (
        <FinanceEmpty
          title={only ? "No strong matches yet" : "No active lender policies"}
          text={
            only
              ? "Complete the intake or review the policy checks. Other lenders may still be worth a manual review."
              : "Add an active bank or financer and configure its norms to start matching."
          }
        />
      )}
      <p className="capacity-footnote">
        Capacity is the lowest of affordability, property LTV, and the lender’s
        amount limit. Fees exclude taxes, insurance, and legal charges. The
        assessed tenure is capped by age at maturity.
      </p>
    </div>
  );
}
