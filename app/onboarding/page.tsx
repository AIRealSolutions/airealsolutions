import type { Metadata } from "next";
import { pageMetadata } from "../lib/seo";
import { BASIC_ADDONS } from "../lib/onboarding/catalog-data";
import { usd } from "../lib/onboarding/catalog";
import { getIndustry, PERSONAL, SPECIALIZED, startPath } from "../lib/onboarding/industries";
import { BUSINESS_SYSTEMS, SYSTEMS } from "../lib/onboarding/systems";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Industry Onboarding",
    description: "Custom onboarding for real estate, financial advising, health care, home services, retail, e-commerce and more. AI agents design your scheduling, CRM, marketing, social media, accounting and customer portal, then build a free preview.",
    path: "/onboarding",
  }),
  title: "Industry onboarding — scheduling, CRM, marketing, social, accounting & a customer portal",
};

const general = getIndustry("general");

const PATHS = [
  { href: "/onboarding/start?path=agent", icon: "✦", title: "Start with the onboarding agent", body: "Just talk. Tell the agent about your business, paste your links, and it fills in your onboarding as you go.", go: "Chat with the agent →" },
  { href: "#industries", icon: "🏷", title: "Pick your industry", body: "Real estate, home services, retail and e-commerce, pet care, consignment, product sales, social media and more — onboarding that speaks your language.", go: "See industries ↓" },
  { href: "/onboarding/start?industry=general&path=general", icon: general.icon, title: "General business onboarding", body: "Any other business: the same five systems and customer portal, with questions that fit any service business.", go: "Start general →" },
  { href: "/onboarding/start?path=special", icon: "🛠", title: "Build something special", body: "Have an idea for a tool, app or AI agent that doesn't fit a box? Describe it and we'll design it with you.", go: "Describe your idea →" },
];

const FAQ = [
  ["What does the onboarding cost?", "Onboarding, the knowledge base built from your accounts, an opportunity snapshot and a preview of your site and portal are free. If you go ahead, development is billed in build credits only after you approve it, then a monthly plan."],
  ["I already have a website and social pages. Do I start over?", "No. Give the Discovery agent your website, social media and other accounts (Google Business, Zillow, Yelp, Houzz, Healthgrades…). It pulls out your services, FAQs, reviews, team, hours and policies, fills in the onboarding, and suggests the right industry onboarding for you."],
  ["What's in the customer portal?", "Your customers sign in to send requests, message your team, see the status of everything they've asked for, and reschedule or cancel within the rules you set. Each industry adds its own sections — documents for advisors, job photos for contractors, saved homes for buyers."],
  ["Can I keep my current tools?", "Yes. Tell us what you use for scheduling, CRM, marketing, social and accounting. We connect what works and replace only what's holding you back."],
  ["Is my information safe?", "Your answers are stored in your private Factory project. Health care builds follow HIPAA practices and financial builds follow SEC/FINRA record-keeping; the AI agents are told exactly what they may not say."],
];

export default function OnboardingHub() {
  return (
    <>
      <section className="ob-hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">Custom onboarding · AI agents included</span>
            <h1>Your business systems, designed around your industry.</h1>
            <p className="lead">
              Start from what you already have — your website, social pages and accounts. Our AI agents learn your business, then design your scheduling,
              CRM, marketing, social media, accounting and a customer portal for requests, messages and schedule changes. See a free preview in minutes.
            </p>
            <p style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: "1.4rem" }}>
              <a className="btn btn-light" href="/onboarding/start?path=agent">Start with the onboarding agent</a>
              <a className="btn btn-on-dark" href="#industries">Choose my industry</a>
            </p>
          </div>
          <div className="panel">
            <span className="eyebrow">Four ways to start</span>
            <div style={{ display: "grid", gap: ".6rem" }}>
              {PATHS.map((p) => (
                <a key={p.title} className="path" href={p.href} style={{ padding: ".8rem 1rem" }}>
                  <strong><span aria-hidden>{p.icon}</span> {p.title}</strong>
                  <span className="note">{p.body}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="industries">
        <div className="wrap">
          <span className="eyebrow">Industry onboarding</span>
          <h2>Built for the way your industry works</h2>
          <p className="note">Each one asks the questions that matter in your field, follows its rules, and comes with industry add-ons.</p>
          <div className="grid" style={{ marginTop: "1.2rem" }}>
            {SPECIALIZED.map((d) => (
              <a key={d.code} className="card industry-card" href={startPath(d.code)} style={{ "--c": d.color } as React.CSSProperties}>
                <span className="icon" aria-hidden>{d.icon}</span>
                <strong>{d.name}</strong>
                <p>{d.tagline}</p>
                <p style={{ fontSize: ".85rem" }}>{d.who}</p>
                <span className="price-tag" style={{ color: d.color }}>From {usd(d.plan.monthly_price_cents / 100)}/mo · {d.industryAddons.length} industry add-ons</span>
                <span className="note">With <strong>{d.agent.name}</strong>, {d.agent.title.toLowerCase()}</span>
                <span className="go">Meet {d.agent.name} →</span>
              </a>
            ))}
            <a className="card industry-card" href={startPath("general")} style={{ "--c": general.color } as React.CSSProperties}>
              <span className="icon" aria-hidden>{general.icon}</span>
              <strong>Any other business</strong>
              <p>{general.tagline}</p>
              <span className="price-tag" style={{ color: general.color }}>From {usd(general.plan.monthly_price_cents / 100)}/mo</span>
              <span className="note">With <strong>{general.agent.name}</strong>, {general.agent.title.toLowerCase()}</span>
              <span className="go">Meet {general.agent.name} →</span>
            </a>
          </div>
        </div>
      </section>

      <section className="band band-white" id="personal">
        <div className="wrap">
          <span className="eyebrow">Personal agentic services</span>
          <h2>Agents for you and your family</h2>
          <div className="grid" style={{ marginTop: "1.2rem" }}>
            {PERSONAL.map((d) => (
              <a key={d.code} className="card industry-card" href={startPath(d.code)} style={{ "--c": d.color } as React.CSSProperties}>
                <span className="icon" aria-hidden>{d.icon}</span>
                <strong>{d.name}</strong>
                <p>{d.tagline}</p>
                <span className="price-tag" style={{ color: d.color }}>From {usd(d.plan.monthly_price_cents / 100)}/mo</span>
                <span className="go">Meet {d.agent.name} →</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <span className="eyebrow">How it works</span>
          <h2>From what you have to a working preview</h2>
          <ol className="steps">
            <li><h3>Share what you have</h3><p className="note">The Discovery agent reads your website, social media and other accounts and builds your knowledge base.</p></li>
            <li><h3>Get routed</h3><p className="note">It fills in what it found and points you to the right industry onboarding — or general, or something special.</p></li>
            <li><h3>Answer with the agent</h3><p className="note">The onboarding agent answers your questions and fills in the form as you talk.</p></li>
            <li><h3>Design your portal</h3><p className="note">Choose what customers can request, how you talk, and how schedule changes work — and try it live.</p></li>
            <li><h3>See your preview</h3><p className="note">Your site and portal preview is built free. Approve the build only when it&apos;s right.</p></li>
          </ol>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <span className="eyebrow">Every onboarding improves</span>
          <h2>Five systems, one place</h2>
          <div className="grid">
            {SYSTEMS.filter((s) => BUSINESS_SYSTEMS.includes(s.code)).map((s) => (
              <div className="card" key={s.code}>
                <h3><span aria-hidden>{s.icon}</span> {s.name}</h3>
                <ul>{s.improve.slice(0, 4).map((o) => <li key={o.value}>{o.label}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band band-white" id="portal">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow">Always included</span>
            <h2>A customer portal your customers will actually use</h2>
            <p>Every system includes a strong customer portal. No more phone tag:</p>
            <ul className="pain">
              <li>📨 Requests — quotes, documents, service, anything you allow</li>
              <li>💬 Messages — secure in-portal, email, text or video</li>
              <li>📅 Schedule changes — self-serve or approved by you, with your notice rules</li>
              <li>📍 Status — customers see where every request stands</li>
            </ul>
          </div>
          <div className="card">
            <h3>Industry sections</h3>
            <ul>
              {SPECIALIZED.map((d) => (
                <li key={d.code}><strong>{d.name}:</strong> {d.portal.features.slice(0, 3).map((f) => f.label.toLowerCase()).join(", ")}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="band" id="addons">
        <div className="wrap">
          <span className="eyebrow">Add-ons</span>
          <h2>Basic add-ons for any business</h2>
          <p className="note">Plus add-ons made for each industry — listing launches, compliance archives, no-show reducers, dispatch boards, change orders and more.</p>
          <div className="grid" style={{ marginTop: "1rem" }}>
            {BASIC_ADDONS.map((p) => (
              <div className="card" key={p.code}>
                <h3>{p.name}</h3>
                <p>{p.summary}</p>
                <span className="price-tag">+{usd(p.monthly_price_cents / 100)}/mo</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band band-white">
        <div className="wrap faq" style={{ maxWidth: 820 }}>
          <h2>Questions</h2>
          {FAQ.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
          <p style={{ marginTop: "1.4rem" }}><a className="btn" href="/onboarding/start?path=agent">Start with the onboarding agent →</a></p>
        </div>
      </section>
    </>
  );
}
