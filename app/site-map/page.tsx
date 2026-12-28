import { pageMetadata } from "../lib/seo";
import { SOFTWARE_PRODUCTS, AGENT_PRODUCTS } from "../lib/products/catalog";
import { PERSONAL, SPECIALIZED, startPath } from "../lib/onboarding/industries";

export const metadata = pageMetadata({
  title: "Site Map",
  description: "Every public page on AI Real Solutions: services, software products, AI agents, onboarding and tools.",
  path: "/site-map",
});

type Link = { href: string; label: string };
type Group = { title: string; intro: string; links: Link[] };

const GROUPS: Group[] = [
  {
    title: "Company",
    intro: "Who we are and how to reach us.",
    links: [
      { href: "/", label: "Home" },
      { href: "/services", label: "Services" },
      { href: "/products", label: "Products" },
      { href: "/videos", label: "Product Videos" },
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact / Start a Project" },
      { href: "/login", label: "Client Login" },
    ],
  },
  {
    title: "Software products",
    intro: "Purpose-built software, each with a demo request.",
    links: SOFTWARE_PRODUCTS.map((p) => ({ href: `/${p.slug}`, label: p.name })),
  },
  {
    title: "Business AI agents",
    intro: "Specialty AI agents, one per industry.",
    links: AGENT_PRODUCTS.map((p) => ({ href: `/${p.slug}`, label: p.name })),
  },
  {
    title: "Start with an agent",
    intro: "Meet an agent and start onboarding for your business.",
    links: [{ href: "/start", label: "All agents" }, ...SPECIALIZED.map((d) => ({ href: startPath(d.code), label: `${d.agent.name}, ${d.name}` }))],
  },
  {
    title: "Personal agents",
    intro: "AI helpers for you and your family.",
    links: PERSONAL.map((d) => ({ href: startPath(d.code), label: `${d.agent.name}, ${d.name}` })),
  },
  {
    title: "Build and onboard",
    intro: "Tell us what you need and we build it.",
    links: [
      { href: "/build", label: "Build a Solution" },
      { href: "/onboarding", label: "Onboarding" },
      { href: "/factory", label: "Software Factory" },
      { href: "/recycling", label: "Recycling" },
    ],
  },
  {
    title: "Golf Buddy",
    intro: "Wolf scorecards and leaderboards for your group.",
    links: [
      { href: "/golf", label: "Golf Buddy" },
      { href: "/golf/leaderboard", label: "Leaderboard" },
      { href: "/golf/players", label: "Players" },
      { href: "/golf/stats", label: "Stats" },
    ],
  },
];

export default function SiteMapPage() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></a>
        <nav aria-label="Primary navigation">
          <a href="/services">Services</a><a href="/products">Products</a><a href="/about">About</a><a href="/login">Login</a><a className="nav-cta" href="/contact">Start a Project</a>
        </nav>
      </header>

      <section className="page-hero">
        <p className="eyebrow">Site Map</p>
        <h1>Everything on the site, in one place.</h1>
        <p>Find any service, product, AI agent or tool from AI Real Solutions.</p>
      </section>

      <section className="section" style={{ paddingTop: 24 }}>
        <div className="detail-grid">
          {GROUPS.map((g) => (
            <article className="detail-card" key={g.title}>
              <h2>{g.title}</h2>
              <p>{g.intro}</p>
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}><a className="text-link" style={{ marginTop: 0 }} href={l.href}>{l.label}</a></li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <footer>
        <div className="brand footer-brand"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></div>
        <p>Making real solutions for modern business objectives using AI tools.</p>
        <span>© {new Date().getFullYear()} AI Real Solutions</span>
      </footer>
    </main>
  );
}
