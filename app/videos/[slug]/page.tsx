import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../videos.css";
import VideoCard from "../VideoCard";
import WatchPlayer from "./WatchPlayer";
import { clock, getVideo, VIDEOS, videoJsonLd } from "../../lib/products/videos";
import { abs, breadcrumbJsonLd, ldJson, pageMetadata } from "../../lib/seo";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => VIDEOS.map((v) => ({ slug: v.product.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = getVideo((await params).slug);
  if (!v) return {};
  const base = pageMetadata({ title: v.title, description: v.description, path: v.path, image: v.poster });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "video.other",
      images: [{ url: v.poster, width: 1280, height: 720, alt: v.title }],
      videos: [{ url: abs(v.src), secureUrl: abs(v.src), type: "video/mp4", width: 1280, height: 720 }],
    },
  };
}

export default async function WatchPage({ params }: Props) {
  const v = getVideo((await params).slug);
  if (!v) notFound();
  const p = v.product;
  // The next three videos in the same group, wrapping around at the end.
  const group = VIDEOS.filter((x) => x.product.group === p.group);
  const at = group.findIndex((x) => x.path === v.path);
  const next = [...group.slice(at + 1), ...group.slice(0, at)].slice(0, 3);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([videoJsonLd(v), breadcrumbJsonLd([["Videos", "/videos"], [p.name, v.path]])]) }} />
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home"><span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span><span>Real Solutions</span></a>
        <nav aria-label="Primary navigation">
          <a href="/services">Services</a><a href="/products">Products</a><a href="/videos">Videos</a><a href="/about">About</a><a className="nav-cta" href={`/${p.slug}#demo`}>Request a Demo</a>
        </nav>
      </header>
      <div className="vid-wrap">
        <div className="vid-head"><h1>{v.title}</h1><p>{p.headline}</p></div>
        <WatchPlayer src={v.src} poster={v.poster} title={v.title} chapters={v.chapters.map((c) => ({ label: c.label, text: c.text, start: Math.ceil(c.start), time: clock(Math.ceil(c.start)) }))} />
        <div className="hero-actions">
          <a className="button button-primary" href={`/${p.slug}#demo`}>Request a free demo</a>
          <a className="button button-secondary" href={`/${p.slug}`}>More about {p.agentName ?? p.name} →</a>
        </div>
        <h2>More videos</h2>
        <div className="vid-grid">{next.map((x) => <VideoCard key={x.path} v={x} />)}</div>
      </div>
    </main>
  );
}
