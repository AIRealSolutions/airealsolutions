"use client";

// "My YardBoost": the yard's own project page. Build the AI preview, ask for a revision, add or remove add-ons, then
// launch and pay. Everything runs as the signed-in owner against the Factory's own agents and database.

import { useCallback, useEffect, useMemo, useState } from "react";
import { credits, estimate, usd, type Catalog, type VerticalPackage } from "../../lib/recycling/catalog";
import { checkoutQuote } from "../../lib/recycling/checkout";
import { explain, FactoryError, loadSession, rest, rpc, type Session } from "../../lib/recycling/factory-client";
import { loadCatalog } from "../../lib/recycling/load-catalog";
import SignIn from "./SignIn";

type ProjectStatus = {
  project_id: string;
  name: string;
  slug: string;
  stage: string;
  progress: number;
  next_action: string | null;
  vertical: string | null;
  packages: string[] | null;
  usage_tier: string | null;
  launch_status?: "preview" | "checkout" | "paid" | "building" | "live";
  paid_at?: string | null;
  invoice?: { number: string; status: string; total_cents: number; balance_cents: number; pay_token: string } | null;
  free_phase: boolean;
  free_site_spec_runs: number | null;
  site_spec_runs_used: number;
  running?: boolean;
  site_spec: { version: number; status: string; source: string; created_at: string } | null;
  approved_site_spec_version: number | null;
  revisions?: number;
  credit_balance: number;
};

type Step = "" | "plan" | "design" | "saving";

/** Call a Factory API route as the signed-in user. */
async function api<T>(path: string, session: Session, body: object): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new FactoryError(d?.error || `Request failed (${r.status}).`, r.status);
  return d as T;
}

const patch = (path: string, session: Session, body: object) =>
  rest(path, session, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(body) });

function friendly(e: unknown): string {
  const m = explain(e);
  if (/credits/i.test(m)) return "Your free AI preview and revision are used. Launch your system below and further changes are part of your build — or buy credits in your Factory account.";
  return m;
}

export default function Status() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [projectId, setProjectId] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [st, setSt] = useState<ProjectStatus | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState<Step>("");
  const [msg, setMsg] = useState<{ text: string; err?: boolean; where: "ai" | "plan" | "pay" } | null>(null);
  const [notes, setNotes] = useState("");
  const [upsells, setUpsells] = useState<string[]>([]);
  const [tier, setTier] = useState("");
  const [dirty, setDirty] = useState(false);
  const [frameKey, setFrameKey] = useState(0);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setProjectId(q.get("project") || "");
    setIsNew(q.get("new") === "1");
    loadSession().then(setSession);
    loadCatalog().then(setCatalog).catch(() => setCatalog(null));
  }, []);

  const load = useCallback(async () => {
    if (!session || !projectId) return;
    try {
      const r = await rpc<ProjectStatus>("factory_vertical_project_status", { p_project: projectId }, session);
      setSt(r);
      setError("");
      return r;
    } catch (e) {
      setError(explain(e));
    }
  }, [session, projectId]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    return () => window.clearInterval(t);
  }, [load]);

  // Keep the upgrade toggles in step with the saved plan until the owner changes them.
  useEffect(() => {
    if (!st || !catalog || dirty) return;
    const saved = st.packages ?? [];
    setUpsells(catalog.packages.filter((p) => (p.kind === "agent" || p.kind === "operations") && saved.includes(p.code)).map((p) => p.code));
    setTier(catalog.packages.find((p) => p.kind === "usage" && saved.includes(p.code))?.code ?? "");
  }, [st, catalog, dirty]);

  const est = useMemo(() => (catalog ? estimate(catalog, upsells, tier) : null), [catalog, upsells, tier]);
  const quote = useMemo(() => (catalog && st ? checkoutQuote(catalog, [...upsells, ...(tier ? [tier] : []), ...catalog.packages.filter((p) => p.kind === "base").map((p) => p.code)], st.name) : null), [catalog, st, upsells, tier]);

  if (session === undefined) return <div className="center"><p className="note">Loading…</p></div>;
  if (!projectId) {
    return (
      <div className="center"><div className="panel"><h2>No project selected</h2><p><a href="/recycling/start">Start the wizard</a> to design your yard's system.</p></div></div>
    );
  }
  if (!session) {
    return (
      <div className="center"><div className="panel"><h2>Sign in to see your project</h2><SignIn onSignedIn={setSession} intro="Use the email you signed up with." /></div></div>
    );
  }
  if (error && !st) return <div className="center"><div className="panel"><h2>Can't open this project</h2><p>{error}</p></div></div>;
  if (!st) return <div className="center"><p className="note">Loading your project…</p></div>;

  const launch = st.launch_status ?? "preview";
  const paid = launch === "paid" || launch === "building" || launch === "live";
  const aiDone = st.site_spec?.source === "site_agent" || st.site_spec_runs_used > 0;
  const freeRuns = st.free_site_spec_runs ?? 0;
  const freeLeft = st.free_phase ? Math.max(0, freeRuns - st.site_spec_runs_used) : 0;
  const shownVersion = st.site_spec?.version ?? 1;
  const previewUrl = `/preview/${encodeURIComponent(st.slug)}?v=${shownVersion}`;
  const busy = step !== "" || !!st.running;

  async function runAi(revision: boolean) {
    if (!session || !st) return;
    setMsg(null);
    try {
      if (revision) {
        if (notes.trim().length < 3) return setMsg({ text: "Tell us what to change first.", err: true, where: "ai" });
        await rpc("factory_vertical_request_revision", { p_project: st.project_id, p_notes: notes }, session);
      }
      // 1. Product plan (Spec Agent), then approve it.
      setStep("plan");
      const syn = await api<{ synthesis: { id: string; version: number } }>("/api/factory/synthesis", session, { project: st.slug });
      const now = new Date().toISOString();
      await patch(`factory_product_syntheses?id=eq.${syn.synthesis.id}`, session, { status: "approved", approved_at: now });
      await patch(`factory_product_syntheses?project_id=eq.${st.project_id}&status=eq.approved&version=lt.${syn.synthesis.version}`, session, { status: "superseded" });
      // 2. Site design (Site Agent), then approve it so it is the version shown.
      setStep("design");
      const spec = await api<{ spec: { id: string; version: number } }>("/api/factory/site-spec", session, { project: st.slug, mode: "ai" });
      setStep("saving");
      await patch(`factory_site_specs?project_id=eq.${st.project_id}&status=eq.approved&version=neq.${spec.spec.version}`, session, { status: "superseded" });
      await patch(`factory_site_specs?id=eq.${spec.spec.id}`, session, { status: "approved", approved_at: new Date().toISOString() });
      await rest("factory_project_events", session, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ project_id: st.project_id, event_type: "site_spec.approved", detail: { version: spec.spec.version, by: "owner" } }) });
      setNotes("");
      setMsg({ text: revision ? "Your revision is ready — see the preview above." : "Your AI preview is ready — see it above.", where: "ai" });
    } catch (e) {
      setMsg({ text: friendly(e), err: true, where: "ai" });
    } finally {
      setStep("");
      await load();
      setFrameKey((k) => k + 1);
    }
  }

  async function savePlan() {
    if (!session || !st || !est) return;
    setStep("saving");
    setMsg(null);
    try {
      await rpc("factory_vertical_update_packages", {
        p_project: st.project_id, p_packages: upsells, p_usage_tier: tier || null,
        p_estimate: { ...est, lines: est.lines.map((l) => ({ code: l.code, monthly_usd: l.monthly_usd, setup_credits: l.setup_credits })) },
      }, session);
      setDirty(false);
      setMsg({ text: "Your plan is updated.", where: "plan" });
      await load();
    } catch (e) {
      setMsg({ text: explain(e), err: true, where: "plan" });
    } finally {
      setStep("");
    }
  }

  async function checkout() {
    if (!session || !st) return;
    if (dirty) await savePlan();
    setStep("saving");
    setMsg(null);
    try {
      const r = await api<{ pay_url: string }>("/api/recycling/checkout", session, { project: st.project_id });
      window.location.href = r.pay_url;
    } catch (e) {
      setMsg({ text: explain(e), err: true, where: "pay" });
      setStep("");
    }
  }

  const toggle = (code: string) => {
    setDirty(true);
    setUpsells((u) => (u.includes(code) ? u.filter((x) => x !== code) : [...u, code]));
  };
  const pkgs = (kind: VerticalPackage["kind"]) => catalog?.packages.filter((p) => p.kind === kind) ?? [];

  return (
    <div className="center" style={{ maxWidth: 1000 }}>
      {isNew && (
        <div className="free-badge" style={{ marginBottom: "1rem" }}>
          <strong>Your project is ready.</strong> Below is your instant preview. Build the AI version and one revision for free — you only pay when you launch.
        </div>
      )}
      <h1 style={{ fontSize: "2rem", marginBottom: "0.2rem" }}>{st.name}</h1>
      <p className="note">
        {paid ? "Paid — we're building your system." : launch === "checkout" ? "Waiting for payment." : "Preview stage — free until you launch."}
      </p>

      {/* 1. Preview */}
      <section className="panel" style={{ marginTop: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "0.8rem", flexWrap: "wrap", alignItems: "baseline" }}>
          <h2 style={{ margin: 0 }}>Your site preview</h2>
          <span className="note">
            Version {shownVersion} · {st.site_spec?.source === "site_agent" ? "designed by AI" : "instant preview"} ·{" "}
            <a href={previewUrl} target="_blank" rel="noreferrer">Open full screen ↗</a>
          </span>
        </div>
        <iframe key={frameKey} src={previewUrl} title="Your site preview" className="yb-frame" loading="lazy" />
        <p className="note">Forms in the preview really work. Prices are demo prices until you launch.</p>
      </section>

      {/* 2. Build with AI / revise */}
      {!paid && (
        <section className="panel" style={{ marginTop: "1rem" }}>
          {!aiDone ? (
            <>
              <h2>Build my AI preview <span className="tag">Free</span></h2>
              <p className="sub">Our agents read everything you told us, write your product plan and design your site. Takes about 2–4 minutes.</p>
              <button className="btn" type="button" disabled={busy || freeLeft === 0} onClick={() => runAi(false)}>
                {busy ? "Working…" : "Build my AI preview"}
              </button>
            </>
          ) : (
            <>
              <h2>Want changes? {freeLeft > 0 && <span className="tag">{freeLeft} free revision{freeLeft === 1 ? "" : "s"} left</span>}</h2>
              <label className="field">
                Tell us what to change
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="e.g. Lead with 'We buy junk cars', add our Saturday hours, make the price board the first thing people see…" />
              </label>
              <p style={{ marginTop: "0.7rem" }}>
                <button className="btn btn-dark" type="button" disabled={busy || notes.trim().length < 3} onClick={() => runAi(true)}>
                  {busy ? "Working…" : freeLeft > 0 ? "Revise my preview — free" : "Revise my preview (uses credits)"}
                </button>
              </p>
              {freeLeft === 0 && <p className="note">Your free revision is used. Further changes are included once you launch.</p>}
            </>
          )}
          {msg?.where === "ai" && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
          {busy && (
            <p className="status-msg" role="status">
              {step === "plan" ? "1/2 Writing your product plan…" : step === "design" ? "2/2 Designing your site…" : step === "saving" ? "Saving…" : "Your agents are working…"} Keep this page open.
            </p>
          )}
        </section>
      )}

      {/* 3. Plan and upgrades */}
      {catalog && est && (
        <section className="panel" style={{ marginTop: "1rem" }}>
          <h2>Your plan & upgrades</h2>
          <p className="sub">The base plan is included. Add or remove upgrades any time{paid ? " — changes after launch are billed with your monthly plan" : ""}.</p>
          {(["agent", "operations"] as const).map((kind) => (
            <div key={kind}>
              <h3 style={{ marginTop: "1rem" }}>{kind === "agent" ? "AI agents" : "Yard operations"}</h3>
              {pkgs(kind).map((p) => (
                <button key={p.code} type="button" className="pkg" aria-pressed={upsells.includes(p.code)} onClick={() => toggle(p.code)} disabled={paid}>
                  <span className="box">{upsells.includes(p.code) ? "✓" : ""}</span>
                  <span><strong>{p.name}</strong>{p.needs_approval && <span className="tag">You approve</span>}<p>{p.summary}</p></span>
                  <span className="cost">+{usd(p.monthly_price_cents / 100)}/mo<small>{credits(p.setup_credits)} setup</small></span>
                </button>
              ))}
            </div>
          ))}
          <h3 style={{ marginTop: "1rem" }}>AI usage</h3>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={tier === ""} disabled={paid} onClick={() => { setDirty(true); setTier(""); }}>Pay as you go</button>
            {pkgs("usage").map((p) => (
              <button key={p.code} type="button" className="chip" aria-pressed={tier === p.code} disabled={paid} onClick={() => { setDirty(true); setTier(p.code); }}>
                {p.name.replace("AI usage: ", "")} · {usd(p.monthly_price_cents / 100)}/mo
              </button>
            ))}
          </div>
          {dirty && !paid && (
            <p style={{ marginTop: "0.9rem" }}>
              <button className="btn btn-ghost" type="button" disabled={busy} onClick={savePlan}>Save plan changes</button>
            </p>
          )}
          {msg?.where === "plan" && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
        </section>
      )}

      {/* 4. Launch & pay */}
      {quote && est && (
        <section className="panel" style={{ marginTop: "1rem", borderColor: paid ? "var(--green)" : "var(--amber)" }}>
          {paid ? (
            <>
              <h2>✓ Paid — your build is underway</h2>
              <p>{st.next_action}</p>
              <p className="note">Invoice {st.invoice?.number}. Your build credits are in your account ({credits(st.credit_balance)}). We'll email you when your system is live on your domain.</p>
            </>
          ) : (
            <>
              <h2>Love it? Launch your system</h2>
              <p className="sub">Pay once for development, plus your first month. We build the approved preview into your live system with your real prices, accounting, CRM and the upgrades you picked.</p>
              {quote.lines.map((l) => (
                <div className="sum-row" key={l.description}><span>{l.description}</span><span>{usd(l.unit_price_cents / 100)}</span></div>
              ))}
              <div className="sum-row total"><span>Due today</span><span>{usd(quote.total_cents / 100)}</span></div>
              <p className="note">Then {usd(est.monthly_usd)}/month. Card or bank payment through Stripe.</p>
              <button className="btn" type="button" disabled={busy} onClick={checkout}>
                {launch === "checkout" && st.invoice && !dirty ? `Continue to payment (${st.invoice.number})` : `Launch my system — pay ${usd(quote.total_cents / 100)}`}
              </button>
              {msg?.where === "pay" && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
            </>
          )}
        </section>
      )}

      <p className="note" style={{ marginTop: "1.5rem" }}>
        Questions? <a href="/contact">Contact AI Real Solutions</a>. Builders can also open the <a href={`/factory/projects/${encodeURIComponent(st.slug)}`}>Factory workspace</a>.
      </p>
    </div>
  );
}
