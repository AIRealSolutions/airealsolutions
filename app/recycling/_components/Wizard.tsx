"use client";

import { useEffect, useMemo, useState } from "react";
import { EMPTY_ANSWERS, STEPS, restoreAnswers, stepProblems, toIntakeRows, type Answers } from "../../lib/recycling/answers";
import { buildBrief, summaryLine } from "../../lib/recycling/brief";
import { credits, estimate, usd, type Catalog, type VerticalPackage } from "../../lib/recycling/catalog";
import { explain, loadSession, rpc, saveSession, VERTICAL, type Session } from "../../lib/recycling/factory-client";
import { loadCatalog } from "../../lib/recycling/load-catalog";
import { opportunities, recommendedUpsells } from "../../lib/recycling/opportunities";
import {
  ACCOUNTING_TOOLS, CRM_TOOLS, FACILITY_TYPES, GOALS, HEADACHES, MATERIALS, MODEL_PREFERENCES, PROCESSED_OUTPUTS, SERVICES,
  SOCIAL_CHANNELS, TIMELINES, TONES, WEBSITE_STATUS, type Option,
} from "../../lib/recycling/recycling";
import { buildRecyclingSiteSpec } from "../../lib/recycling/recycling-site-spec";
import SignIn from "./SignIn";
import SiteReviewPanel from "./SiteReviewPanel";

const DRAFT_KEY = "recycle.onboarding.draft.v1";

type Setter = <K extends keyof Answers>(key: K, value: Answers[K]) => void;

// ---- small inputs ----------------------------------------------------------------------------------------------

function Field(props: { label: string; hint?: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; textarea?: boolean }) {
  return (
    <label className="field">
      <span>
        {props.label} {props.hint && <small>{props.hint}</small>}
      </span>
      {props.textarea ? (
        <textarea value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} maxLength={2000} />
      ) : (
        <input type={props.type || "text"} value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} maxLength={200} />
      )}
    </label>
  );
}

function Chips({ options, value, onChange }: { options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" className="chip" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}>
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

function PackageRow({ p, on, included, onToggle }: { p: VerticalPackage; on: boolean; included?: boolean; onToggle?: () => void }) {
  return (
    <button type="button" className={`pkg${included ? " included" : ""}`} aria-pressed={included || on} onClick={included ? undefined : onToggle}>
      <span className="box">{included || on ? "✓" : ""}</span>
      <span>
        <strong>{p.name}</strong>
        {p.needs_approval && <span className="tag">You approve</span>}
        <p>{p.summary}</p>
      </span>
      <span className="cost">
        {included ? "Included" : p.code === "" ? "No fee" : `+${usd(p.monthly_price_cents / 100)}/mo`}
        {p.kind !== "usage" && p.setup_credits > 0 && <small>{credits(p.setup_credits)} setup</small>}
        {p.kind === "usage" && p.monthly_credits > 0 && <small>{p.monthly_credits.toLocaleString()} credits/mo</small>}
      </span>
    </button>
  );
}

/** Add-ons that match what the owner just told us, offered right on that step. */
const STEP_SUGGESTIONS: Record<number, string[]> = {
  1: ["containers", "compliance"],
  2: ["answer_24_7", "margins", "scale", "social"],
  3: ["buyers", "alerts", "commercial"],
};

function Suggestions({ step, opps, pkgs, chosen, toggle }: {
  step: number;
  opps: ReturnType<typeof opportunities>;
  pkgs: VerticalPackage[];
  chosen: string[];
  toggle: (code: string) => void;
}) {
  const keys = STEP_SUGGESTIONS[step] ?? [];
  const rows: { p: VerticalPackage; why: string }[] = [];
  for (const o of opps.filter((x) => keys.includes(x.key))) {
    for (const code of o.packages) {
      const p = pkgs.find((x) => x.code === code);
      if (p && !rows.some((r) => r.p.code === code)) rows.push({ p, why: o.title });
    }
  }
  if (!rows.length) return null;
  return (
    <div className="suggest">
      <h3>Suggested add-ons <span className="tag">Optional</span></h3>
      <p className="note">Based on what you just told us. Switch any on now, or decide on the Plan step.</p>
      {rows.map(({ p, why }) => (
        <div key={p.code}>
          <p className="why">→ {why}</p>
          <PackageRow p={p} on={chosen.includes(p.code)} onToggle={() => toggle(p.code)} />
        </div>
      ))}
    </div>
  );
}

// ---- wizard ----------------------------------------------------------------------------------------------------

export default function Wizard() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [a, setA] = useState<Answers>(EMPTY_ANSWERS);
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [showProblems, setShowProblems] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [allowance, setAllowance] = useState<{ free_left: number; next_cost: number } | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Load catalog, draft and session once.
  useEffect(() => {
    loadCatalog().then(setCatalog).catch((e) => setCatalogError(explain(e)));
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        setA(restoreAnswers(d.answers));
        const s = Number.isInteger(d.step) ? Math.min(Math.max(d.step, 0), STEPS.length - 1) : 0;
        setStep(s);
        setMaxStep(Math.max(s, Number.isInteger(d.maxStep) ? Math.min(d.maxStep, STEPS.length - 1) : 0));
      }
    } catch {
      /* ignore a bad draft */
    }
    loadSession().then(setSession);
    setLoaded(true);
  }, []);

  // Keep the draft.
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ answers: a, step, maxStep }));
    } catch {
      /* storage full or blocked */
    }
  }, [a, step, maxStep, loaded]);

  // What the next project will cost (2 free per account, then credits).
  useEffect(() => {
    if (!session) return setAllowance(null);
    rpc<{ free_left: number; next_cost: number }[]>("factory_my_project_allowance", {}, session)
      .then((rows) => setAllowance(rows?.[0] ?? null))
      .catch(() => setAllowance(null));
  }, [session]);

  const set: Setter = (key, value) => setA((prev) => ({ ...prev, [key]: value }));
  const upsellPkgs = useMemo(() => catalog?.packages.filter((p) => p.kind === "agent" || p.kind === "operations") ?? [], [catalog]);
  const est = useMemo(() => (catalog ? estimate(catalog, a.upsells, a.usageTier) : null), [catalog, a.upsells, a.usageTier]);
  const opps = useMemo(() => opportunities(a), [a]);
  const recommended = useMemo(() => recommendedUpsells(opps, upsellPkgs.map((p) => p.code)), [opps, upsellPkgs]);
  const problems = stepProblems(step, a);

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

  function toggleUpsell(code: string) {
    set("upsells", a.upsells.includes(code) ? a.upsells.filter((x) => x !== code) : [...a.upsells, code]);
  }

  async function submit() {
    if (!catalog || !est || !session) return;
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
      const upsells = a.upsells.filter((c) => upsellPkgs.some((p) => p.code === c));
      const result = await rpc<{ project_id: string; slug: string; free_project: boolean }>(
        "factory_vertical_onboard",
        {
          p_vertical: VERTICAL,
          p_name: a.businessName.trim(),
          p_summary: summaryLine(a),
          p_answers: toIntakeRows(a),
          p_packages: upsells,
          p_usage_tier: a.usageTier || null,
          p_model_preference: a.modelPreference,
          p_brief: buildBrief(a, catalog, est, opps),
          p_site_spec: buildRecyclingSiteSpec(a, upsells),
          p_estimate: { ...est, lines: est.lines.map((l) => ({ code: l.code, monthly_usd: l.monthly_usd, setup_credits: l.setup_credits })) },
        },
        session,
      );
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      window.location.href = `/recycling/start/status?project=${encodeURIComponent(result.project_id)}&new=1`;
    } catch (e) {
      setMsg({ text: explain(e), err: true });
      setBusy(false);
    }
  }

  if (catalogError) {
    return (
      <div className="center">
        <div className="panel">
          <h2>We couldn't load the options</h2>
          <p>{catalogError}</p>
          <button className="btn" type="button" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </div>
    );
  }

  const materialGroups = [...new Set(MATERIALS.map((m) => m.group))];

  return (
    <div className="wizard">
      <div>
        <nav className="progress" aria-label="Steps">
          {STEPS.map((label, i) => (
            <button key={label} type="button" className={i === step ? "now" : i <= maxStep ? "done" : ""} disabled={i > maxStep} onClick={() => go(i)} aria-current={i === step ? "step" : undefined}>
              {i + 1}. {label}
            </button>
          ))}
        </nav>

        <section className="panel">
          {step === 0 && (
            <>
              <h2>Tell us about your facility</h2>
              <p className="sub">This shapes everything we build. You can change any answer later.</p>
              <SiteReviewPanel answers={a} onChange={setA} />
              <div className="fields">
                <Field label="Business name" value={a.businessName} onChange={(v) => set("businessName", v)} placeholder="AIC Recycling" />
                <Field label="City" value={a.city} onChange={(v) => set("city", v)} placeholder="Leland" />
                <Field label="State" value={a.state} onChange={(v) => set("state", v.toUpperCase().slice(0, 2))} />
                <Field label="Phone" value={a.phone} onChange={(v) => set("phone", v)} type="tel" />
                <Field label="Contact email" hint="(for the site's forms)" value={a.contactEmail} onChange={(v) => set("contactEmail", v)} type="email" />
                <Field label="Hours" value={a.hours} onChange={(v) => set("hours", v)} />
                <Field label="Number of locations" value={a.locations} onChange={(v) => set("locations", v.replace(/\D/g, "").slice(0, 3))} />
              </div>
              <span className="group-label">What kind of facility?</span>
              <Choices options={FACILITY_TYPES} value={a.facilityType} onChange={(v) => set("facilityType", v)} />
            </>
          )}

          {step === 1 && (
            <>
              <h2>What do you take?</h2>
              <p className="sub">These become your price board and your "Can I recycle this?" guide.</p>
              {materialGroups.map((g) => (
                <div key={g}>
                  <span className="group-label">{g}</span>
                  <Chips
                    options={MATERIALS.filter((m) => m.group === g).map((m) => ({ value: m.key, label: m.label }))}
                    value={a.materials}
                    onChange={(v) => set("materials", v)}
                  />
                </div>
              ))}
              <span className="group-label">Services you offer</span>
              <Chips options={SERVICES} value={a.services} onChange={(v) => set("services", v)} />
              <span className="group-label">What you sell to buyers <small>(processed output)</small></span>
              <Chips options={PROCESSED_OUTPUTS} value={a.outputs} onChange={(v) => set("outputs", v)} />
              <div className="fields">
                <Field label="Who buys from you today?" hint="(optional)" value={a.currentBuyers} onChange={(v) => set("currentBuyers", v)} placeholder="e.g. 2 mills and a broker" />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2>How do you run today?</h2>
              <p className="sub">We build around what you already use and upgrade what's missing.</p>
              <span className="group-label">Your website</span>
              <Choices options={WEBSITE_STATUS} value={a.websiteStatus} onChange={(v) => set("websiteStatus", v)} />
              <span className="group-label">Accounting</span>
              <Choices options={ACCOUNTING_TOOLS} value={a.accounting} onChange={(v) => set("accounting", v)} />
              <span className="group-label">Customer records</span>
              <Choices options={CRM_TOOLS} value={a.crm} onChange={(v) => set("crm", v)} />
              <span className="group-label">Social media you use</span>
              <Chips options={SOCIAL_CHANNELS} value={a.social} onChange={(v) => set("social", v)} />
              <div className="fields">
                <Field label="Walk-in customers per day" value={a.customersPerDay} onChange={(v) => set("customersPerDay", v)} placeholder="about 40" />
                <Field label="Commercial accounts" value={a.commercialAccounts} onChange={(v) => set("commercialAccounts", v)} placeholder="about 15" />
                <Field label="Staff" value={a.staff} onChange={(v) => set("staff", v)} placeholder="8" />
              </div>
              <span className="group-label">What slows you down? <small>(pick any)</small></span>
              <Chips options={HEADACHES} value={a.headaches} onChange={(v) => set("headaches", v)} />
            </>
          )}

          {step === 3 && (
            <>
              <h2>What do you want more of?</h2>
              <span className="group-label">Goals <small>(pick any)</small></span>
              <Chips options={GOALS} value={a.goals} onChange={(v) => set("goals", v)} />
              <span className="group-label">When do you want it?</span>
              <Choices options={TIMELINES} value={a.timeline} onChange={(v) => set("timeline", v)} />
              <div className="fields">
                <Field label="Anything else we should know?" value={a.notes} onChange={(v) => set("notes", v)} textarea placeholder="Busy season, a second location opening, a buyer you want to replace…" />
              </div>
              {opps.length > 0 && (
                <>
                  <h3 style={{ marginTop: "1.2rem" }}>Your opportunity snapshot</h3>
                  <div className="opps">
                    {opps.map((o) => (
                      <div key={o.key} className={`opp ${o.impact}`}>
                        <strong>{o.title}</strong>
                        <p>{o.why}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {step === 4 && catalog && (
            <>
              <h2>Your plan</h2>
              <p className="sub">The base plan is always included. Add AI agents and operations tools now or later.</p>
              <h3>{catalog.plan?.name ?? "Base plan"} — {usd((catalog.plan?.monthly_price_cents ?? 0) / 100)}/month</h3>
              {catalog.packages.filter((p) => p.kind === "base").map((p) => <PackageRow key={p.code} p={p} on included />)}

              <h3 style={{ marginTop: "1.5rem" }}>AI agents</h3>
              {recommended.length > 0 && recommended.some((c) => !a.upsells.includes(c)) && (
                <p>
                  <button className="btn btn-small btn-ghost" type="button" onClick={() => set("upsells", [...new Set([...a.upsells, ...recommended])])}>
                    Add the {recommended.length} recommended for your yard
                  </button>
                </p>
              )}
              {upsellPkgs.filter((p) => p.kind === "agent").map((p) => (
                <PackageRow key={p.code} p={p} on={a.upsells.includes(p.code)} onToggle={() => toggleUpsell(p.code)} />
              ))}
              <h3 style={{ marginTop: "1.5rem" }}>Yard operations</h3>
              {upsellPkgs.filter((p) => p.kind === "operations").map((p) => (
                <PackageRow key={p.code} p={p} on={a.upsells.includes(p.code)} onToggle={() => toggleUpsell(p.code)} />
              ))}

              <h3 style={{ marginTop: "1.5rem" }}>AI usage</h3>
              <p className="note">
                Agents run on credits. Your plan includes {(catalog.plan?.included_credits ?? 0).toLocaleString()} a month; a usage tier adds more at a lower rate than pay-as-you-go
                ({usd(catalog.vertical.usd_per_1000_credits_cents / 100)} per 1,000 credits).
              </p>
              <PackageRow
                p={{ code: "", kind: "usage", name: "Pay as you go", summary: "No extra monthly fee; overage billed per 1,000 credits.", details: [], addon_code: null, agent_codes: [], monthly_price_cents: 0, setup_credits: 0, monthly_credits: 0, needs_approval: false, sort_order: 0 }}
                on={a.usageTier === ""}
                onToggle={() => set("usageTier", "")}
              />
              {catalog.packages.filter((p) => p.kind === "usage").map((p) => (
                <PackageRow key={p.code} p={p} on={a.usageTier === p.code} onToggle={() => set("usageTier", p.code)} />
              ))}

              <span className="group-label">AI model preference</span>
              <Choices options={MODEL_PREFERENCES} value={a.modelPreference} onChange={(v) => set("modelPreference", v)} />
              <p className="note" style={{ marginTop: "0.5rem" }}>You can assign specific models to specific jobs later in your Factory workspace.</p>
            </>
          )}

          {step === 5 && (
            <>
              <h2>Look & feel</h2>
              <p className="sub">Used for your preview. Upload a logo in the workspace later.</p>
              <div className="fields">
                <Field label="Name on the site" hint="(if different)" value={a.brandName} onChange={(v) => set("brandName", v)} placeholder={a.businessName} />
                <Field label="Tagline" value={a.tagline} onChange={(v) => set("tagline", v)} placeholder={`Top prices for scrap in ${a.city || "your town"}`} />
                <label className="field">
                  Main color
                  <span className="swatches">
                    <input type="color" value={a.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} style={{ width: 48, padding: 2 }} />
                    <input value={a.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} maxLength={7} />
                  </span>
                </label>
                <label className="field">
                  Accent color
                  <span className="swatches">
                    <input type="color" value={a.accentColor} onChange={(e) => set("accentColor", e.target.value)} style={{ width: 48, padding: 2 }} />
                    <input value={a.accentColor} onChange={(e) => set("accentColor", e.target.value)} maxLength={7} />
                  </span>
                </label>
              </div>
              <span className="group-label">Tone</span>
              <Choices options={TONES} value={a.tone} onChange={(v) => set("tone", v)} />
              <div className="swatch-preview" aria-hidden>
                <div className="bar" style={{ background: /^#[0-9a-f]{6}$/i.test(a.primaryColor) ? a.primaryColor : "#1f5f3f" }}>
                  {a.brandName || a.businessName || "Your yard"}
                </div>
                <div className="body">
                  <span className="btn btn-small" style={{ background: /^#[0-9a-f]{6}$/i.test(a.accentColor) ? a.accentColor : "#f2a900" }}>See today's prices</span>
                </div>
              </div>
            </>
          )}

          {step === 6 && catalog && est && (
            <>
              <h2>Review & get your free preview</h2>
              <p className="sub">
                {a.businessName}: {FACILITY_TYPES.find((f) => f.value === a.facilityType)?.label}, {a.materials.length} materials, {a.upsells.length} add-on
                {a.upsells.length === 1 ? "" : "s"}.
              </p>
              <h3>What happens next</h3>
              <ol style={{ paddingLeft: "1.2rem" }}>
                <li>We create your project in the AI Real Solutions Factory with an <strong>instant preview</strong> of your new site.</li>
                <li>
                  Our AI agents write your product plan and build an <strong>AI preview — free, plus one free revision</strong>.
                </li>
                <li>You review it and share it with your team.</li>
                <li>
                  If you go ahead, development is billed in build credits: about <strong>{credits(est.setup_credits)} ({usd(est.setup_usd)})</strong> for what you
                  picked, then <strong>{usd(est.monthly_usd)}/month</strong>.
                </li>
              </ol>
              {opps.length > 0 && (
                <>
                  <h3>Top opportunities</h3>
                  <div className="opps">
                    {opps.slice(0, 4).map((o) => (
                      <div key={o.key} className={`opp ${o.impact}`}>
                        <strong>{o.title}</strong>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <label className="agree">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>
                  I understand the preview and one revision are free, and any development after that is charged to my account in credits at the rates shown,
                  only after I approve it.
                </span>
              </label>
              {!session ? (
                <SignIn onSignedIn={setSession} intro="Sign in with your email to save your project. No password needed." />
              ) : (
                <>
                  <p className="note">
                    Signed in as <strong>{session.user.email}</strong> ·{" "}
                    <button type="button" className="chip" onClick={() => { saveSession(null); setSession(null); }}>Sign out</button>
                  </p>
                  {allowance && (
                    <p className="note">
                      {allowance.free_left > 0
                        ? `This project is free to start (${allowance.free_left} free project${allowance.free_left === 1 ? "" : "s"} left on your account).`
                        : `Your free projects are used: starting this one costs ${allowance.next_cost} credits, and its preview is not free.`}
                    </p>
                  )}
                  <button className="btn" type="button" disabled={!agree || busy} onClick={submit}>
                    {busy ? "Creating…" : "Create my free preview"}
                  </button>
                </>
              )}
              {msg && <p className={`status-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}
            </>
          )}

          {step >= 1 && step <= 3 && (
            <Suggestions step={step} opps={opps} pkgs={upsellPkgs} chosen={a.upsells} toggle={toggleUpsell} />
          )}

          {showProblems && problems.length > 0 && (
            <ul className="problems">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}

          <div className="nav-row">
            {step > 0 ? (
              <button className="btn btn-ghost" type="button" onClick={() => go(step - 1)}>Back</button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 && (
              <button className="btn btn-dark" type="button" onClick={() => go(step + 1)} disabled={step >= 3 && !catalog}>
                Next: {STEPS[step + 1]}
              </button>
            )}
          </div>
        </section>
      </div>

      <aside className="sidebar">
        <div className="panel">
          <h3>Your estimate</h3>
          {!est ? (
            <p className="note">Loading prices…</p>
          ) : (
            <>
              <div className="sum-row"><span>{catalog?.plan?.name ?? "Base plan"}</span><span>{usd(est.plan_monthly_usd)}</span></div>
              {est.lines.filter((l) => l.kind === "agent" || l.kind === "operations").map((l) => (
                <div className="sum-row" key={l.code}><span>{l.name}</span><span>+{usd(l.monthly_usd)}</span></div>
              ))}
              {est.usage_monthly_usd > 0 && <div className="sum-row"><span>AI usage tier</span><span>+{usd(est.usage_monthly_usd)}</span></div>}
              <div className="sum-row total"><span>Monthly</span><span>{usd(est.monthly_usd)}</span></div>
              <div className="sum-row"><span>One-time development</span><span>{usd(est.setup_usd)}</span></div>
              <p className="note">
                {credits(est.setup_credits)} · AI use ~{est.monthly_credits_needed.toLocaleString()} of {est.monthly_credits_included.toLocaleString()} included credits/mo
                {est.monthly_overage_credits > 0 && <> · ~{usd(est.monthly_overage_usd)} overage</>}
              </p>
              <div className="free-badge">
                <strong>Free:</strong> this wizard, your opportunity snapshot, an instant preview, and {catalog?.vertical.free_site_spec_runs === 2 ? "an AI preview plus one revision" : `${catalog?.vertical.free_site_spec_runs} AI previews`}.
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
