import "./videos.css";
import VideoCard from "./VideoCard";
import { VIDEOS } from "../lib/products/videos";
import { abs, breadcrumbJsonLd, ldJson, pageMetadata } from "../lib/seo";

export const metadata = pageMetadata({
  title: "Product Videos",
  description: "Short overview videos of every AI Real Solutions product: AI agents for small businesses and software for local government, campaigns, real estate, cemeteries and more.",
  path: "/videos",
});

// A plain list of links: each video's own details live on its watch page.
const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "AI Real Solutions product videos",
    numberOfItems: VIDEOS.length,
    itemListElement: VIDEOS.map((v, i) => ({ "@type": "ListItem", position: i + 1, name: v.title, url: abs(v.path) })),
  },
  breadcrumbJsonLd([["Videos", "/videos"]]),
];

const GROUPS = [
  { title: "Software", items: VIDEOS.filter((v) => v.product.group === "software") },
  { title: "AI agents", items: VIDEOS.filter((v) => v.product.group === "agent") },
];

export default function VideosPage() {
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></a>
        <nav aria-label="Primary navigation">
          <a href="/services">Services</a><a href="/products">Products</a><a href="/about">About</a><a href="/login">Login</a><a className="nav-cta" href="/contact">Request a Demo</a>
        </nav>
      </header>
      <section className="page-hero">
        <p className="eyebrow">Product videos</p>
        <h1>See each product in under a minute.</h1>
        <p>Who it is for, what it does and what a demo covers.</p>
      </section>
      <div className="vid-wrap">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h2>{g.title}</h2>
            <div className="vid-grid">{g.items.map((v) => <VideoCard key={v.path} v={v} />)}</div>
          </section>
        ))}
      </div>
    </main>
  );
}
