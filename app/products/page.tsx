import { AGENT_PRODUCTS, SOFTWARE_PRODUCTS } from "../lib/products/catalog";

export const metadata = {
  title: "Products",
  description: "Explore AI Real Solutions software products and automation systems for business, government, real estate, production, and community organizations.",
};

const categories = [
  { name: "Automation Systems", text: "Reusable agents, triggers, approvals, notifications, document flows, scheduled work, data synchronization, and human-in-the-loop processes. Automation is a product category of its own and a capability that can be embedded into every other product." },
  { name: "Government & Civic", text: "Workflow, records, public information, policy tracking, digital heritage, and administrative systems designed around accountability and human oversight." },
  { name: "Business Operations", text: "Purpose-built operating systems that connect customers, staff, data, production, communication, and recurring work." },
  { name: "Real Estate Technology", text: "Property discovery, lead generation, buyer and seller workflows, alerts, marketing, transaction support, and specialized housing programs." },
];

export default function ProductsPage() {
  return <main>
    <header className="site-header"><a className="brand" href="/" aria-label="AI Real Solutions home"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></a><nav aria-label="Primary navigation"><a href="/services">Services</a><a href="/products">Products</a><a href="/factory">Factory</a><a href="/about">About</a><a href="/login">Login</a><a className="nav-cta" href="/build">Start a Build</a></nav></header>
    <section className="page-hero"><p className="eyebrow">Product Studio + Automation Factory</p><h1>Software that does the work, not just stores the information.</h1><p>AI Real Solutions builds focused software products and reusable automation systems. A product may stand alone, or the factory can combine software, AI, integrations, triggers, approvals, and scheduled workflows into a customer-specific operating system.</p></section>
    <section className="section product-category-section"><div className="section-heading"><p className="eyebrow">Product scheme</p><h2>Four connected product families.</h2><p>Automation sits beside our vertical products and also runs through them. The goal is to remove repetitive work while keeping people in control of important decisions.</p></div><div className="architecture-grid">{categories.map((c,i)=><div key={c.name}><span>0{i+1}</span><strong>{c.name}</strong><p>{c.text}</p></div>)}</div></section>
    <section className="section"><div className="section-heading"><p className="eyebrow">Current product portfolio</p><h2>Products become building blocks for the factory.</h2></div><div className="detail-grid">{SOFTWARE_PRODUCTS.map((product)=><article className="detail-card" key={product.slug}><span className="product-tag">{product.category}{product.status ? ` · ${product.status}` : ""}</span><h2>{product.name}</h2><p>{product.intro}</p><a className="text-link" href={`/${product.slug}`}>Learn more and request a demo →</a></article>)}</div></section>
    <section className="section" id="agents"><div className="section-heading"><p className="eyebrow">Specialty AI agents</p><h2>An AI agent for your industry.</h2><p>Each specialist knows its industry and sets up your website, scheduling, CRM, marketing, social media, accounting and customer portal, with a free preview before anything is billed.</p></div><div className="detail-grid">{AGENT_PRODUCTS.map((product)=><article className="detail-card" key={product.slug}><span className="product-tag">{product.category} · {product.price}</span><h2>{product.icon} {product.name}</h2><p>{product.headline}</p><a className="text-link" href={`/${product.slug}`}>Meet {product.agentName} and request a demo →</a></article>)}</div></section>
    <section className="cta-section"><div><p className="eyebrow">Build + Automate</p><h2>Start with the work that consumes your time.</h2><p>The discovery process identifies both the software you need and the recurring tasks that should be automated around it.</p></div><a className="button button-light" href="/build">Start Discovery</a></section>
  </main>;
}
