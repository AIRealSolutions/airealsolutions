import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BASE_ORDER } from "../../lib/onboarding/catalog-data";
import { usd } from "../../lib/onboarding/catalog";
import { SPECIALIZED } from "../../lib/onboarding/industries";

type Props = { params: Promise<{ industry: string }> };

const slug = (code: string) => code.replace(/_/g, "-");
const find = (s: string) => SPECIALIZED.find((d) => slug(d.code) === s);
const BASE_NAMES: Record<string, string> = { portal: "Customer portal", website: "Website", scheduling: "Scheduling", crm: "CRM", marketing: "Marketing", social: "Social media", accounting: "Accounting" };

export const dynamicParams = false;

export function generateStaticParams() {
  return SPECIALIZED.map((d) => ({ industry: slug(d.code) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = find((await params).industry);
  if (!d) return {};
  return { title: `${d.name} onboarding`, description: `${d.tagline} Custom onboarding for ${d.who.toLowerCase()}: scheduling, CRM, marketing, social media, accounting and a customer portal.` };
}

export default async function IndustryPage({ params }: Props) {
  const d = find((await params).industry);
  if (!d) notFound();
  const start = `/onboarding/start?industry=${d.code}&path=industry`;
  const theme = { "--brand": d.color, "--accent": d.accent } as React.CSSProperties;

  return (
    <div className="themed" style={theme}>
      <section className="ob-hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">{d.icon} {d.name} onboarding</span>
            <h1>{d.tagline}</h1>
            <p className="lead">For {d.who.toLowerCase()}. Start from your website and accounts — our agents learn your business and design your system around how {d.short.toLowerCase()} actually works.</p>
            <p style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: "1.4rem" }}>
              <a className="btn btn-light" href={start}>Start {d.short.toLowerCase()} onboarding</a>
              <a className="btn btn-on-dark" href={`${start.replace("path=industry", "path=agent")}`}>Talk to the agent instead</a>
            </p>
          </div>
          <div className="panel">
            <span className="eyebrow">Sound familiar?</span>
            <ul className="pain" style={{ gridTemplateColumns: "1fr" }}>{d.pains.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <span className="eyebrow">What we build around</span>
          <h2>The key parts of a {d.short.toLowerCase()} business</h2>
          <ul className="pain">{d.focus.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      </section>

      <section className="band band-white">
        <div className="wrap">
          <span className="eyebrow">{d.plan.name} · {usd(d.plan.monthly_price_cents / 100)}/month · {d.plan.included_credits.toLocaleString()} AI credits</span>
          <h2>Included in every {d.short.toLowerCase()} system</h2>
          <div className="grid">
            {BASE_ORDER.map((code) => (
              <div className="card" key={code}>
                <h3>{BASE_NAMES[code]}</h3>
                <p>{d.base[code].summary}</p>
                <ul>{d.base[code].details.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band" id="portal">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">Customer portal</span>
            <h2>Your {d.portal.clientNoun}s, without the phone tag</h2>
            <p>{d.portal.clientNoun[0].toUpperCase() + d.portal.clientNoun.slice(1)}s send requests, message your team and change their {d.portal.scheduleNoun}s within your rules.</p>
            <div className="chips">{d.portal.requestTypes.map((r) => <span className="chip" key={r.value}>{r.label}</span>)}</div>
          </div>
          <div className="card">
            <h3>{d.name} portal sections</h3>
            <ul>{d.portal.features.map((f) => <li key={f.value}>{f.label}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="band band-white" id="addons">
        <div className="wrap">
          <span className="eyebrow">Industry add-ons</span>
          <h2>Made for {d.short.toLowerCase()}</h2>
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
          <p className="note" style={{ marginTop: "1rem" }}>Plus basic add-ons for any business: AI receptionist, text reminders, review booster, online payments, social autopilot, bookkeeping agent and email newsletter.</p>
        </div>
      </section>

      {d.compliance.length > 0 && (
        <section className="band">
          <div className="wrap" style={{ maxWidth: 820 }}>
            <span className="eyebrow">Built in</span>
            <h2>Rules your system and AI agents follow</h2>
            <ul className="pain" style={{ gridTemplateColumns: "1fr" }}>{d.compliance.map((c) => <li key={c}>{c}</li>)}</ul>
            <p style={{ marginTop: "1.4rem" }}><a className="btn" href={start}>Start {d.short.toLowerCase()} onboarding →</a></p>
          </div>
        </section>
      )}
    </div>
  );
}
