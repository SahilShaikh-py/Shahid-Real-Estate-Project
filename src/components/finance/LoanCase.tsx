"use client";
import { lenderMatches } from "@/lib/loan-eligibility";
import {
  docReadiness,
  profileStrength,
  rateLabel,
  rupees,
} from "@/lib/loan-model";
import { dateLabel, money, timeLabel } from "@/lib/model";
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  FileCheck2,
  History,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { useCRM } from "../context";
import { Avatar, Modal } from "../ui";
import { DocumentChecklist, DocumentTable } from "./DocumentVault";
import LenderMatches from "./LenderMatches";
import {
  AdvisoryNote,
  FinanceEmpty,
  FinanceStatus,
  LenderMark,
} from "./shared";
export default function LoanCase({
  clientId,
  initialTab = "Overview",
}: {
  clientId: number;
  initialTab?: string;
}) {
  const { data, close, open } = useCRM();
  const [tab, setTab] = useState(initialTab);
  const c = data.clients.find((c) => c.id === clientId),
    profile = data.finance.profiles.find((p) => p.clientId === clientId);
  if (!c) return null;
  if (!profile && initialTab === "Documents" && data.permissions.viewVault)
    return (
      <Modal
        title={`${c.name}’s document vault`}
        subtitle="Documents in your accessible client book."
        onClose={close}
        wide
      >
        <div className="modal-body">
          <DocumentTable clientId={clientId} />
        </div>
      </Modal>
    );
  if (!profile)
    return (
      <Modal title="Home-loan assistance" onClose={close}>
        <FinanceEmpty
          title="Start with a short financial intake"
          text={`Record ${c.name}’s loan needs, income, property details and consent to get preliminary lender matches.`}
          action={
            <button
              className="btn primary"
              onClick={() => open({ kind: "loanIntake", clientId })}
            >
              Complete loan intake <ArrowRight size={14} />
            </button>
          }
        />
      </Modal>
    );
  const matches = lenderMatches(profile, data.finance.lenders),
    strong = matches.filter((m) => m.status === "Strong match"),
    best = strong[0];
  const docs = docReadiness(
    profile,
    data.finance.documents.filter((d) => d.clientId === clientId),
  );
  const applications = data.finance.applications.filter(
      (a) => a.clientId === clientId,
    ),
    events = data.finance.events.filter((e) => e.clientId === clientId);
  return (
    <Modal
      title="Client financing desk"
      subtitle="One view of the borrower, lender fit, documents and progress."
      onClose={close}
      wide
      className="finance-case-modal"
    >
      <div className="loan-case-identity">
        <Avatar name={c.name} color={c.color} size={50} />
        <div>
          <small>
            CLIENT #{String(c.id).padStart(4, "0")} ·{" "}
            {profile.purpose.toUpperCase()}
          </small>
          <h2>{c.name}</h2>
          <p>
            <MapPin size={12} />
            {profile.city || "City pending"}
            <span>·</span>
            {profile.employment}
            <span>·</span>
            {profile.age ? `${profile.age} years old` : "Age not provided"}
          </p>
        </div>
        {data.permissions.manageLoans && (
          <button
            className="btn secondary mini-btn"
            onClick={() => open({ kind: "loanIntake", clientId })}
          >
            <Pencil size={13} />
            Edit intake
          </button>
        )}
      </div>
      <div className="loan-case-summary">
        <span>
          <small>Loan requested</small>
          <b>{money(profile.requestedAmount)}</b>
        </span>
        <span>
          <small>Property value</small>
          <b>{money(profile.propertyValue)}</b>
        </span>
        <span>
          <small>Preferred tenure</small>
          <b>{profile.tenureYears} years</b>
        </span>
        <span>
          <small>Preliminary matches</small>
          <b className="text-green">{strong.length} lenders</b>
        </span>
      </div>
      <div className="tabs finance-case-tabs">
        {["Overview", "Lender matches", "Documents", "Applications"].map(
          (t) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
              {t === "Lender matches" && <small>{strong.length}</small>}
              {t === "Documents" && (
                <small>
                  {docs.verified}/{docs.total}
                </small>
              )}
            </button>
          ),
        )}
      </div>
      <div className="finance-case-body">
        {tab === "Lender matches" ? (
          <LenderMatches profile={profile} />
        ) : tab === "Documents" ? (
          <>
            {data.permissions.viewVault ? (
              <>
                <div className="case-document-actions">
                  <p>
                    <ShieldCheck size={13} />
                    Only verified, unexpired documents count toward readiness.
                  </p>
                  {data.permissions.uploadDocuments && (
                    <button
                      className="btn primary mini-btn"
                      onClick={() => open({ kind: "documentUpload", clientId })}
                    >
                      Add document
                    </button>
                  )}
                </div>
                <DocumentChecklist clientId={clientId} profile={profile} />
                <DocumentTable clientId={clientId} />
              </>
            ) : (
              <FinanceEmpty
                title="Vault access is restricted"
                text="Ask your administrator for View document vault permission."
              />
            )}
          </>
        ) : tab === "Applications" ? (
          <>
            <div className="case-application-intro">
              <h3>Locally tracked applications</h3>
              <p>
                Create a draft from Lender matches. Stage updates record work
                completed with the lender; nothing is submitted automatically.
              </p>
            </div>
            {applications.map((a) => {
              const l = data.finance.lenders.find((l) => l.id === a.lenderId);
              return (
                <button
                  key={a.id}
                  className="case-application-row"
                  onClick={() => open({ kind: "loanApplication", id: a.id })}
                >
                  {l && <LenderMark lender={l} />}
                  <span>
                    <b>{l?.name}</b>
                    <small>
                      {a.reference || `Local draft #${a.id}`} ·{" "}
                      {money(a.requestedAmount)}
                    </small>
                  </span>
                  <FinanceStatus value={a.status} />
                  <ArrowUpRight size={14} />
                </button>
              );
            })}
            {!applications.length && (
              <FinanceEmpty
                title="No lender applications yet"
                text="Compare lenders and create a draft for a strong policy match."
                action={
                  <button
                    className="btn secondary"
                    onClick={() => setTab("Lender matches")}
                  >
                    Explore lender matches <ArrowRight size={13} />
                  </button>
                }
              />
            )}
          </>
        ) : (
          <>
            <div className="loan-profile-overview">
              <section className="loan-borrower-card">
                <h3>Borrower snapshot</h3>
                <div className="borrower-grid">
                  <span>
                    <small>Net monthly income</small>
                    <b>
                      {profile.monthlyIncome
                        ? rupees(profile.monthlyIncome)
                        : "Not provided"}
                    </b>
                  </span>
                  <span>
                    <small>Existing monthly EMIs</small>
                    <b>{rupees(profile.existingEmi)}</b>
                  </span>
                  <span>
                    <small>Self-declared credit score</small>
                    <b>{profile.creditScore || "Not provided"}</b>
                  </span>
                  <span>
                    <small>Work / business history</small>
                    <b>
                      {profile.employmentMonths
                        ? `${profile.employmentMonths} months`
                        : "Not provided"}
                    </b>
                  </span>
                  <span>
                    <small>Co-applicant income</small>
                    <b>
                      {profile.coApplicantIncome
                        ? rupees(profile.coApplicantIncome)
                        : "No co-applicant income"}
                    </b>
                  </span>
                  <span>
                    <small>Property / purpose</small>
                    <b>
                      {profile.propertyType} · {profile.purpose}
                    </b>
                  </span>
                </div>
                <div
                  className={`loan-consent-status ${profile.consent ? "ok" : ""}`}
                >
                  <ShieldCheck size={13} />
                  {profile.consent
                    ? "Loan assessment consent recorded"
                    : "Client consent is still needed"}
                </div>
              </section>
              <aside className="case-readiness">
                <h3>Case readiness</h3>
                <div>
                  <span>Financial intake</span>
                  <b>{profileStrength(profile)}%</b>
                </div>
                <span className="readiness-meter">
                  <i style={{ width: `${profileStrength(profile)}%` }} />
                </span>
                <div>
                  <span>Verified documents</span>
                  <b>{docs.percent}%</b>
                </div>
                <span className="readiness-meter">
                  <i style={{ width: `${docs.percent}%` }} />
                </span>
                <div>
                  <span>Lender fit</span>
                  <b>
                    {strong.length} {strong.length === 1 ? "match" : "matches"}
                  </b>
                </div>
                <button
                  className="btn secondary full"
                  onClick={() => setTab("Documents")}
                >
                  Review document checklist <ArrowRight size={12} />
                </button>
              </aside>
            </div>
            {best ? (
              <button
                className="case-top-match"
                onClick={() => setTab("Lender matches")}
              >
                <span className="large-icon mint">
                  <Sparkles size={20} />
                </span>
                <span>
                  <small>TOP POLICY FIT</small>
                  <b>{best.lender.name}</b>
                  <em>
                    {rateLabel(best.lender.rateBps)} indicative interest ·{" "}
                    {rupees(best.emi)} estimated EMI
                  </em>
                </span>
                <span className="soft-badge green">{best.score}% fit</span>
                <ArrowRight size={16} />
              </button>
            ) : (
              <div className="loan-intake-warning">
                <Clock3 size={17} />
                <span>
                  <b>
                    {profileStrength(profile) < 100
                      ? "A few details are still missing"
                      : "The current request needs adjustment"}
                  </b>
                  <p>
                    Open Lender matches to see missing information or which
                    norms the request falls outside.
                  </p>
                </span>
                <button
                  className="text-action"
                  onClick={() => setTab("Lender matches")}
                >
                  View checks <ArrowRight size={12} />
                </button>
              </div>
            )}
            {profile.notes && (
              <div className="client-notes">
                <b>Loan advisor notes</b>
                <p>{profile.notes}</p>
              </div>
            )}
            <div className="finance-case-section">
              <h3>Financing activity</h3>
              <small>Last updated {dateLabel(profile.updatedAt)}</small>
            </div>
            <div className="loan-activity-list">
              {events.slice(0, 6).map((e) => (
                <div key={e.id}>
                  <span className="notice-icon neutral">
                    {e.kind === "document" ? (
                      <FileCheck2 size={14} />
                    ) : (
                      <History size={14} />
                    )}
                  </span>
                  <span>
                    <p>{e.body}</p>
                    <small>
                      {e.actorName} · {dateLabel(e.createdAt)} at{" "}
                      {timeLabel(e.createdAt)}
                    </small>
                  </span>
                </div>
              ))}
            </div>
            <AdvisoryNote compact />
          </>
        )}
      </div>
    </Modal>
  );
}
