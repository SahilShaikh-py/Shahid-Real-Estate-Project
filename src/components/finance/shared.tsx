"use client";
import type { LenderMatch } from "@/lib/loan-eligibility";
import { type Lender } from "@/lib/loan-model";
import { Check, CircleHelp, Landmark, ShieldCheck } from "lucide-react";
export function LenderMark({
  lender,
  size = 38,
}: {
  lender: Pick<Lender, "name" | "color">;
  size?: number;
}) {
  return (
    <span
      className={`lender-mark ${lender.color}`}
      style={{ width: size, height: size, fontSize: size * 0.32 }}
      aria-hidden="true"
    >
      {lender.name
        .split(" ")
        .slice(0, 2)
        .map((s) => s[0])
        .join("")}
    </span>
  );
}
export function FinanceStatus({ value }: { value: string }) {
  const green = [
    "Strong match",
    "Verified",
    "Sanctioned",
    "Disbursed",
    "Ready for submission",
  ];
  const gold = [
    "Needs information",
    "Documents pending",
    "Pending review",
    "Under review",
  ];
  const red = ["Outside norms", "Needs correction", "Declined", "Expired"];
  return (
    <span
      className={`finance-status ${green.includes(value) ? "positive" : gold.includes(value) ? "warning" : red.includes(value) ? "negative" : "neutral-status"}`}
    >
      <i />
      {value}
    </span>
  );
}
export function AdvisoryNote({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`finance-disclaimer ${compact ? "compact" : ""}`}>
      <ShieldCheck size={14} />
      <span>
        {compact
          ? "Preliminary assessment · Not a sanction or live quote"
          : "Matches use your saved lender norms and self-declared client details. They are preliminary, not a credit decision. Sample lenders and rates are illustrative. Final approval is subject to lender verification."}
      </span>
    </div>
  );
}
export function MatchScore({ match }: { match: LenderMatch }) {
  return (
    <div className="match-score">
      <span>
        {match.score}
        <small>%</small>
      </span>
      <div>
        <i style={{ width: `${match.score}%` }} />
      </div>
      <small>Policy fit</small>
    </div>
  );
}
export function NormChecks({ match }: { match: LenderMatch }) {
  return (
    <div className="norm-checks">
      {match.checks.map((c) => (
        <div key={c.label}>
          <span
            className={`norm-state ${c.pass === true ? "pass" : c.pass === false ? "fail" : "unknown"}`}
          >
            {c.pass === true ? (
              <Check size={11} />
            ) : c.pass === false ? (
              "×"
            ) : (
              <CircleHelp size={10} />
            )}
          </span>
          <span>
            <b>{c.label}</b>
            <small>{c.required}</small>
          </span>
          <strong>{c.actual}</strong>
        </div>
      ))}
    </div>
  );
}
export function FinanceEmpty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="finance-empty">
      <span>
        <Landmark size={26} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
