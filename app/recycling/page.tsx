import PlanCards from "./_components/PlanCards";
import { BRAND } from "../lib/recycling/brand";
import { pageMetadata } from "../lib/seo";

export const metadata = pageMetadata({
  title: `${BRAND.name} — ${BRAND.tagline}`,
  absoluteTitle: true,
  description: "Software for recycling centers and scrap yards: post your prices, answer customers 24/7, win commercial accounts and find better buyers. Design your system in 10 minutes and see a free preview.",
  path: "/recycling",
});

const PAINS = [
  "The phone rings all day with \"what's copper today?\"",
  "Loads get turned away at the gate",
  "Lines back up at the scale house",
  "Contractors don't know you rent containers",
  "You take the first price a buyer offers",
  "Books and customer lists live in a notebook",
];

const FAQ = [
  {
    q: "What do I get for free?",
    a: "The whole wizard, your opportunity snapshot, an instant preview of your new site, and one AI-built preview plus one revision. You only pay if you decide to go ahead with development.",
  },
  {
    q: "Will we lose what's on our current website?",
    a: "No. The Site Review agent records every page of your current site: your history, rules, services and contact details. That content moves into the new site, and your old page addresses forward to the new pages so bookmarks and Google rankings keep working.",
  },
  {
    q: "What does development cost?",
    a: "Nothing until you launch. When you like your preview, you pay once for development plus your first month, by card or bank through Stripe. The wizard shows the exact price for the options you pick, and you can add or remove upgrades before or after launch.",
  },
  {
    q: "Will the AI post or change prices on its own?",
    a: "No. Agents that post, send messages or suggest price changes wait for a staff member to approve them.",
  },
  {
    q: "We already have a website and QuickBooks. Do we start over?",
    a: "No. Tell the wizard what you use today; the plan builds around it and upgrades what's missing.",
  },
  {
    q: "Who owns the finished system?",
    a: "Your site and data move to their own repository, database and hosting when you launch, on your domain.",
  },
];

export default function Home() {
  return (
    <>
      <section className="yb-hero">
        <div className="wrap">
          <span className="yb-eyebrow">For recycling centers & scrap yards</span>
          <h1>More sellers. Faster scale house. Better prices for what you ship.</h1>
          <p className="lead">
            {BRAND.name} reads your current website, then designs a system around your yard in about 10 minutes: a website with live prices, accounting, a CRM,
            social media, market price research and buyer research — plus AI agents if you want them. Build your site free,
            and pay only if you love it.
          </p>
          <div className="actions">
            <a className="btn" href="/recycling/start">Build my site free</a>
            <a className="btn btn-ghost" href="#how">How it works</a>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Sound familiar?</h2>
          <ul className="pain">
            {PAINS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band band-white" id="plan">
        <div className="wrap">
          <span className="yb-eyebrow" style={{ color: "var(--green)" }}>The base plan</span>
          <h2>Everything a yard needs to grow, in one plan</h2>
          <PlanCards kinds={["base"]} />
        </div>
      </section>

      <section className="band" id="agents">
        <div className="wrap">
          <span className="yb-eyebrow" style={{ color: "var(--green)" }}>Add when you're ready</span>
          <h2>AI agents and yard operations</h2>
          <p className="note">Pick any of these in the wizard. Agents run on AI credits; choose a usage tier or pay as you go.</p>
          <PlanCards kinds={["agent", "operations"]} />
          <h3 style={{ marginTop: "2rem" }}>AI usage tiers</h3>
          <PlanCards kinds={["usage"]} />
        </div>
      </section>

      <section className="band band-white" id="how">
        <div className="wrap">
          <h2>How it works</h2>
          <ol className="steps">
            <li>
              <h3>Paste your website, answer a few questions</h3>
              <p className="note">Our Site Review agent reads your current site and fills in what it finds. You add what you want more of.</p>
            </li>
            <li>
              <h3>See your opportunities</h3>
              <p className="note">A snapshot of where your yard is leaving money on the table, and your price estimate.</p>
            </li>
            <li>
              <h3>Build your site — free</h3>
              <p className="note">See an instant preview right away, then have AI build your site and revise it once. No card needed.</p>
            </li>
            <li>
              <h3>Love it? Launch it</h3>
              <p className="note">Pay for development and your first month only when you're happy with the preview. Add upgrades any time.</p>
            </li>
          </ol>
          <p style={{ marginTop: "1.5rem" }}>
            <a className="btn btn-dark" href="/recycling/start">Start the wizard</a>
          </p>
        </div>
      </section>

      <section className="band">
        <div className="wrap faq">
          <h2>Questions</h2>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
