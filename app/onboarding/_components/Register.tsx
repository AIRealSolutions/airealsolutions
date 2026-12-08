"use client";

import { useEffect, useState } from "react";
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

type Quote = { cost: number; balance: number; contact_name: string | null; business_name: string | null; phone: string | null };

/**
 * Every build starts here. New customers register (name, business, email verified by a 6-digit code); signed-in
 * customers start a new build with one click (factory_onboarding_start reuses their details). The first build is
 * free; each later build costs Factory Credits, shown before they start.
 */
export default function Register({
  def, agent, path, session, initial, onSession, onSignOut, onRegistered,
}: {
  def: IndustryDef;
  agent: AgentPersona;
  path: string;
  session: Session | null;
  initial: Registration;
  onSession: (s: Session | null) => void;
  /** Signing out on purpose: also clears this browser's onboarding answers. */
  onSignOut: () => void;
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

  if (session) return <StartSignedIn def={def} agent={agent} path={path} session={session} initial={initial} onSession={onSession} onSignOut={onSignOut} onRegistered={onRegistered} />;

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
        <label className="field">
          Email
          <input type="email" value={email} autoComplete="email" disabled={sent} placeholder={def.track === "personal" ? "you@example.com" : "you@yourbusiness.com"} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>
      {!sent && (
        <label className="agree">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>Create my account and save this build. Onboarding and the preview are free; nothing is billed without my approval.</span>
        </label>
      )}

      {!sent ? (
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

/** Signed-in customers: no registration form, just start the build (credits charged for repeat builds). */
function StartSignedIn({
  def, agent, path, session, initial, onSession, onSignOut, onRegistered,
}: {
  def: IndustryDef;
  agent: AgentPersona;
  path: string;
  session: Session;
  initial: Registration;
  onSession: (s: Session | null) => void;
  onSignOut: () => void;
  onRegistered: (buildId: string, r: Registration) => void;
}) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  useEffect(() => {
    rpc<Quote[]>("factory_onboarding_start_quote", {}, session)
      .then((rows) => setQuote(rows?.[0] ?? null))
      .catch(() => setQuoteFailed(true));
  }, [session]);

  const cost = quote ? Number(quote.cost) : null;
  const balance = quote ? Number(quote.balance) : null;
  const short = cost != null && balance != null && cost > 0 && balance < cost;

  async function start() {
    setBusy(true);
    setMsg(null);
    try {
      const contactName = initial.contactName.trim() || quote?.contact_name || "";
      const businessName = initial.businessName.trim() || quote?.business_name || "";
      const phone = initial.phone.trim() || quote?.phone || "";
      const id = await rpc<string>(
        "factory_onboarding_start",
        { p_industry: def.code, p_path: path, p_contact_name: contactName || null, p_business_name: businessName || null, p_phone: phone || null, p_source: sourceInfo() },
        session,
      );
      onRegistered(id, { contactName: contactName || quote?.contact_name || "", businessName, phone });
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
      <h2>Start a new build</h2>
      <div className="agent-intro">
        <span className="agent-avatar" aria-hidden><AgentFace name={agent.name} /></span>
        <p><strong>{agent.name}</strong>, {agent.title.toLowerCase()}, will work with you. {agent.bio}</p>
      </div>
      <p className="sub">
        You&apos;re signed in{session.user.email ? ` as ${session.user.email}` : ""}, so there&apos;s nothing to register. Your details carry over from your
        account, and you can change them in the first step.
      </p>
      <p className="note">
        {cost == null
          ? quoteFailed ? "Repeat builds use Factory Credits from your wallet." : "Checking your credits…"
          : cost === 0
            ? "Your first build is free."
            : `Starting a new build uses ${cost.toLocaleString()} Factory Credits. Your balance: ${Number(balance).toLocaleString()} credits.`}
      </p>
      {short && (
        <p className="status-msg err" role="status">
          You need {cost} credits to start another build. <a href="/factory/dashboard">Add credits in your Factory account</a>, then come back.
        </p>
      )}
      <div className="row" style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
        <button className="btn" type="button" disabled={busy || short || (cost == null && !quoteFailed)} onClick={start}>
          {busy ? "Starting…" : cost ? `Start my build (${cost} credits) →` : "Start my build →"}
        </button>
        <button type="button" className="chip" disabled={busy} onClick={onSignOut}>Use another email</button>
      </div>
      {msg && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
    </section>
  );
}
