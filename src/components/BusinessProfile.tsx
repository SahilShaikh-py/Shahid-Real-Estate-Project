"use client";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  Clock3,
  Copy,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Store,
  UserRoundCheck,
  Wand2,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useCRM } from "./context";
import { Heading } from "./WorkPages";

const field = (
  label: string,
  name: string,
  value: string,
  opts: {
    placeholder?: string;
    required?: boolean;
    type?: string;
    wide?: boolean;
    hint?: string;
  } = {},
) => (
  <label className={`field ${opts.wide ? "wide" : ""}`} key={name}>
    {label}
    <input
      name={name}
      defaultValue={value}
      placeholder={opts.placeholder}
      required={opts.required}
      type={opts.type}
      maxLength={300}
    />
    {opts.hint && <small>{opts.hint}</small>}
  </label>
);

export default function BusinessProfilePage() {
  const { data, act, busy, go, notify } = useCRM();
  const b = data.business;
  const canEdit = data.permissions.manageBusiness;
  const [copied, setCopied] = useState("");
  const [completed, setCompleted] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const scores =
    ([
      b.name,
      b.legalName,
      b.phone,
      b.whatsapp,
      b.email,
      b.address,
      b.city,
      b.serviceAreas,
      b.primaryFocus,
      b.hours,
      b.about,
    ].filter((v) => String(v || "").trim().length > 1).length /
      11) *
    100;
  const webhook = `${origin}/api/incoming/whatsapp`;
  const [seenKey, setSeenKey] = useState(`${b.whatsappStatus}|${b.name}`);
  if (seenKey !== `${b.whatsappStatus}|${b.name}`) {
    setSeenKey(`${b.whatsappStatus}|${b.name}`);
    setCompleted(false);
  }
  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      notify("Copied to clipboard");
      setTimeout(() => setCopied(""), 1800);
    } catch {
      notify("Select and copy the value shown.");
    }
  };
  return (
    <div className="page-enter">
      <Heading
        title="Business profile"
        description="Tell us about your business once — EstateFlow configures the workflow around it."
      >
        <span
          className={`status-pill ${b.whatsappStatus === "Connected" ? "enabled" : b.whatsappStatus === "Auto-configured" ? "ready" : ""}`}
        >
          {b.whatsappStatus === "Connected"
            ? "WhatsApp connected"
            : b.whatsappStatus === "Auto-configured"
              ? "WhatsApp auto-configured"
              : "WhatsApp not configured"}
        </span>
      </Heading>
      <section className="business-hero">
        <div className="business-hero-main">
          <span className="business-monogram">
            {b.name.trim().charAt(0).toUpperCase() || "E"}
          </span>
          <div>
            <div className="hero-eyebrow">
              <i />
              BUSINESS IDENTITY
            </div>
            <h2>{b.name || "Complete your business profile"}</h2>
            <p>
              {b.about ||
                "Your brand details power WhatsApp replies, property matching, and smart lead routing."}
            </p>
            <div className="business-meta">
              <span>
                <MapPin size={13} />
                {b.city || "City not set"}
              </span>
              <span>
                <Clock3 size={13} />
                {b.hours}
              </span>
              <span>
                <Store size={13} />
                {b.businessType}
              </span>
            </div>
          </div>
        </div>
        <div className="completion-card">
          <div
            className="completion-ring"
            style={
              {
                "--pct": `${Math.max(0, Math.min(100, scores))}`,
              } as React.CSSProperties
            }
          >
            <b>{b.completion}%</b>
          </div>
          <div>
            <b>Profile strength</b>
            <p>
              {b.completion === 100
                ? "Your business profile is complete."
                : "A complete profile makes every automatic reply feel personal."}
            </p>
            <small>
              {b.rera
                ? "RERA details on file"
                : "Add your RERA / registration ID"}
            </small>
          </div>
        </div>
      </section>

      <div className="business-layout">
        <form
          className="business-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            const res = await act("business.save", { ...f, autoAssign: true });
            if (res.ok) setCompleted(true);
          }}
        >
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Business identity</h2>
                <p>The name and details your clients will see.</p>
              </div>
              <span className="panel-icon">
                <Building2 size={17} />
              </span>
            </div>
            <fieldset disabled={!canEdit || busy} className="settings-fields">
              <div className="form-grid">
                {field("Business name", "name", b.name, {
                  required: true,
                  placeholder: "Horizon Realty",
                })}
                {field("Legal entity name", "legalName", b.legalName, {
                  placeholder: "Horizon Realty LLP",
                })}
                <label className="field">
                  Business type
                  <select name="businessType" defaultValue={b.businessType}>
                    <option>Real estate agency</option>
                    <option>Property developer</option>
                    <option>Independent advisor</option>
                    <option>Channel partner</option>
                    <option>Property management</option>
                  </select>
                </label>
                {field("RERA / registration ID", "rera", b.rera, {
                  placeholder: "PRM/KA/RERA/1251/…",
                })}
              </div>
              <label className="field">
                About your business
                <textarea
                  name="about"
                  defaultValue={b.about}
                  rows={3}
                  maxLength={800}
                  placeholder="What kind of homes and clients do you specialize in?"
                />
                <small>
                  Used to personalize your automated WhatsApp conversations.
                </small>
              </label>
            </fieldset>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Contact & service area</h2>
                <p>How clients reach you and where you operate.</p>
              </div>
              <span className="panel-icon">
                <MapPin size={17} />
              </span>
            </div>
            <fieldset disabled={!canEdit || busy} className="settings-fields">
              <div className="form-grid">
                {field("Business phone", "phone", b.phone, {
                  placeholder: "+91 80 4123 8890",
                })}
                {field("WhatsApp number", "whatsapp", b.whatsapp, {
                  required: true,
                  placeholder: "+91 98450 22118",
                })}
                {field("Business email", "email", b.email, {
                  type: "email",
                  placeholder: "hello@yourbusiness.com",
                })}
                {field("Website", "website", b.website, {
                  placeholder: "https://yourbusiness.com",
                })}
                {field("Operating city", "city", b.city, {
                  required: true,
                  placeholder: "Bengaluru",
                })}
                {field("Working hours", "hours", b.hours, {
                  placeholder: "Mon–Sat, 9:30 AM – 7:00 PM",
                })}
              </div>
              <label className="field">
                Office address
                <input
                  name="address"
                  defaultValue={b.address}
                  placeholder="Street, area, city"
                />
              </label>
              <div className="form-grid">
                {field("Service areas", "serviceAreas", b.serviceAreas, {
                  required: true,
                  placeholder: "Whitefield, Hebbal, Sarjapur",
                  hint: "Comma-separated. Used for matching and location-based routing.",
                })}
                {field("Primary focus", "primaryFocus", b.primaryFocus, {
                  placeholder: "Residential homes",
                })}
              </div>
            </fieldset>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Lead routing</h2>
                <p>
                  Choose how new enquiries reach your advisors automatically.
                </p>
              </div>
              <span className="panel-icon">
                <UserRoundCheck size={17} />
              </span>
            </div>
            <fieldset disabled={!canEdit || busy} className="settings-fields">
              <div className="routing-options">
                {[
                  {
                    value: "Round robin",
                    title: "Round robin",
                    text: "Share new enquiries across active advisors by current workload.",
                    Icon: Sparkles,
                  },
                  {
                    value: "Location match",
                    title: "Location match",
                    text: "Route to advisors whose service areas cover the client’s preferred location.",
                    Icon: MapPin,
                  },
                  {
                    value: "Manual queue",
                    title: "Manual queue",
                    text: "Hold new enquiries for an administrator to assign deliberately.",
                    Icon: ShieldCheck,
                  },
                ].map(({ value, title, text, Icon }) => (
                  <label
                    key={value}
                    className={`routing-card ${b.assignmentStrategy === value ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="assignmentStrategy"
                      value={value}
                      defaultChecked={b.assignmentStrategy === value}
                    />
                    <span className="route-icon">
                      <Icon size={17} />
                    </span>
                    <span>
                      <b>{title}</b>
                      <small>{text}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <div className="business-save">
            <div>
              <b>
                <Wand2 size={15} />
                Save once. Automate the rest.
              </b>
              <span>
                Saving applies WhatsApp qualification, matching, and reminder
                copy from these details.
              </span>
            </div>
            <button
              className="btn primary"
              disabled={!canEdit || busy}
              type="submit"
            >
              <Zap size={15} />
              {busy ? "Applying…" : "Save & auto-configure WhatsApp"}
            </button>
          </div>
        </form>

        <aside className="automation-preview">
          <section className="panel auto-card">
            <div className="auto-card-head">
              <span className="integration-symbol">
                <MessageCircle size={22} color="#15936b" />
              </span>
              <div>
                <b>WhatsApp autopilot</b>
                <small>{b.whatsappStatus}</small>
              </div>
              <span
                className={`status-pill ${b.whatsappStatus === "Connected" ? "enabled" : b.whatsappStatus === "Auto-configured" ? "ready" : ""}`}
              >
                {b.whatsappStatus === "Not configured"
                  ? "Waiting"
                  : b.whatsappStatus === "Connected"
                    ? "Live"
                    : "Ready"}
              </span>
            </div>
            <p className="auto-intro">
              {canEdit
                ? "Your business details are all we need. Save to generate the WhatsApp routing, welcome flow, and reminder copy."
                : "Your administrator controls the business profile and WhatsApp configuration."}
            </p>
            <div className={`setup-checklist ${completed ? "done" : ""}`}>
              {[
                ["Business identity", b.name && b.about],
                ["WhatsApp number", b.whatsapp],
                ["Service areas", b.serviceAreas],
                ["Verification token", b.whatsappVerifyToken],
                ["Welcome conversation", b.whatsappWelcome],
                ["No-reply reminder", b.whatsappFollowup],
              ].map(([label, done]) => (
                <div key={String(label)} className={done ? "done" : ""}>
                  <span>{done ? <Check size={11} /> : <span />}</span>
                  {label}
                </div>
              ))}
            </div>
            {b.whatsappVerifyToken ? (
              <div className="auto-config">
                <div className="auto-field">
                  <small>Webhook URL</small>
                  <div>
                    <code>{webhook}</code>
                    <button
                      aria-label="Copy webhook URL"
                      onClick={() => copy(webhook, "hook")}
                    >
                      {copied === "hook" ? (
                        <Check size={13} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                  </div>
                </div>
                <div className="auto-field">
                  <small>Verify token (auto-generated)</small>
                  <div>
                    <code>{b.whatsappVerifyToken.slice(0, 12)}••••••••</code>
                    <button
                      aria-label="Copy verify token"
                      onClick={() => copy(b.whatsappVerifyToken, "token")}
                    >
                      {copied === "token" ? (
                        <Check size={13} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                  </div>
                </div>
                <div className="auto-field">
                  <small>Live credentials</small>
                  <div>
                    <code>
                      {data.connections.WhatsApp
                        ? "Connected in environment"
                        : "Add in deployment secrets"}
                    </code>
                  </div>
                </div>
              </div>
            ) : (
              <div className="auto-empty">
                <Sparkles size={17} />
                <span>
                  Save your business details to unlock an instant WhatsApp
                  setup.
                </span>
              </div>
            )}
            <div className="auto-preview">
              <small>
                <MessageCircle size={12} />
                WELCOME MESSAGE PREVIEW
              </small>
              <p>
                {(
                  b.whatsappWelcome ||
                  `Hi {name}! Thank you for contacting ${b.name || "our team"}. Could you share your budget, preferred area, and required bedrooms?`
                ).replaceAll("{name}", "Aarav")}
              </p>
              <span className="preview-foot">
                <BadgeCheck size={12} />
                Qualification · Matching · Visit booking
              </span>
            </div>
            {b.whatsappFollowup && (
              <div className="auto-followup">
                <small>2-day reminder</small>
                <p>{b.whatsappFollowup.replaceAll("{name}", "Aarav")}</p>
              </div>
            )}
            <button
              className="btn secondary full"
              onClick={() => go("Integrations")}
            >
              Open integration center <ArrowRight size={14} />
            </button>
          </section>
          <section className="panel trust-card">
            <ShieldCheck size={20} />
            <div>
              <b>Built for consent-first outreach</b>
              <p>
                Automated reminders only go to opted-in contacts. Sample leads
                stay as drafts, and STOP replies opt out instantly.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
