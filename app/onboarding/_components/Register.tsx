"use client";

import { useState } from "react";
import { explain, rpc, saveSession, sendCode, verifyCode, type Session } from "../../lib/recycling/factory-client";
import type { AgentPersona } from "../../lib/onboarding/catalog-data";
import type { IndustryDef } from "../../lib/onboarding/industries";
import AgentFace from "../../lib/onboarding/AgentFace";

export type Registration = { contactName: string; businessName: string; phone: string };

/** Where the visitor came from, saved with the build: UTM tags and the referring site. */
function sourceInfo(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const q = new URLSearchParams(window.location.search);
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref"]) {
      const v = q.get(k);
      if (v) out[k] = v.slice(0, 120);
    }
    if (document.referrer && !document.referrer.startsWith(window.location.origin)) out.referrer = document.referrer.slice(0, 300);
    out.landing = window.location.pathname + window.location.search.slice(0, 200);
  } catch {
    /* ignore */
  }
  return out;
}

/**
 * Every build starts here: the customer registers (name, business, email verified by a 6-digit code) and the build is
 * recorded in factory_onboarding_builds. Signed-in customers only confirm their details.
 */
export default function Register({
  def, agent, path, session, initial, onSession, onRegistered,
}: {
  def: IndustryDef;
  agent: AgentPersona;
  path: string;
  session: Session | null;
  initial: Registration;
  onSession: (s: Session | null) => void;
  onRegistered: (buildId: string, r: Registration) => void;
}) {
  const [r, setR] = useState<Registration>(initial);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  const detailsOk = r.contactName.trim().length >= 2 && r.businessName.trim().length >= 2;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function register(s: Session) {
    const id = await rpc<string>(
      "factory_onboarding_register",
      { p_industry: def.code, p_path: path, p_contact_name: r.contactName.trim(), p_business_name: r.businessName.trim(), p_phone: r.phone.trim() || null, p_source: sourceInfo() },
      s,
    );
    onRegistered(id, r);
  }

  async function send() {
    if (!detailsOk) return setMsg({ text: def.track === "personal" ? "Enter your name and a name for this." : "Enter your name and your business name.", err: true });
    if (!emailOk) return setMsg({ text: "Enter a valid email.", err: true });
    if (!agree) return setMsg({ text: "Please accept the terms to continue.", err: true });
    setBusy(true);
    setMsg(null);
    try {
      await sendCode(email);
      setSent(true);
      setMsg({ text: `We emailed a 6-digit code to ${email.trim()}.` });
    } catch (e) {
      setMsg({ text: explain(e), err: true });
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndStart() {
    setBusy(true);
    setMsg(null);
    try {
      const s = await verifyCode(email, code);
      onSession(s);
      await register(s);
    } catch (e) {
      setMsg({ text: explain(e), err: true });
      setBusy(false);
    }
  }

  async function startSignedIn() {
    if (!session) return;
    if (!detailsOk) return setMsg({ text: def.track === "personal" ? "Enter your name and a name for this." : "Enter your name and your business name.", err: true });
    if (!agree) return setMsg({ text: "Please accept the terms to continue.", err: true });
    setBusy(true);
    setMsg(null);
    try {
      await register(session);
    } catch (e) {
      const text = explain(e);
      if (/sign in/i.test(text)) {
        saveSession(null);
        onSession(null);
      }
      setMsg({ text, err: true });
      setBusy(false);
    }
  }

  return (
    <section className="panel register">
      <span className="eyebrow">{def.icon} {path === "special" ? "Build something special" : path === "agent" ? "Onboarding agent" : `${def.name} onboarding`}</span>
      <h2>Register to start your build</h2>
      <div className="agent-intro">
        <span className="agent-avatar" aria-hidden><AgentFace name={agent.name} /></span>
        <p><strong>{agent.name}</strong>, {agent.title.toLowerCase()}, will work with you. {agent.bio}</p>
      </div>
      <p className="sub">
        Every build is saved to your account, so you can pick up where you left off, and your onboarding agent, knowledge base and free preview stay
        private to you. It takes a minute — no password, just a code by email.
      </p>
      <div className="fields">
        <label className="field">
          Your name
          <input value={r.contactName} autoComplete="name" onChange={(e) => setR({ ...r, contactName: e.target.value })} />
        </label>
        <label className="field">
          {def.track === "personal" ? "Name for this (you or your family)" : "Business name"}
          <input value={r.businessName} autoComplete="organization" onChange={(e) => setR({ ...r, businessName: e.target.value })} />
        </label>
        <label className="field">
          Phone <small>Optional</small>
          <input type="tel" value={r.phone} autoComplete="tel" onChange={(e) => setR({ ...r, phone: e.target.value })} />
        </label>
        {!session && (
          <label className="field">
            Email
            <input type="email" value={email} autoComplete="email" disabled={sent} placeholder={def.track === "personal" ? "you@example.com" : "you@yourbusiness.com"} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
      </div>
      {!sent && (
        <label className="agree">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>Create my account and save this build. Onboarding and the preview are free; nothing is billed without my approval.</span>
        </label>
      )}

      {session ? (
        <>
          <p className="note">
            Signed in{session.user.email ? ` as ${session.user.email}` : ""}.{" "}
            <button type="button" className="chip" onClick={() => { saveSession(null); onSession(null); }}>Use another email</button>
          </p>
          <button className="btn" type="button" disabled={busy} onClick={startSignedIn}>{busy ? "Starting…" : "Start my build →"}</button>
        </>
      ) : !sent ? (
        <button className="btn" type="button" disabled={busy} onClick={send}>{busy ? "Sending…" : "Email me a code"}</button>
      ) : (
        <div className="signin">
          <label className="field">
            6-digit code
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))} />
          </label>
          <div className="row" style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
            <button className="btn" type="button" disabled={busy || code.length < 6} onClick={verifyAndStart}>{busy ? "Starting…" : "Verify and start my build →"}</button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => { setSent(false); setCode(""); setMsg(null); }}>Change email</button>
          </div>
        </div>
      )}
      {msg && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
    </section>
  );
}
