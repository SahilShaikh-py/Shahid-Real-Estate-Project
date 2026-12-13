"use client";
import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { useState } from "react";
export default function SignIn({ ready }: { ready: boolean }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="signin-page">
      <div className="signin-card">
        <div className="signin-image">
          <img
            src="/images/palm-grove.jpg"
            alt="Contemporary villa with a private pool"
          />
          <div>
            <span>YOUR REAL ESTATE WORKSPACE</span>
            <h2>
              Every relationship.
              <br />
              One workspace.
            </h2>
          </div>
        </div>
        <div className="signin-form">
          <div className="brand">
            <img src="/estateflow.svg" alt="" />
            <span>EstateFlow</span>
          </div>
          <span className="large-icon mint">
            <LockKeyhole size={20} />
          </span>
          <h1>Welcome back</h1>
          <p>Sign in to your private real estate workspace.</p>
          {ready ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setBusy(true);
                setError("");
                try {
                  const r = await fetch("/api/session", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(Object.fromEntries(f)),
                  });
                  const v = await r.json();
                  if (!r.ok) throw new Error(v.error);
                  window.location.assign("/");
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : "Sign-in failed. Please try again.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="field">
                Email address
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  placeholder="you@yourcompany.com"
                />
              </label>
              <label className="field">
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={512}
                />
              </label>
              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}
              <button className="btn primary full" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
                <ArrowRight size={15} />
              </button>
            </form>
          ) : (
            <div className="form-tip">
              <ShieldCheck size={18} />
              <span>
                Private access is required for live integrations. Your
                administrator must configure CRM_AUTH_ACCOUNTS and
                CRM_SESSION_SECRET on the server before signing in.
              </span>
            </div>
          )}
          <small>
            <ShieldCheck size={13} />
            Your data is scoped to your workspace role.
          </small>
        </div>
      </div>
    </main>
  );
}
