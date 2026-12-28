import type { MetadataRoute } from "next";
import { PRODUCTS } from "./lib/products/catalog";
import { INDUSTRIES, startPath } from "./lib/onboarding/industries";
import { VIDEOS } from "./lib/products/videos";
import { abs } from "./lib/seo";

/** Next writes video fields into the XML as they are, so "&" has to be escaped here. */
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Entry = [path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly"];

export default function sitemap(): MetadataRoute.Sitemap {
  // Generated at build time, so this is the date of the last deploy.
  const lastModified = new Date();
  const entries: Entry[] = [
    ["/", 1, "weekly"],
    ["/products", 0.9, "weekly"],
    ["/videos", 0.8, "weekly"],
    ["/services", 0.9, "monthly"],
    ["/start", 0.9, "weekly"],
    ...PRODUCTS.map((p): Entry => [`/${p.slug}`, 0.85, "monthly"]),
    ...INDUSTRIES.map((d): Entry => [startPath(d.code), 0.8, "monthly"]),
    ["/build", 0.8, "monthly"],
    ["/onboarding", 0.7, "monthly"],
    ["/recycling", 0.7, "monthly"],
    ["/factory", 0.6, "daily"],
    ["/about", 0.6, "monthly"],
    ["/contact", 0.7, "monthly"],
    ["/site-map", 0.4, "monthly"],
    ["/golf", 0.7, "monthly"],
    ["/golf/new", 0.6, "monthly"],
    ["/golf/matches", 0.3, "daily"],
  ];
  return [
    ...entries.map(([path, priority, changeFrequency]) => ({ url: abs(path), lastModified, changeFrequency, priority })),
    // Video sitemap entries: one watch page per product video.
    ...VIDEOS.map((v) => ({
      url: abs(v.path),
      lastModified: v.uploaded,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      videos: [{
        title: xml(v.title),
        description: xml(v.description),
        thumbnail_loc: abs(v.poster),
        content_loc: abs(v.src),
        duration: Math.round(v.seconds),
        publication_date: v.uploaded,
      }],
    })),
  ];
}
