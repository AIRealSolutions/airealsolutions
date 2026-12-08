"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyKnowledge, applyUpdates, emptyAnswers, restoreAnswers, stepProblems, STEPS, switchIndustry, toIntakeRows,
  type AgentUpdate, type Answers,
} from "../../lib/onboarding/answers";
import { buildBrief } from "../../lib/onboarding/brief";
import { BASIC_ADDONS, FACTORY_MANAGER, PERSONAL_ADDONS, type Option, type Question } from "../../lib/onboarding/catalog-data";
import { credits, estimate, isUpsell, loadCatalog, localCatalog, usd, type Catalog, type CatalogPackage } from "../../lib/onboarding/catalog";
import { getIndustry, INDUSTRIES, isIndustry, type Path, PATHS } from "../../lib/onboarding/industries";
import { knowledgeCount, type KnowledgeBase } from "../../lib/onboarding/knowledge";
import { buildOnboardingSiteSpec } from "../../lib/onboarding/onboarding-site-spec";
import { opportunities, recommendedAddons, summaryLine } from "../../lib/onboarding/recommend";
import {
  goalsFor, labelOf, MODEL_PREFERENCES, NOTICE_HOURS, PORTAL_CHANNELS, RESCHEDULE_RULES, systemsFor, TIMELINES, TONES,
} from "../../lib/onboarding/systems";
import { explain, loadSession, rpc, saveSession, type Session } from "../../lib/recycling/factory-client";
import SignIn from "../../recycling/_components/SignIn";
import AgentChat from "./AgentChat";
import DiscoverPanel from "./DiscoverPanel";
import PortalPreview from "./PortalPreview";
import Register, { type Registration } from "./Register";

const DRAFT_KEY = "airealsolutions.onboarding.draft.v1";
const BASIC_CODES = [...BASIC_ADDONS, ...PERSONAL_ADDONS].map((p) => p.code);
type Setter = <K extends keyof Answers>(key: K, value: Answers[K]) => void;

const FIELD_LABELS: Record<string, string> = {
  businessName: "business name", contactName: "your name", contactEmail: "email", serviceArea: "service area", teamSize: "team size",
  bookingTypes: "booking types", portalRequests: "portal requests", portalFeatures: "portal features", portalChannels: "channels",
  rescheduleRule: "reschedule rule", noticeHours: "notice", modelPreference: "AI quality", brandName: "brand name", primaryColor: "color",
  portalExtra: "portal notes", usageTier: "usage plan",
};
const prettyField = (f: string) => FIELD_LABELS[f] ?? f.replace(/^industry\./, "").replace(/^systems\.(\w+)\.(\w+)$/, "$1 $2").replace(/([A-Z])/g, " $1").replace(/_/g, " ").toLowerCase();

// ---- small form pieces -----------------------------------------------------------------------------------------

function Chips({ options, value, onChange, single }: { options: Option[]; value: string[]; onChange: (v: string[]) => void; single?: boolean }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            className="chip"
            aria-pressed={on}
            title={o.hint}
            onClick={() => onChange(single ? (on ? [] : [o.value]) : on ? value.filter((x) => x !== o.value) : [...value, o.value])}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Choices({ options, value, onChange }: { options: Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="choices">
      {options.map((o) => (
        <button key={o.value} type="button" className="choice" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          <strong>{o.label}</strong>
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );
}

function Field({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`field${wide ? " wide" : ""}`}>
      {label}
      {hint && <small>{hint}</small>}
      {children}
    </label>
  );
}

function IndustryQuestion({ q, value, onChange }: { q: Question; value: string | string[] | undefined; onChange: (v: string | string[]) => void }) {
  if (q.type === "chips" || q.type === "choice") {
    const list = Array.isArray(value) ? value : value ? [value] : [];
    return (
      <div>
        <span className="group-label">{q.label}{q.hint && <small> — {q.hint}</small>}</span>
        <Chips options={q.options ?? []} value={list} single={q.type === "choice"} onChange={(v) => onChange(q.type === "choice" ? (v[0] ?? "") : v)} />
      </div>
    );
  }
  const text = typeof value === "string" ? value : "";
  return (
    <div className="fields" style={{ margin: ".8rem 0 0" }}>
      <Field label={q.label} hint={q.hint} wide>
        {q.type === "textarea" ? (
          <textarea value={text} placeholder={q.placeholder} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input value={text} placeholder={q.placeholder} onChange={(e) => onChange(e.target.value)} />
        )}
      </Field>
    </div>
  );
}

function Pkg({ p, on, included, recommended, onToggle }: { p: CatalogPackage; on: boolean; included?: boolean; recommended?: boolean; onToggle?: () => void }) {
  const monthly = p.monthly_price_cents / 100;
  return (
    <button type="button" className={`pkg${included ? " included" : ""}`} aria-pressed={included ? undefined : on} onClick={included ? undefined : onToggle} disabled={included}>
      <span className="box" aria-hidden>{on || included ? "✓" : ""}</span>
      <span>
        <strong>{p.name}</strong>
        {recommended && <span className="tag">Recommended</span>}
        {p.needs_approval && <span className="tag">Needs approval</span>}
        <p>{p.summary}</p>
      </span>
      <span className="cost">
        {included ? "Included" : p.kind === "usage" ? `${usd(monthly)}/mo` : `+${usd(monthly)}/mo`}
        <small>{p.kind === "usage" ? `${p.monthly_credits.toLocaleString()} credits` : p.setup_credits ? `${credits(p.setup_credits)} setup` : ""}</small>
      </span>
    </button>
  );
}

// ---- the wizard -------------------------------------------------------------------------------------------------

export default function Wizard({ industry: urlIndustry, path: urlPath }: { industry?: string; path?: string }) {
  const startPath: Path = PATHS.includes(urlPath as Path) ? (urlPath as Path) : isIndustry(urlIndustry) && urlIndustry !== "general" ? "industry" : "general";
  const startIndustry = startPath === "special" ? "general" : isIndustry(urlIndustry) ? urlIndustry : "general";

  const [a, setA] = useState<Answers>(() => emptyAnswers(startIndustry, startPath));
  const [catalog, setCatalog] = useState<Catalog>(() => localCatalog(startIndustry));
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [showProblems, setShowProblems] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [allowance, setAllowance] = useState<{ free_left: number; next_cost: number } | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [loaded, setLoaded] = useState(false);
  // The registered build these answers belong to (factory_onboarding_builds) and the account that registered it.
  const [build, setBuild] = useState<{ id: string; owner: string } | null>(null);
  const aRef = useRef(a);
  aRef.current = a;

  // Restore a draft (moving it to the industry/path in the link if they differ) and the session.
  useEffect(() => {
    let draftOwner: string | null = null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        let draft = restoreAnswers(d.answers);
        const s = Number.isInteger(d.step) ? Math.min(Math.max(d.step, 0), STEPS.length - 1) : 0;
        if (urlIndustry || urlPath) {
          // Only an industry in the link (or "build something special") moves the draft to another industry.
          const target = startPath === "special" ? "general" : isIndustry(urlIndustry) ? urlIndustry : draft.industry;
          if (draft.industry !== target) draft = switchIndustry(draft, target, startPath);
          draft = { ...draft, path: startPath };
        }
        setA(draft);
        setStep(s);
        setMaxStep(Math.max(s, Number.isInteger(d.maxStep) ? Math.min(d.maxStep, STEPS.length - 1) : 0));
        if (d.build && typeof d.build.id === "string" && typeof d.build.owner === "string") setBuild({ id: d.build.id, owner: d.build.owner });
        draftOwner = typeof d.build?.owner === "string" ? d.build.owner : null;
      }
    } catch {
      /* ignore a bad draft */
    }
    loadSession().then((s) => {
      // Privacy: never show one account's onboarding answers to another account on the same browser.
      if (s && draftOwner && draftOwner !== s.user.id) clearDraft();
      setSession(s);
    });
    setLoaded(true);
    // Runs once: the link only seeds the starting point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ answers: a, step, maxStep, build }));
    } catch {
      /* storage full or blocked */
    }
  }, [a, step, maxStep, build, loaded]);

  const registered = !!(session && build && build.owner === session.user.id);

  // Tracking: every step reached and every industry switch is recorded on the build.
  function track(event: "step" | "industry", detail: Record<string, unknown>) {
    if (!registered || !build) return;
    loadSession()
      .then((s) => s && rpc<boolean>("factory_onboarding_track", { p_build: build.id, p_event: event, p_detail: detail }, s))
      .then((ok) => { if (ok === false) setBuild(null); })
      .catch(() => { /* tracking never blocks onboarding */ });
  }
  useEffect(() => {
    if (registered) track("step", { step });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, registered]);
  const lastIndustry = useRef(a.industry);
  useEffect(() => {
    if (lastIndustry.current === a.industry) return;
    lastIndustry.current = a.industry;
    track("industry", { industry: a.industry });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.industry]);

  /** Credentials for the AI endpoints: they only serve registered builds. */
  async function getAuth() {
    const s = await loadSession();
    if (!s || !build || build.owner !== s.user.id) return null;
    return { token: s.access_token, buildId: build.id };
  }

  /** Forget the onboarding answers on this browser (sign-out, or a draft that belongs to another account). */
  function clearDraft() {
    setA(emptyAnswers(startIndustry, startPath));
    setStep(0);
    setMaxStep(0);
    setBuild(null);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Signing out on purpose also clears this browser's onboarding answers, for shared computers. */
  function signOut() {
    saveSession(null);
    setSession(null);
    clearDraft();
  }

  function onRegistered(buildId: string, r: Registration, s: Session) {
    // Answers left by a different account's build don't carry over into this account's new build.
    const foreign = !!(build && build.owner !== s.user.id);
    if (foreign) {
      setStep(0);
      setMaxStep(0);
    }
    setBuild({ id: buildId, owner: s.user.id });
    lastIndustry.current = aRef.current.industry;
    setA((prev) => {
      const p = foreign ? emptyAnswers(prev.industry, prev.path) : prev;
      return {
      ...p,
      contactName: r.contactName.trim(),
      businessName: p.businessName.trim() || r.businessName.trim(),
      phone: p.phone.trim() || r.phone.trim(),
        contactEmail: p.contactEmail.trim() || s.user.email || "",
      };
    });
  }

  // Prices for the current industry (database, else built-in).
  useEffect(() => {
    let stop = false;
    setCatalog(localCatalog(a.industry));
    loadCatalog(a.industry).then((c) => !stop && setCatalog(c));
    return () => {
      stop = true;
    };
  }, [a.industry]);

  useEffect(() => {
    if (!session) return setAllowance(null);
    rpc<{ free_left: number; next_cost: number }[]>("factory_my_project_allowance", {}, session)
      .then((rows) => setAllowance(rows?.[0] ?? null))
      .catch(() => setAllowance(null));
  }, [session]);

  const def = getIndustry(a.industry);
  const set: Setter = (key, value) => setA((prev) => ({ ...prev, [key]: value }));
  const setIndustryAnswer = (key: string, value: string | string[]) => setA((p) => ({ ...p, industryAnswers: { ...p.industryAnswers, [key]: value } }));
  const pk = useMemo(() => {
    const by = (kind: string) => catalog.packages.filter((p) => p.kind === kind).sort((x, y) => x.sort_order - y.sort_order);
    return { base: by("base"), basic: catalog.packages.filter((p) => p.kind === "addon" || p.kind === "agent" || p.kind === "operations"), industry: by("industry"), usage: by("usage") };
  }, [catalog]);
  const est = useMemo(() => estimate(catalog, a.addons, a.usageTier), [catalog, a.addons, a.usageTier]);
  const opps = useMemo(() => opportunities(a), [a]);
  const recommended = useMemo(() => recommendedAddons(opps, catalog.packages.filter(isUpsell).map((p) => p.code)), [opps, catalog]);
  const problems = stepProblems(step, a);
  const agentFirst = a.path === "agent";
  const personal = def.track === "personal";
  // Cicero (the Factory manager) greets agent-first visitors until they pick a field; then the specialist takes over.
  const agent = agentFirst && a.industry === "general" ? FACTORY_MANAGER : def.agent;
  const stepName = (i: number) => (personal && i === 1 ? "About you" : personal && i === 2 ? "Your needs" : personal && i === 3 ? "Tools" : STEPS[i]);
  const systems = systemsFor(def);
  const bookingUnder = systems.find((x) => x.code === "scheduling" || x.code === "calendar")?.code ?? null;

  function go(to: number) {
    if (to > step && problems.length) {
      setShowProblems(true);
      return;
    }
    setShowProblems(false);
    setStep(to);
    setMaxStep((m) => Math.max(m, to));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeIndustry(code: string) {
    setA((p) => switchIndustry(p, code, p.path === "agent" || p.path === "special" ? p.path : code === "general" ? "general" : "industry"));
  }

  function onKnowledge(k: KnowledgeBase) {
    const r = applyKnowledge(aRef.current, k);
    setA(r.answers);
    return r.changes;
  }

  function onAgentUpdates(updates: AgentUpdate[], goTo: number | null) {
    const r = applyUpdates(aRef.current, updates, BASIC_CODES);
    setA(r.answers);
    if (goTo != null && goTo >= 0 && goTo < STEPS.length) {
      setStep(goTo);
      setMaxStep((m) => Math.max(m, goTo));
    }
    return [...new Set(r.applied.map((u) => prettyField(u.field)))];
  }

  function toggleAddon(code: string) {
    set("addons", a.addons.includes(code) ? a.addons.filter((x) => x !== code) : [...a.addons, code]);
  }

  function startOver() {
    if (!window.confirm(session ? "Clear your answers and start a new build? A new build uses Factory Credits (your first build is free)." : "Clear your answers and start over?")) return;
    setA(emptyAnswers(startIndustry, startPath));
    setStep(0);
    setMaxStep(0);
    setBuild(null); // a new build is registered again
  }

  async function submit() {
    if (!session) return;
    for (let s = 0; s < STEPS.length; s++) {
      if (stepProblems(s, a).length) {
        setStep(s);
        setShowProblems(true);
        return;
      }
    }
    setBusy(true);
    setMsg({ text: "Creating your project and instant preview…" });
    try {
      const addons = a.addons.filter((c) => catalog.packages.some((p) => p.code === c && isUpsell(p)));
      const result = await rpc<{ project_id: string; slug: string; free_project: boolean }>(
        "factory_vertical_onboard",
        {
          p_vertical: a.industry,
          p_name: a.businessName.trim(),
          p_summary: summaryLine(a),
          p_answers: toIntakeRows(a),
          p_packages: addons,
          p_usage_tier: a.usageTier || null,
          p_model_preference: a.modelPreference,
          p_brief: buildBrief(a, catalog, est, opps),
          p_site_spec: buildOnboardingSiteSpec(a),
          p_estimate: { ...est, lines: est.lines.map((l) => ({ code: l.code, monthly_usd: l.monthly_usd, setup_credits: l.setup_credits })) },
        },
        session,
      );
      if (build) await rpc("factory_onboarding_complete", { p_build: build.id, p_project: result.project_id }, session).catch(() => null);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      window.location.href = `/onboarding/start/status?project=${encodeURIComponent(result.project_id)}&new=1`;
    } catch (e) {
      setMsg({ text: explain(e), err: true });
      setBusy(false);
    }
  }

  const theme = { "--brand": a.primaryColor || def.color, "--accent": a.accentColor || def.accent } as React.CSSProperties;

  if (!loaded) return <div className="center"><p className="note">Loading…</p></div>;

  if (!registered) {
    return (
      <div className="wizard themed" style={theme}>
        <Register
          key={session?.user.id ?? "anon"}
          def={def}
          agent={agent}
          path={a.path}
          session={session}
          initial={{ contactName: a.contactName, businessName: a.businessName, phone: a.phone }}
          onSession={setSession}
          onSignOut={signOut}
          onRegistered={(id, r) => loadSession().then((s) => s && onRegistered(id, r, s))}
        />
        <aside className="sidebar">
          <div className="panel">
            <strong>What you&apos;ll build</strong>
            <ul className="note" style={{ paddingLeft: "1.1rem", margin: ".5rem 0 0" }}>
              {personal ? (
                <>
                  {(def.basePackages ?? []).map((p) => <li key={p.code}>{p.name}: {p.summary.charAt(0).toLowerCase() + p.summary.slice(1)}</li>)}
                  <li>{agent.name} to help with every question</li>
                  <li>A free preview before anything is billed</li>
                </>
              ) : (
                <>
                  <li>A knowledge base from your website, social media and accounts</li>
                  <li>Scheduling, CRM, marketing, social media and accounting, designed for {a.industry === "general" ? "your business" : def.short.toLowerCase()}</li>
                  <li>A customer portal for requests, messages and schedule changes</li>
                  <li>{agent.name} to help with every question</li>
                  <li>A free preview of your site and portal</li>
                </>
              )}
            </ul>
            <p className="free-badge">{catalog.plan ? `${catalog.plan.name} from ${usd(catalog.plan.monthly_price_cents / 100)}/month after launch. ` : ""}Onboarding and your preview are free.</p>
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div className={`wizard themed${agentFirst ? " agent-first" : ""}`} style={theme}>
      <div>
        <div className="wiz-head">
          <span className="industry-pill">{def.icon} {a.path === "special" ? "Build something special" : `${def.name}`} · with {agent.name}</span>
          <label className="note">
            Industry{" "}
            <select value={a.industry} onChange={(e) => changeIndustry(e.target.value)} aria-label="Industry">
              {INDUSTRIES.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
            </select>
          </label>
          <button type="button" className="chip" onClick={startOver}>Start over</button>
        </div>
        <nav className="progress" aria-label="Steps">
          {STEPS.map((s, i) => (
            <button key={s} type="button" className={i === step ? "now" : i <= maxStep ? "done" : ""} disabled={i > maxStep} onClick={() => go(i)} aria-current={i === step ? "step" : undefined}>
              {i + 1}. {stepName(i)}
            </button>
          ))}
        </nav>

        <section className="panel">
          {step === 0 && (
            <>
              <h2>{agentFirst ? `Hi, I'm ${agent.name}. Let's get to know ${personal ? "what you need" : "your business"}` : a.path === "special" ? "Let's build something special" : personal ? `Welcome — ${def.agent.name} will set up your ${def.name.toLowerCase()}` : a.industry === "general" ? "Welcome — let's set up your business system" : `Welcome — ${def.agent.name} will set up your ${def.short.toLowerCase()} system`}</h2>
              <p className="sub">
                {agentFirst
                  ? "Chat with the onboarding agent, or point it at your website and accounts below. Everything it learns fills in the next steps."
                  : personal
                    ? `${def.agent.bio} Start with anything that helps — or skip ahead and answer a few questions.`
                    : "We start from what you already have. Then we ask the questions that matter for your business and design your scheduling, CRM, marketing, social media, accounting and customer portal together."}
              </p>
              <DiscoverPanel personal={personal} a={a} set={set} onKnowledge={onKnowledge} onSwitch={changeIndustry} getAuth={getAuth} onAuthLost={() => setBuild(null)} />
            </>
          )}

          {step === 1 && (
            <>
              <h2>{personal ? "About you" : "Your business"}</h2>
              <p className="sub">{personal ? "Just the basics, so your tools reach the right people." : "The basics we build around. Anything found in your accounts is already filled in — check it."}</p>
              <div className="fields">
                {personal ? (
                  <Field label="Name for this" hint="Shown on your portal"><input value={a.businessName} placeholder="The Spencer family" onChange={(e) => set("businessName", e.target.value)} /></Field>
                ) : (
                  <Field label="Business name"><input value={a.businessName} onChange={(e) => set("businessName", e.target.value)} autoComplete="organization" /></Field>
                )}
                <Field label="Your name"><input value={a.contactName} onChange={(e) => set("contactName", e.target.value)} autoComplete="name" /></Field>
                <Field label={personal ? "Email" : "Business email"}><input type="email" value={a.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} autoComplete="email" /></Field>
                <Field label="Phone"><input type="tel" value={a.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" /></Field>
                <Field label="City"><input value={a.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" /></Field>
                <Field label="State"><input value={a.state} maxLength={2} onChange={(e) => set("state", e.target.value.toUpperCase())} autoComplete="address-level1" /></Field>
                {!personal && (
                  <>
                    <Field label="Service area" hint="Counties, towns or a radius" wide><input value={a.serviceArea} onChange={(e) => set("serviceArea", e.target.value)} /></Field>
                    <Field label="Hours"><input value={a.hours} placeholder="Mon–Fri 9–5" onChange={(e) => set("hours", e.target.value)} /></Field>
                    <Field label="Team size"><input value={a.teamSize} placeholder="Just me, 3 people…" onChange={(e) => set("teamSize", e.target.value)} /></Field>
                  </>
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2>{a.path === "special" ? "What do you want to build?" : personal ? `Tell ${def.agent.name} what you need` : `${def.name}: what matters in your business`}</h2>
              <p className="sub">{def.who}</p>
              {(a.path === "special" || a.industry === "general") && (
                <div className="fields">
                  <Field label={a.path === "special" ? "Describe what you want built" : "Anything special you want built? (optional)"} hint="In your own words — a tool, a workflow, an app, an AI agent. We'll design it with you." wide>
                    <textarea value={a.special} rows={4} onChange={(e) => set("special", e.target.value)} placeholder="e.g. A booking app where customers pick a crew, pay a deposit and track the job…" />
                  </Field>
                </div>
              )}
              {def.questions.map((q) => (
                <IndustryQuestion key={q.key} q={q} value={a.industryAnswers[q.key]} onChange={(v) => setIndustryAnswer(q.key, v)} />
              ))}
              <div className="compliance">
                <strong>{agent.name} builds it around</strong>
                <ul>{def.focus.map((f) => <li key={f}>{f}</li>)}</ul>
                {def.compliance.length > 0 && (
                  <>
                    <strong style={{ display: "block", marginTop: ".5rem" }}>Promises {def.agent.name} and every AI agent keep</strong>
                    <ul>{def.compliance.map((f) => <li key={f}>{f}</li>)}</ul>
                  </>
                )}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2>{personal ? "Your tools today — and what to improve" : "Your systems today — and what to improve"}</h2>
              <p className="sub">{personal ? `Tell ${def.agent.name} what you use now; your new tools work with it instead of making you start over.` : "Every system covers scheduling, CRM, marketing, social media and accounting. Tell us where you are and we'll design the upgrade."}</p>
              {systems.map((s) => (
                <div className="system" key={s.code}>
                  <h3><span aria-hidden>{s.icon}</span> {s.name}</h3>
                  <p className="note" style={{ margin: "0 0 .4rem" }}>{s.question}</p>
                  <Chips options={s.tools} single value={a.systems[s.code].tool ? [a.systems[s.code].tool] : []} onChange={(v) => set("systems", { ...a.systems, [s.code]: { ...a.systems[s.code], tool: v[0] ?? "" } })} />
                  <span className="group-label" style={{ marginTop: ".7rem", fontSize: ".9rem" }}>Improve</span>
                  <Chips options={s.improve} value={a.systems[s.code].improve} onChange={(v) => set("systems", { ...a.systems, [s.code]: { ...a.systems[s.code], improve: v } })} />
                  {s.code === bookingUnder && (
                    <>
                      <span className="group-label" style={{ marginTop: ".7rem", fontSize: ".9rem" }}>{def.scheduling.label}</span>
                      <Chips options={def.scheduling.types} value={a.bookingTypes} onChange={(v) => set("bookingTypes", v)} />
                    </>
                  )}
                </div>
              ))}
              {!bookingUnder && (
                <>
                  <span className="group-label">{def.scheduling.label}</span>
                  <Chips options={def.scheduling.types} value={a.bookingTypes} onChange={(v) => set("bookingTypes", v)} />
                </>
              )}
              <span className="group-label">Your top goals</span>
              <Chips options={goalsFor(def)} value={a.goals} onChange={(v) => set("goals", v)} />
              <span className="group-label">Timeline</span>
              <Chips options={TIMELINES} single value={[a.timeline]} onChange={(v) => set("timeline", v[0] ?? "")} />
              <div className="fields">
                <Field label={personal ? "Anything else we should know?" : "Anything else about how you work?"} wide><textarea value={a.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h2>{personal ? "Your portal" : "Your customer portal"}</h2>
              <p className="sub">
                {personal
                  ? <>Your private portal: you and anyone you invite send requests, get updates and change {def.portal.scheduleNoun}s. Try it below.</>
                  : <>Every system includes a {def.portal.clientNoun} portal: they send requests, message your team and change their {def.portal.scheduleNoun}s — without phone tag. Try it below.</>}
              </p>
              <span className="group-label">What can {def.portal.clientNoun}s request?</span>
              <Chips options={def.portal.requestTypes} value={a.portalRequests} onChange={(v) => set("portalRequests", v)} />
              <span className="group-label">How do you communicate?</span>
              <Chips options={PORTAL_CHANNELS} value={a.portalChannels} onChange={(v) => set("portalChannels", v)} />
              <span className="group-label">Schedule changes</span>
              <Choices options={RESCHEDULE_RULES} value={a.rescheduleRule} onChange={(v) => set("rescheduleRule", v)} />
              {a.rescheduleRule !== "staff_only" && (
                <>
                  <span className="group-label">Minimum notice for changes</span>
                  <Chips options={NOTICE_HOURS} single value={[a.noticeHours]} onChange={(v) => v[0] && set("noticeHours", v[0])} />
                </>
              )}
              <span className="group-label">Extra portal sections for {def.name.toLowerCase()}</span>
              <Chips options={def.portal.features} value={a.portalFeatures} onChange={(v) => set("portalFeatures", v)} />
              <div className="fields">
                <Field label="Anything else in the portal?" wide><textarea value={a.portalExtra} rows={2} onChange={(e) => set("portalExtra", e.target.value)} /></Field>
              </div>
              <PortalPreview key={`${a.industry}-${a.rescheduleRule}`} a={a} def={def} />
            </>
          )}

          {step === 5 && (
            <>
              <h2>Your plan</h2>
              <p className="sub">
                {catalog.plan ? <>{catalog.plan.name}: <strong>{usd(catalog.plan.monthly_price_cents / 100)}/month</strong> with {catalog.plan.included_credits.toLocaleString()} AI credits. </> : null}
                Add only what you need — change it any time.
              </p>
              {opps.length > 0 && (
                <div className="opps">
                  {opps.slice(0, 4).map((o) => (
                    <div key={o.key} className={`opp ${o.impact}`}>
                      <strong>{o.title}</strong>
                      <p>{o.why}</p>
                    </div>
                  ))}
                </div>
              )}
              <h3>{personal ? `Included with ${def.name}` : <>Included in every {a.industry === "general" ? "" : `${def.short.toLowerCase()} `}system</>}</h3>
              {pk.base.map((p) => <Pkg key={p.code} p={p} on included />)}
              <h3 style={{ marginTop: "1.2rem" }}>{def.name} add-ons</h3>
              {pk.industry.map((p) => <Pkg key={p.code} p={p} on={a.addons.includes(p.code)} recommended={recommended.includes(p.code)} onToggle={() => toggleAddon(p.code)} />)}
              <h3 style={{ marginTop: "1.2rem" }}>Basic add-ons</h3>
              {pk.basic.map((p) => <Pkg key={p.code} p={p} on={a.addons.includes(p.code)} recommended={recommended.includes(p.code)} onToggle={() => toggleAddon(p.code)} />)}
              <h3 style={{ marginTop: "1.2rem" }}>Extra AI usage <small className="note">(optional)</small></h3>
              <p className="note">Your plan includes AI credits. Busy months? A usage pack is cheaper than paying as you go.</p>
              {pk.usage.map((p) => <Pkg key={p.code} p={p} on={a.usageTier === p.code} onToggle={() => set("usageTier", a.usageTier === p.code ? "" : p.code)} />)}
              <span className="group-label">AI quality</span>
              <Choices options={MODEL_PREFERENCES} value={a.modelPreference} onChange={(v) => set("modelPreference", v)} />
            </>
          )}

          {step === 6 && (
            <>
              <h2>Your look</h2>
              <p className="sub">Used for your instant preview, your website and your portal.</p>
              <div className="fields">
                <Field label="Brand name" hint="If different from your business name"><input value={a.brandName} placeholder={a.businessName} onChange={(e) => set("brandName", e.target.value)} /></Field>
                <Field label="Tagline"><input value={a.tagline} placeholder={def.tagline} onChange={(e) => set("tagline", e.target.value)} /></Field>
                <Field label="Main color">
                  <span className="swatches">
                    <input type="color" value={/^#[0-9a-f]{6}$/i.test(a.primaryColor) ? a.primaryColor : def.color} onChange={(e) => set("primaryColor", e.target.value)} style={{ width: "3rem", padding: 0, height: "2.4rem" }} />
                    <input value={a.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} />
                  </span>
                </Field>
                <Field label="Accent color">
                  <span className="swatches">
                    <input type="color" value={/^#[0-9a-f]{6}$/i.test(a.accentColor) ? a.accentColor : def.accent} onChange={(e) => set("accentColor", e.target.value)} style={{ width: "3rem", padding: 0, height: "2.4rem" }} />
                    <input value={a.accentColor} onChange={(e) => set("accentColor", e.target.value)} />
                  </span>
                </Field>
              </div>
              <span className="group-label">Tone of voice</span>
              <Chips options={TONES} single value={[a.tone]} onChange={(v) => v[0] && set("tone", v[0])} />
              <PortalPreview a={a} def={def} />
            </>
          )}

          {step === 7 && (
            <>
              <h2>Review and create your preview</h2>
              <p className="sub">
                We create your project, an opportunity snapshot, a build brief and an instant preview of your site and portal.
                {allowance ? (allowance.free_left > 0 ? " This is free on your account's first two projects." : ` Your two free projects are used, so this one costs ${allowance.next_cost} credits to start.`) : " Your account's first two projects are free to start."}
              </p>
              <div className="card" style={{ boxShadow: "none" }}>
                <p style={{ color: "var(--ink)" }}><strong>{a.businessName || "Your business"}</strong> — {summaryLine(a)}</p>
                <ul>
                  <li>Knowledge base: {a.knowledge ? `${knowledgeCount(a.knowledge)} items from ${a.knowledge.sources.length} source${a.knowledge.sources.length === 1 ? "" : "s"}` : "none yet (you can add it later)"}</li>
                  <li>Portal: {a.portalRequests.length} request types, {a.portalChannels.map((c) => labelOf(PORTAL_CHANNELS, c)).join(", ")}; {labelOf(RESCHEDULE_RULES, a.rescheduleRule).toLowerCase()}</li>
                  <li>Add-ons: {a.addons.length ? a.addons.map((c) => catalog.packages.find((p) => p.code === c)?.name ?? c).join(", ") : "none"}</li>
                  <li>Estimate: {usd(est.monthly_usd)}/month after launch; build about {credits(est.setup_credits)} ({usd(est.setup_usd)}), charged only after you approve</li>
                </ul>
              </div>
              {!session ? (
                <div style={{ marginTop: "1rem" }}>
                  <h3>Sign in to save your project</h3>
                  <SignIn onSignedIn={(s) => { saveSession(s); setSession(s); }} intro="We'll email you a code. No password needed." placeholder="you@yourbusiness.com" />
                </div>
              ) : (
                <>
                  <p className="note" style={{ marginTop: "1rem" }}>
                    Signed in{session.user.email ? ` as ${session.user.email}` : ""}.{" "}
                    <button type="button" className="chip" onClick={signOut}>Sign out</button>
                  </p>
                  {allowance && (
                    <p className="free-badge">
                      {allowance.free_left > 0
                        ? `This project is free to start (${allowance.free_left} free project${allowance.free_left === 1 ? "" : "s"} left on your account).`
                        : `Your free projects are used: starting this one costs ${allowance.next_cost} credits, and its preview is not free.`}
                    </p>
                  )}
                  <label className="agree">
                    <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>
                      {allowance && allowance.free_left === 0
                        ? `I understand starting this project costs ${allowance.next_cost} credits and its AI runs (product plan and AI preview) are charged in credits, development is billed only after I approve it, and prices are estimates until then.`
                        : "I understand the instant preview, AI plan and AI preview with one revision are free on this project, development is billed in credits only after I approve it, and prices are estimates until then."}
                    </span>
                  </label>
                  <button className="btn" type="button" disabled={!agree || busy} onClick={submit}>{busy ? "Creating…" : "Create my project and preview"}</button>
                </>
              )}
              {msg && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
            </>
          )}

          {showProblems && problems.length > 0 && (
            <ul className="problems" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          )}
          <div className="nav-row">
            {step > 0 ? <button className="btn btn-ghost" type="button" onClick={() => go(step - 1)}>← Back</button> : <span />}
            {step < STEPS.length - 1 && (
              <button className="btn" type="button" onClick={() => go(step + 1)}>
                {step === 0 && !a.knowledge ? "Skip — I'll answer myself →" : `Next: ${stepName(step + 1)} →`}
              </button>
            )}
          </div>
        </section>
      </div>

      <aside className="sidebar">
        <AgentChat answers={a} step={step} def={def} agent={agent} main={agentFirst} onUpdates={onAgentUpdates} getAuth={getAuth} onAuthLost={() => setBuild(null)} />
        <div className="panel">
          <strong>Your estimate</strong>
          <div className="sum-row"><span>{catalog.plan?.name ?? "Plan"}</span><span>{usd(est.plan_monthly_usd)}/mo</span></div>
          {est.addons_monthly_usd > 0 && <div className="sum-row"><span>Add-ons ({a.addons.length})</span><span>{usd(est.addons_monthly_usd)}/mo</span></div>}
          {est.usage_monthly_usd > 0 && <div className="sum-row"><span>AI usage pack</span><span>{usd(est.usage_monthly_usd)}/mo</span></div>}
          <div className="sum-row total"><span>Monthly after launch</span><span>{usd(est.monthly_usd)}</span></div>
          <div className="sum-row"><span>Build (after you approve)</span><span>{usd(est.setup_usd)}</span></div>
          {est.monthly_overage_credits > 0 && (
            <p className="note" style={{ margin: ".4rem 0 0" }}>Your add-ons may use ~{est.monthly_overage_credits.toLocaleString()} credits more than included ({usd(est.monthly_overage_usd)}/mo). A usage pack covers it.</p>
          )}
          <p className="free-badge">Onboarding, your knowledge base, the opportunity snapshot and your preview are free.</p>
          {catalog.source === "built-in" && <p className="note" style={{ margin: ".4rem 0 0" }}>Showing standard prices.</p>}
        </div>
      </aside>
    </div>
  );
}
