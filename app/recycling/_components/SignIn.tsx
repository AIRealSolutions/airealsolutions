"use client";

import { useState } from "react";
import { explain, sendCode, verifyCode, type Session } from "../../lib/recycling/factory-client";

/** Email-code sign-in against the Factory's Supabase project. */
export default function SignIn({ onSignedIn, intro, placeholder = "you@yourscrapyard.com" }: { onSignedIn: (s: Session) => void; intro?: string; placeholder?: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function send() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setMsg("Enter a valid email.");
    setBusy(true);
    setMsg("");
    try {
      await sendCode(email);
      setSent(true);
      setMsg("Check your email for a 6-digit code.");
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setMsg("");
    try {
      onSignedIn(await verifyCode(email, code));
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="signin">
      {intro && <p className="note">{intro}</p>}
      <label className="field">
        Email
        <input type="email" autoComplete="email" value={email} disabled={sent} onChange={(e) => setEmail(e.target.value)} placeholder={placeholder} />
      </label>
      {!sent ? (
        <button className="btn btn-dark" type="button" disabled={busy} onClick={send}>
          {busy ? "Sending…" : "Email me a sign-in code"}
        </button>
      ) : (
        <>
          <label className="field">
            6-digit code
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))} />
          </label>
          <div className="row" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button className="btn btn-dark" type="button" disabled={busy || code.length < 6} onClick={verify}>
              {busy ? "Checking…" : "Sign in"}
            </button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => { setSent(false); setCode(""); setMsg(""); }}>
              Use another email
            </button>
          </div>
        </>
      )}
      {msg && <p className="status-msg" role="status">{msg}</p>}
    </div>
  );
}
