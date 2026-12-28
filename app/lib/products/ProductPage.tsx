import type { Metadata } from "next";
import "./product-page.css";
import DemoForm from "./DemoForm";
import { AGENT_PRODUCTS, getProduct, SOFTWARE_PRODUCTS, type ProductDef } from "./catalog";
import { getVideo } from "./videos";
import { abs, breadcrumbJsonLd, ldJson, LLM_LINKS, ORG_ID, SITE } from "../seo";

export function productMetadata(slug: string): Metadata {
  const p = getProduct(slug);
  const title = p.agentName ? p.name : `${p.name} | ${p.category}`;
  const description = `${p.name} by ${SITE.name}. ${p.headline} Built for ${p.audience.slice(0, 3).join(", ").toLowerCase()}. Request a free demo.`;
  const images = [{ url: p.image, width: 1200, height: 900, alt: p.name }];
  return {
    title,
    description,
    keywords: [p.name, p.category, ...p.audience, ...p.features.map((f) => f.title)],
    alternates: { canonical: `/${p.slug}`, types: LLM_LINKS },
    openGraph: { title: `${title} | ${SITE.name}`, description, url: `/${p.slug}`, siteName: SITE.name, locale: "en_US", type: "website", images },
    twitter: { card: "summary_large_image", title: `${title} | ${SITE.name}`, description, images: [p.image] },
  };
}

/** "$149/mo" style price, as a number for schema.org offers. */
const priceNumber = (price?: string) => {
  const m = price?.replace(/,/g, "").match(/\d+(\.\d+)?/);
  return m ? m[0] : undefined;
};

function jsonLd(p: ProductDef) {
  const price = priceNumber(p.price);
  const video = getVideo(p.slug);
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": `${abs(`/${p.slug}`)}#software`,
      name: p.name,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: p.category,
      operatingSystem: "Web",
      description: p.intro,
      url: abs(`/${p.slug}`),
      image: abs(p.image),
      featureList: p.features.map((f) => `${f.title}: ${f.text}`),
      provider: { "@id": ORG_ID },
      publisher: { "@id": ORG_ID },
      audience: p.audience.map((a) => ({ "@type": "BusinessAudience", audienceType: a })),
      ...(p.liveUrl?.startsWith("http") ? { sameAs: p.liveUrl } : {}),
      ...(video ? { subjectOf: { "@id": `${abs(video.path)}#video` } } : {}),
      ...(price
        ? { offers: { "@type": "AggregateOffer", lowPrice: price, priceCurrency: "USD", description: `${p.price}, billed monthly`, url: abs(p.liveUrl ?? `/${p.slug}`), availability: "https://schema.org/InStock" } }
        : {}),
    },
    breadcrumbJsonLd([["Products", "/products"], [p.name, `/${p.slug}`]]),
  ];
}

export default function ProductPage({ slug }: { slug: string }) {
  const p = getProduct(slug);
  const video = getVideo(slug);
  const external = p.liveUrl?.startsWith("http");
  const groups = [
    { title: "AI agents", items: AGENT_PRODUCTS.filter((x) => x.slug !== p.slug) },
    { title: "Software", items: SOFTWARE_PRODUCTS.filter((x) => x.slug !== p.slug) },
  ];
  if (p.group === "software") groups.reverse();

  return (
    <main className="pp" style={{ "--pc": p.color } as React.CSSProperties}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd(p)) }} />
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></a>
        <nav aria-label="Primary navigation">
          <a href="/services">Services</a><a href="/products">Products</a><a href="/about">About</a><a href="/login">Login</a><a className="nav-cta" href="#demo">Request a Demo</a>
        </nav>
      </header>

      <section className="pp-hero">
        <div>
          <p className="eyebrow">{p.category}{p.status && <span className="pp-badge">{p.status}</span>}</p>
          <h1><span>{p.agentName ?? p.name}</span> {p.headline}</h1>
          <p className="pp-intro">{p.intro}</p>
          <div className="hero-actions">
            <a className="button button-primary pp-primary" href="#demo">Request a free demo</a>
            {p.liveUrl && <a className="button button-secondary" href={p.liveUrl} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>{p.liveLabel} →</a>}
          </div>
        </div>
        <aside className="pp-for" aria-label="Who it is for">
          {p.agentName && (
            <div className="pp-agent">
              <span className="pp-face" aria-hidden>{p.portrait ? <img src={p.portrait} alt="" width={96} height={96} /> : p.icon}</span>
              <div><strong>{p.agentName}</strong><small>{p.category}</small>{p.price && <em>{p.price}</em>}</div>
            </div>
          )}
          <p className="panel-kicker">Built for</p>
          <ul>{p.audience.map((a) => <li key={a}>{a}</li>)}</ul>
          <a className="button button-light" href="#demo">Book a demo</a>
        </aside>
      </section>

      {video && (
        <section className="section pp-section" id="video">
          <div className="section-heading">
            <p className="eyebrow">Watch the video</p>
            <h2>{p.agentName ?? p.name} in under a minute.</h2>
          </div>
          <video className="pp-video" src={video.src} poster={video.poster} width={1280} height={720} controls playsInline preload="none" aria-label={video.title} />
          <a className="text-link" href={video.path}>Watch with chapters →</a>
        </section>
      )}

      <section className="section pp-section">
        <div className="section-heading">
          <p className="eyebrow">{p.agentName ? `What ${p.agentName} sets up for you` : `What ${p.name} does`}</p>
          <h2>{p.agentName ? "Your whole business, one system." : "Everything in one place."}</h2>
        </div>
        <div className="pp-features">
          {p.features.map((f) => <article key={f.title}><h3>{f.title}</h3><p>{f.text}</p></article>)}
        </div>
      </section>

      <section className="section pp-section">
        <div className="section-heading">
          <p className="eyebrow">How a demo works</p>
          <h2>See it working in 30 minutes.</h2>
        </div>
        <div className="pp-steps">
          <div><span>1</span><strong>Request a demo</strong><p>Fill in the short form below. It takes a minute.</p></div>
          <div><span>2</span><strong>Pick a time</strong><p>We reach out within one business day to schedule a video call.</p></div>
          <div><span>3</span><strong>See it live</strong><p>We walk through {p.agentName ?? p.name} using examples from your {p.agentName ? "business" : "organization"}.</p></div>
        </div>
      </section>

      <section className="section contact-grid pp-demo" id="demo">
        <article className="contact-card">
          <p className="eyebrow">Your demo covers</p>
          <h2>What you will see</h2>
          {p.agentName && <p>{p.agentName} shows you how the agent handles:</p>}
          <ul>{p.demo.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="pp-note">{p.agentName ? `${p.agentName} also builds you a free preview of your site and portal before anything is billed. ` : ""}Free, no obligation. Questions about pricing, setup and moving your existing records are welcome.</p>
        </article>
        <article className="contact-card contact-action-card">
          <p className="eyebrow">Request a demo</p>
          <h2>See {p.name} in action.</h2>
          <DemoForm product={p.name} slug={p.slug} />
        </article>
      </section>

      <section className="section pp-section">
        <div className="section-heading"><p className="eyebrow">More from AI Real Solutions</p><h2>Other products</h2></div>
        {groups.map((g) => (
          <div key={g.title} className="pp-group">
            <h3>{g.title}</h3>
            <div className="pp-others">
              {g.items.map((o) => <a key={o.slug} href={`/${o.slug}`} style={{ "--pc": o.color } as React.CSSProperties}><strong>{o.name}</strong><small>{o.category}</small></a>)}
            </div>
          </div>
        ))}
      </section>

      <section className="cta-section">
        <div><p className="eyebrow">{p.name}</p><h2>Ready to see it?</h2><p>Book a free demo and we will show you how {p.name} fits your organization.</p></div>
        <a className="button button-light" href="#demo">Request a demo</a>
      </section>
    </main>
  );
}
