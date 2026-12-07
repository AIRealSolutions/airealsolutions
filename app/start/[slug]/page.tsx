import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FACTORY_MANAGER, industryPackages } from "../../lib/onboarding/catalog-data";
import { usd } from "../../lib/onboarding/catalog";
import { bySlug, INDUSTRIES, slugOf, startPath, wizardPath } from "../../lib/onboarding/industries";
import ShareBox from "../_components/ShareBox";
import AgentFace from "../../lib/onboarding/AgentFace";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return INDUSTRIES.map((d) => ({ slug: slugOf(d.code) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = bySlug((await params).slug);
  if (!d) return {};
  const title = `${d.agent.name}, your ${d.agent.title.toLowerCase()} — ${d.name}`;
  const description = `${d.tagline} ${d.agent.bio}`;
  return { title, description, alternates: { canonical: startPath(d.code) }, openGraph: { title, description, url: startPath(d.code), type: "website" } };
}

export default async function StartPage({ params }: Props) {
  const d = bySlug((await params).slug);
  if (!d) notFound();
  const personal = d.track === "personal";
  const start = wizardPath(d.code);
  const pkgs = industryPackages(d);
  const included = pkgs.filter((p) => p.kind === "base");
  const basics = pkgs.filter((p) => p.kind === "addon" && !d.industryAddons.some((x) => x.code === p.code));
  const theme = { "--brand": d.color, "--accent": d.accent } as React.CSSProperties;
  const who = personal ? "you" : `your ${d.portal.clientNoun}s`;
  const shareText = personal
    ? `Meet ${d.agent.name}, an AI ${d.agent.title.toLowerCase()} from AI Real Solutions: ${d.tagline}`
    : `Meet ${d.agent.name}, an AI ${d.agent.title.toLowerCase()} built for ${d.short.toLowerCase()}: ${d.tagline}`;

  return (
    <div className="themed" style={theme}>
      <section className="ob-hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">{d.icon} {personal ? "Personal agentic service" : "Industry agent onboarding"} · {d.name}</span>
            <h1>{d.tagline}</h1>
            <p className="lead">For {d.who.charAt(0).toLowerCase() + d.who.slice(1)}.</p>
            <p style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: "1.4rem" }}>
              <a className="btn btn-light" href={start}>Start with {d.agent.name} →</a>
              <a className="btn btn-on-dark" href="/onboarding/start?path=agent">Not sure? Talk to {FACTORY_MANAGER.name}</a>
            </p>
            <p className="note" style={{ color: "#fff", opacity: .8 }}>Free to start · a preview before you pay · nothing billed without your approval</p>
          </div>
          <div className="panel agent-card">
            <div className="agent-intro" style={{ margin: 0 }}>
              <span className="agent-avatar lg" aria-hidden style={{ background: d.color }}><AgentFace name={d.agent.name} /></span>
              <div>
                <strong style={{ fontSize: "1.25rem" }}>{d.agent.name}</strong>
                <div className="note">{d.agent.title} · {d.name}</div>
              </div>
            </div>
            <p style={{ marginTop: ".9rem" }}>{d.agent.bio}</p>
            <div className="chips">{d.agent.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <span className="eyebrow">Sound familiar?</span>
          <h2>{personal ? `What ${d.agent.name} takes off your plate` : `What ${d.agent.name} fixes for ${d.short.toLowerCase()}`}</h2>
          <ul className="pain">{d.pains.map((p) => <li key={p}>{p}</li>)}</ul>
          <p className="note" style={{ marginTop: ".8rem" }}><strong>Built around:</strong> {d.focus.join(" · ")}</p>
        </div>
      </section>

      <section className="band band-white">
        <div className="wrap">
          <span className="eyebrow">{d.plan.name} · {usd(d.plan.monthly_price_cents / 100)}/month · {d.plan.included_credits.toLocaleString()} AI credits</span>
          <h2>Included with {d.agent.name}</h2>
          <div className="grid">
            {included.map((p) => (
              <div className="card" key={p.code}>
                <h3>{p.name}</h3>
                <p>{p.summary}</p>
                {p.details.length > 0 && <ul>{p.details.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">{personal ? "Your private portal" : "Customer portal"}</span>
            <h2>{personal ? "Everything in one private place" : `${d.portal.clientNoun[0].toUpperCase() + d.portal.clientNoun.slice(1)}s get answers without the phone tag`}</h2>
            <p>{personal ? `Send ${d.agent.name} requests, see what's done and what's next, and change your ${d.portal.scheduleNoun}s anytime.` : `${who[0].toUpperCase() + who.slice(1)} send requests, message your team and change ${d.portal.scheduleNoun}s within your rules.`}</p>
            <div className="chips">{d.portal.requestTypes.map((r) => <span className="chip" key={r.value}>{r.label}</span>)}</div>
          </div>
          <div className="card">
            <h3>Portal sections</h3>
            <ul>{d.portal.features.map((f) => <li key={f.value}>{f.label}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="band band-white">
        <div className="wrap">
          <span className="eyebrow">Add-ons</span>
          <h2>{personal ? `More ${d.agent.name} can do` : `Made for ${d.short.toLowerCase()}`}</h2>
          <div className="grid">
            {d.industryAddons.map((p) => (
              <div className="card" key={p.code}>
                <h3>{p.name}</h3>
                <p>{p.summary}</p>
                <ul>{p.details.slice(0, 3).map((x) => <li key={x}>{x}</li>)}</ul>
                <span className="price-tag">+{usd(p.monthly_price_cents / 100)}/mo</span>
              </div>
            ))}
          </div>
          <p className="note" style={{ marginTop: "1rem" }}>
            Also available: {basics.map((p) => `${p.name} (+${usd(p.monthly_price_cents / 100)}/mo)`).join(", ")}.
            Need more help? Add a premium agent to any project.
          </p>
        </div>
      </section>

      <section className="band">
        <div className="wrap hero-grid">
          <div>
            {d.compliance.length > 0 && (
              <>
                <span className="eyebrow">{d.agent.name} follows these rules</span>
                <h2>Built in, not bolted on</h2>
                <ul className="pain" style={{ gridTemplateColumns: "1fr" }}>{d.compliance.map((c) => <li key={c}>{c}</li>)}</ul>
              </>
            )}
            <span className="eyebrow" style={{ marginTop: "1.4rem" }}>How it starts</span>
            <ol className="steps">
              <li><h3>Register</h3><p className="note">Your name and email — a code, no password.</p></li>
              <li><h3>Talk with {d.agent.name}</h3><p className="note">{personal ? "Tell your agent what you need; it fills in the plan." : "Share your website and accounts; it learns your business."}</p></li>
              <li><h3>See your preview</h3><p className="note">Free. Approve only when it&apos;s right.</p></li>
            </ol>
            <p style={{ marginTop: "1.2rem" }}><a className="btn" href={start}>Start with {d.agent.name} →</a></p>
          </div>
          <div className="panel">
            <ShareBox path={startPath(d.code)} title={`${d.agent.name} — ${d.name} | AI Real Solutions`} text={shareText} />
            <p className="note" style={{ marginTop: "1rem" }}>
              {FACTORY_MANAGER.name}, our Factory manager, coordinates every build and can bring in more specialists. <a href="/start">Meet all the agents →</a>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
