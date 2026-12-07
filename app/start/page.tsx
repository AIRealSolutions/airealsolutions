import type { Metadata } from "next";
import { FACTORY_MANAGER } from "../lib/onboarding/catalog-data";
import { usd } from "../lib/onboarding/catalog";
import { getIndustry, PERSONAL, SPECIALIZED, startPath, type IndustryDef } from "../lib/onboarding/industries";
import AgentFace from "../lib/onboarding/AgentFace";

export const metadata: Metadata = {
  title: "Meet your AI agents",
  alternates: { canonical: "/start" },
};

const C = FACTORY_MANAGER;

function AgentCard({ d }: { d: IndustryDef }) {
  return (
    <a className="card industry-card" href={startPath(d.code)} style={{ "--c": d.color } as React.CSSProperties}>
      <div className="agent-intro" style={{ margin: 0, background: "none", padding: 0 }}>
        <span className="agent-avatar" aria-hidden style={{ background: d.color }}><AgentFace name={d.agent.name} /></span>
        <div>
          <strong>{d.agent.name}</strong>
          <div className="note">{d.agent.title}</div>
        </div>
        <span className="icon" aria-hidden style={{ marginLeft: "auto" }}>{d.icon}</span>
      </div>
      <strong style={{ marginTop: ".4rem" }}>{d.name}</strong>
      <p>{d.tagline}</p>
      <span className="price-tag" style={{ color: d.color }}>From {usd(d.plan.monthly_price_cents / 100)}/mo · {d.industryAddons.length} add-ons</span>
      <span className="go">Start with {d.agent.name} →</span>
    </a>
  );
}

export default function StartIndex() {
  return (
    <>
      <section className="ob-hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">The AI Real Solutions Factory</span>
            <h1>Meet {C.name} and the specialists.</h1>
            <p className="lead">
              {C.bio} Pick a specialist below — each one knows a field inside and out — or let {C.name} figure out where you fit.
            </p>
            <p style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: "1.4rem" }}>
              <a className="btn btn-light" href="/onboarding/start?path=agent">Talk to {C.name}</a>
              <a className="btn btn-on-dark" href="#business">Business agents</a>
              <a className="btn btn-on-dark" href="#personal">Personal agents</a>
            </p>
          </div>
          <div className="panel">
            <div className="agent-intro" style={{ margin: 0 }}>
              <span className="agent-avatar lg" aria-hidden><AgentFace name={C.name} /></span>
              <div><strong style={{ fontSize: "1.25rem" }}>{C.name}</strong><div className="note">{C.title}</div></div>
            </div>
            <ul style={{ margin: ".9rem 0 0", paddingLeft: "1.1rem" }}>{C.skills.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="band" id="business">
        <div className="wrap">
          <span className="eyebrow">Industry agent onboarding</span>
          <h2>A specialist for your field</h2>
          <p className="note">Each start page can be shared with your association, brokerage, study group or trade group.</p>
          <div className="grid" style={{ marginTop: "1.2rem" }}>
            {[...SPECIALIZED, getIndustry("general")].map((d) => <AgentCard key={d.code} d={d} />)}
          </div>
        </div>
      </section>

      <section className="band band-white" id="personal">
        <div className="wrap">
          <span className="eyebrow">Personal agentic services</span>
          <h2>Agents for you and your family</h2>
          <div className="grid" style={{ marginTop: "1.2rem" }}>
            {PERSONAL.map((d) => <AgentCard key={d.code} d={d} />)}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">Something else?</span>
            <h2>Build something special</h2>
            <p>Have an idea for a tool, app or AI agent that doesn&apos;t fit a box? Describe it and {C.name} will put the right team on it.</p>
            <a className="btn" href="/onboarding/start?path=special">Describe your idea →</a>
          </div>
          <div className="card">
            <h3>Premium agents</h3>
            <p>Any project can add more specialists — marketing, SEO, content, bookkeeping, security and more — as a monthly premium service. {C.name} recommends them; you approve.</p>
          </div>
        </div>
      </section>
    </>
  );
}
