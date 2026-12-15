"use client";
import { amortization } from "@/lib/loan-eligibility";
import { rupees } from "@/lib/loan-model";
import { money } from "@/lib/model";
import { ArrowDownToLine, Calculator, CircleHelp } from "lucide-react";
import { useMemo, useState } from "react";
import { useCRM } from "../context";
import { downloadCSV } from "../ui";
export default function EmiPlanner() {
  const { data } = useCRM();
  const [principal, setPrincipal] = useState(6000000),
    [rate, setRate] = useState(8.5),
    [years, setYears] = useState(20);
  const result = useMemo(
    () => amortization(principal, rate, years),
    [principal, rate, years],
  );
  const ratio = (principal / result.totalPayment) * 100;
  return (
    <div className="emi-planner">
      <section className="panel emi-inputs">
        <div className="panel-head">
          <div>
            <h2>Plan the monthly commitment</h2>
            <p>Explore different amounts, rates, and repayment periods.</p>
          </div>
          <span className="large-icon mint">
            <Calculator size={21} />
          </span>
        </div>
        <div className="emi-controls">
          <label>
            <span>
              Loan amount <b>{money(principal)}</b>
            </span>
            <input
              aria-label="EMI loan amount"
              type="range"
              min={500000}
              max={30000000}
              step={100000}
              value={principal}
              onChange={(e) => setPrincipal(Number(e.target.value))}
            />
            <small>
              <span>₹5 lakh</span>
              <span>₹3 crore</span>
            </small>
          </label>
          <label>
            <span>
              Interest rate <b>{rate.toFixed(2)}% p.a.</b>
            </span>
            <input
              aria-label="EMI interest rate"
              type="range"
              min={1}
              max={20}
              step={0.05}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
            <small>
              <span>1%</span>
              <span>20%</span>
            </small>
          </label>
          <label>
            <span>
              Loan tenure <b>{years} years</b>
            </span>
            <input
              aria-label="EMI tenure"
              type="range"
              min={1}
              max={30}
              step={1}
              value={years}
              onChange={(e) => setYears(Number(e.target.value))}
            />
            <small>
              <span>1 year</span>
              <span>30 years</span>
            </small>
          </label>
          <div className="emi-note">
            <CircleHelp size={14} />
            Reducing-balance calculation. Assumes a constant rate with no
            part-payments, insurance, fees, or taxes.
          </div>
        </div>
      </section>
      <section className="panel emi-result">
        <span className="small-eyebrow">ESTIMATED MONTHLY EMI</span>
        <h2>{rupees(result.payment)}</h2>
        <span className="emi-months">for {years * 12} monthly payments</span>
        <div
          className="emi-donut"
          style={{ "--principal": `${ratio}%` } as React.CSSProperties}
        >
          <span>
            <Calculator size={23} />
          </span>
        </div>
        <div className="emi-breakdown">
          <div>
            <span>
              <i />
              Principal
            </span>
            <b>{money(principal)}</b>
          </div>
          <div>
            <span>
              <i />
              Total interest
            </span>
            <b>{money(result.totalInterest)}</b>
          </div>
          <div>
            <span>Total repayment</span>
            <strong>{money(result.totalPayment)}</strong>
          </div>
        </div>
      </section>
      <section className="panel amortization-panel">
        <div className="panel-head">
          <div>
            <h2>Repayment over time</h2>
            <p>Annual principal, interest, and outstanding balance.</p>
          </div>
          {data.permissions.exportData && (
            <button
              className="btn secondary mini-btn"
              onClick={() =>
                downloadCSV("emi-repayment-plan.csv", [
                  [
                    "Year",
                    "Opening balance (INR)",
                    "Principal paid (INR)",
                    "Interest paid (INR)",
                    "Closing balance (INR)",
                  ],
                  ...result.rows.map((r) => [
                    String(r.year),
                    String(Math.round(r.opening)),
                    String(Math.round(r.principal)),
                    String(Math.round(r.interest)),
                    String(Math.round(r.balance)),
                  ]),
                ])
              }
            >
              <ArrowDownToLine size={13} />
              Export plan
            </button>
          )}
        </div>
        <div className="amortization-bars">
          {result.rows.map((r) => (
            <div
              key={r.year}
              title={`Year ${r.year}: ${rupees(r.balance)} remaining`}
            >
              <span
                style={{
                  height: `${Math.max(2, (r.opening / principal) * 100)}%`,
                }}
              />
              <small>{r.year === 1 || r.year % 5 === 0 ? r.year : ""}</small>
            </div>
          ))}
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Year</th>
                <th>Opening balance</th>
                <th>Principal paid</th>
                <th>Interest paid</th>
                <th>Closing balance</th>
              </tr>
            </thead>
            <tbody>
              {result.rows
                .filter(
                  (r) => r.year === 1 || r.year % 5 === 0 || r.year === years,
                )
                .map((r) => (
                  <tr key={r.year}>
                    <td>Year {r.year}</td>
                    <td>{rupees(r.opening)}</td>
                    <td>{rupees(r.principal)}</td>
                    <td>{rupees(r.interest)}</td>
                    <td>{rupees(r.balance)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
