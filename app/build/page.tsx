import { pageMetadata } from "../lib/seo";
import ProjectBuilder from "./ProjectBuilder";

export const metadata = pageMetadata({
  title: "Build Your Software",
  description: "Turn a business problem or software idea into a structured, build-ready brief with AI Real Solutions, then watch the Factory build it.",
  path: "/build",
});

export default function BuildPage() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home">
          <span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span>
          <span>Real Solutions</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="/services">Services</a>
          <a href="/products">Products</a>
          <a href="/about">About</a>
          <a href="/login">Login</a>
          <a className="nav-cta" href="/build">Build Something</a>
        </nav>
      </header>

      <section className="page-hero factory-hero">
        <p className="eyebrow">AI Real Solutions Software Factory</p>
        <h1>Describe the problem. <span>We structure the build.</span></h1>
        <p className="hero-text">
          Great software starts with better questions. This guided intake converts what you know about your business into the requirements a development team needs to design the right system.
        </p>
      </section>

      <section className="section" aria-label="Industry onboarding">
        <a
          href="/onboarding"
          style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", padding: "1.1rem 1.3rem", borderRadius: 14, background: "#142033", color: "#fff", textDecoration: "none", marginBottom: "0.8rem" }}
        >
          <span>
            <span className="product-tag" style={{ background: "#5eead4", color: "#142033" }}>New · Custom onboarding</span>
            <strong style={{ display: "block", fontSize: "1.2rem", marginTop: "0.4rem" }}>Real estate, home services, retail, e-commerce, pet care, social media or another field?</strong>
            <span style={{ opacity: 0.9 }}>Our AI agents read your website and accounts, then design your scheduling, CRM, marketing, social, accounting and customer portal.</span>
          </span>
          <span style={{ fontWeight: 800, color: "#5eead4" }}>Start onboarding →</span>
        </a>
        <a
          href="/recycling"
          style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", padding: "1.1rem 1.3rem", borderRadius: 14, background: "#14382a", color: "#fff", textDecoration: "none" }}
        >
          <span>
            <span className="product-tag" style={{ background: "#f2a900", color: "#14382a" }}>New · Industry onboarding</span>
            <strong style={{ display: "block", fontSize: "1.2rem", marginTop: "0.4rem" }}>Run a recycling center or scrap yard?</strong>
            <span style={{ opacity: 0.9 }}>YardBoost reads your current website, designs your system and builds a free preview.</span>
          </span>
          <span style={{ fontWeight: 800, color: "#f2a900" }}>Start YardBoost →</span>
        </a>
      </section>

      <section className="section builder-section">
        <ProjectBuilder />
      </section>

      <section className="cta-section">
        <div>
          <p className="eyebrow">From prompt to product</p>
          <h2>The goal is not just to generate code. It is to manufacture useful software repeatedly.</h2>
          <p>AI Real Solutions is building a reusable process for discovery, prototyping, data architecture, deployment, testing, and ongoing improvement.</p>
        </div>
        <a className="button button-light" href="/contact">Talk With Us</a>
      </section>
    </main>
  );
}
