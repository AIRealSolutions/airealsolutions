// The overview video for each product. The files (public/videos) and videos.json are written by
// scripts/product-videos.mts; a product without an entry simply shows no video section.

import { abs, ORG_ID, SITE } from "../seo";
import { getProduct, PRODUCTS, type ProductDef } from "./catalog";
import data from "./videos.json";

type Saved = { uploaded: string; seconds: number; chapters: { label: string; start: number; text: string }[] };

export type ProductVideo = Saved & {
  product: ProductDef;
  title: string;
  description: string;
  /** The watch page: the one page per video that search engines should index. */
  path: string;
  src: string;
  poster: string;
};

const SAVED = data as Record<string, Saved>;

export function getVideo(slug: string): ProductVideo | null {
  const saved = SAVED[slug];
  if (!saved) return null;
  const p = getProduct(slug);
  return {
    ...saved,
    product: p,
    title: p.agentName ? `Meet ${p.name}` : `${p.name}: ${p.category} Overview`,
    description: `${p.headline} A short overview of ${p.name} from ${SITE.name}: who it is for, what it does and how to see a demo.`,
    path: `/videos/${slug}`,
    src: `/videos/${slug}.mp4`,
    poster: `/videos/${slug}.jpg`,
  };
}

export const VIDEOS: ProductVideo[] = PRODUCTS.flatMap((p) => getVideo(p.slug) ?? []);

/** 65 → "1:05". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** schema.org VideoObject, with a Clip per chapter so Google can show key moments. */
export function videoJsonLd(v: ProductVideo) {
  const url = abs(v.path);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${url}#video`,
    name: v.title,
    description: v.description,
    url,
    thumbnailUrl: [abs(v.poster)],
    uploadDate: v.uploaded,
    duration: `PT${Math.round(v.seconds)}S`,
    contentUrl: abs(v.src),
    inLanguage: "en-US",
    isFamilyFriendly: true,
    transcript: v.chapters.map((c) => `${c.label}. ${c.text}`).join(" "),
    publisher: { "@id": ORG_ID },
    about: { "@id": `${abs(`/${v.product.slug}`)}#software` },
    hasPart: v.chapters.map((c, i) => ({
      "@type": "Clip",
      name: c.label,
      startOffset: Math.ceil(c.start),
      endOffset: Math.round(v.chapters[i + 1] ? Math.ceil(v.chapters[i + 1].start) : v.seconds),
      url: `${url}?t=${Math.ceil(c.start)}`,
    })),
  };
}
