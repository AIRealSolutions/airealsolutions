import "./home.css";
import { FACTORY_MANAGER } from "./lib/onboarding/catalog-data";
import { usd } from "./lib/onboarding/catalog";
import { getIndustry, PERSONAL, SPECIALIZED, startPath, type IndustryDef } from "./lib/onboarding/industries";
import AgentFace from "./lib/onboarding/AgentFace";
import { PRODUCTS } from "./lib/products/catalog";
import { abs, ldJson, ORG_ID, pageMetadata, SITE } from "./lib/seo";

export const metadata = pageMetadata({
  title: `${SITE.name} | AI Agents, Software & Automation for Business and Government`,
  absoluteTitle: true,
  description: SITE.description,
  path: "/",
});

/** What we sell, as a schema.org catalog that search engines and AI agents can read. */
const homeJsonLd = {
  "@context": "https://schema.org",
  "@type": "OfferCatalog",
  "@id": `${SITE.url}/#catalog`,
  name: `${SITE.name} products and AI agents`,
  provider: { "@id": ORG_ID },
  itemListElement: PRODUCTS.map((p, i) => ({
    "@type": "ListItem",
    position: i + 1,
    item: { "@type": "SoftwareApplication", name: p.name, applicationCategory: "BusinessApplication", description: p.headline, url: abs(`/${p.slug}`) },
  })),
};

const C = FACTORY_MANAGER;
const BUSINESS = [...SPECIALIZED, getIndustry("general")];

/** A card that opens a specialty's shareable start page. */
function AgentCard({ d }: { d: IndustryDef }) {
  return (
    <a className="hm-agent" href={startPath(d.code)} style={{ "--c": d.color } as React.CSSProperties}>
      <div className="hm-agent-top">
        <span className="hm-avatar" aria-hidden><AgentFace name={d.agent.name} /></span>
        <div>
          <strong>{d.agent.name}</strong>
          <small>{d.agent.title}</small>
        </div>
        <span className="hm-icon" aria-hidden>{d.icon}</span>
      </div>
      <h3>{d.name}</h3>
      <p>{d.tagline}</p>
      <span className="hm-price">From {usd(d.plan.monthly_price_cents / 100)}/mo</span>
      <span className="hm-go">Start with {d.agent.name} →</span>
    </a>
  );
}

const products = [
  {
    name: "VirtualClerk.ai",
    tag: "Municipal Workflow",
    text: "AI-assisted government and committee workflows, records, agendas, routine tasks, and public information.",
  },
  {
    name: "NCIssues.com",
    tag: "Public Policy",
    text: "A platform focused on organizing and tracking North Carolina legislative and public-policy information.",
  },
  {
    name: "ElectionAgents.com",
    tag: "Campaign Technology",
    text: "Tools and workflows designed to help campaigns organize communication, operations, outreach, and digital activity.",
  },
  {
    name: "CemeteryBuilder.ai",
    tag: "Digital Heritage",
    text: "Cemetery mapping, records, memorial information, and digital heritage tools for communities and cemetery operators.",
  },
  {
    name: "SignForge",
    tag: "Production Software",
    text: "A production system for signs, apparel, promotional products, quoting, approvals, workflow, and equipment integration.",
  },
  {
    name: "USA HUD Homes",
    tag: "Real Estate Technology",
    text: "A buyer-focused platform for HUD-owned homes, education, alerts, property discovery, and lead generation.",
  },
];

export default function Home() {
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(homeJsonLd) }} />
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home">
          <span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span>
          <span>Real Solutions</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="/start">Agents</a>
          <a href="#personal-agents">Personal</a>
          <a href="/products">Products</a>
          <a href="/about">About</a>
          <a className="nav-cta" href="/login">Login</a>
          <a className="nav-cta" href="/build">Build Something</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">AI agents for your business and your life</p>
          <h1>Meet your <span>AI agent team.</span></h1>
          <p className="hero-text">
            Specialist agents who know your industry, and personal agents who take care of privacy, scheduling, family care, news, email, travel, investing research, shopping, legal paperwork, home security and home automation — or one Personal Assistant for all of it.
            {" "}{C.name}, our Factory manager, puts the right team on every build — and you see a free preview before you pay.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="/onboarding/start?path=agent">Talk to {C.name}</a>
            <a className="button button-secondary" href="#industry-agents">Find your specialist</a>
          </div>
          <div className="hero-proof">
            <div><strong>{BUSINESS.length} industry agents</strong><span>Real estate to landscaping</span></div>
            <div><strong>{PERSONAL.length} personal agents</strong><span>For you and your family</span></div>
            <div><strong>Free preview</strong><span>Approve before anything is billed</span></div>
          </div>
        </div>
        <div className="hero-panel hm-cicero" aria-label={`${C.name}, ${C.title}`}>
          <p className="panel-kicker">Your Factory manager</p>
          <div className="hm-cicero-head">
            <span className="hm-avatar hm-avatar-lg" aria-hidden><AgentFace name={C.name} /></span>
            <div><strong>{C.name}</strong><small>{C.title}</small></div>
          </div>
          <p>{C.bio}</p>
          <ul>{C.skills.map((s) => <li key={s}>{s}</li>)}</ul>
          <a className="button button-light" href="/start">Meet all the agents</a>
        </div>
      </section>

      <section className="section" id="industry-agents">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">Industry agent onboarding</p>
            <h2>A specialist who speaks your industry.</h2>
          </div>
          <p>Each specialist has its own start page you can share with your association, brokerage or trade group. They learn your business from your website and accounts, then build your scheduling, CRM, marketing, social media, accounting and customer portal.</p>
        </div>
        <div className="hm-grid">
          {BUSINESS.map((d) => <AgentCard key={d.code} d={d} />)}
        </div>
      </section>

      <section className="section hm-personal" id="personal-agents">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">Personal agentic services</p>
            <h2>Agents that look after you and your family.</h2>
          </div>
          <p>Privacy, scheduling, elderly family care, news, email, travel, stock research, shopping, legal information, home security, home automation, and a full Personal Assistant — each with its own agent and a private portal. No passwords shared, nothing sent without your approval.</p>
        </div>
        <div className="hm-grid">
          {PERSONAL.map((d) => <AgentCard key={d.code} d={d} />)}
        </div>
      </section>

      <section className="section factory-band">
        <div className="factory-copy">
          <p className="eyebrow">How the Factory works</p>
          <h2>Every agent starts the build.</h2>
          <p>
            Pick a specialist — or let {C.name} pick for you. Register in a minute, talk it through with your agent, and your answers become the plan, the price and a free preview.
          </p>
          <a className="button button-primary" href="/onboarding">How onboarding works</a>
        </div>
        <div className="factory-map" aria-label="Factory workflow">
          <div><span>1</span><strong>Choose</strong><small>A specialist or {C.name}</small></div>
          <div><span>2</span><strong>Register</strong><small>Email code, no password</small></div>
          <div><span>3</span><strong>Talk it through</strong><small>Your agent fills in the plan</small></div>
          <div><span>4</span><strong>Preview & approve</strong><small>Free until you say go</small></div>
        </div>
      </section>

      <section className="section hm-premium">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">Premium agents</p>
            <h2>Need more hands? Add an agent.</h2>
          </div>
          <p>Any project can add more specialists as a monthly premium service — marketing, SEO, content, bookkeeping, security and more. {C.name} recommends them, you approve, and our team turns them on from the back office.</p>
        </div>
        <div className="hm-actions">
          <a className="button button-primary" href="/onboarding/start?path=special">Build something special</a>
          <a className="button button-secondary" href="/build">Project builder</a>
        </div>
      </section>

      <section className="section product-section" id="products">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">Product studio</p>
            <h2>Our own projects prove the process.</h2>
          </div>
          <p>These products give AI Real Solutions a growing library of reusable patterns for government, real estate, campaigns, heritage, production businesses, and workflow automation.</p>
        </div>
        <div className="product-grid">
          {products.map((product) => (
            <article className="product-card" key={product.name}>
              <span className="product-tag">{product.tag}</span>
              <h3>{product.name}</h3>
              <p>{product.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section approach" id="approach">
        <div>
          <p className="eyebrow">Our approach</p>
          <h2>Build reusable capability, not one-off code.</h2>
        </div>
        <div className="approach-copy">
          <p>
            Every project should make the next project easier. Authentication, permissions, onboarding, dashboards, notifications, document handling, search, billing, AI workflows, and deployment can become reusable building blocks.
          </p>
          <p>
            The result is a software factory: a disciplined way to move from an operational problem to a tested product without reinventing the entire foundation each time.
          </p>
        </div>
      </section>

      <section className="cta-section" id="contact">
        <div>
          <p className="eyebrow">Start with {C.name}</p>
          <h2>Not sure which agent you need?</h2>
          <p>Tell {C.name} what you&apos;re trying to fix. He&apos;ll send you to the right specialist — or put together a custom team.</p>
        </div>
        <a className="button button-light" href="/onboarding/start?path=agent">Talk to {C.name}</a>
      </section>

      <footer>
        <div className="brand footer-brand"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></div>
        <p>Making real solutions for modern business objectives using AI tools.</p>
        <span>© {new Date().getFullYear()} AI Real Solutions · <a href="/site-map">Site Map</a></span>
      </footer>
    </main>
  );
}
