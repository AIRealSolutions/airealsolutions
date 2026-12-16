// Site-wide SEO and AI-discovery facts: one source for metadata, JSON-LD, robots and llms.txt.

import type { Metadata } from "next";

export const SITE = {
  name: "AI Real Solutions",
  url: "https://airealsolutions.com",
  logo: "https://airealsolutions.com/brand/lightbulb-ai.svg",
  tagline: "Practical AI for Business & Government",
  description:
    "AI Real Solutions builds practical AI agents, software, automations and websites for small businesses, real estate, local governments, campaigns and community organizations. Based in North Carolina, serving clients nationwide.",
  areaServed: ["United States", "North Carolina"],
  /** Live sites in the AI Real Solutions product portfolio. */
  related: [
    { name: "USA HUD Homes", url: "https://usahudhomes.com", text: "A buyer-focused platform for HUD-owned homes: listings, education, alerts and lead generation." },
    { name: "NCIssues.com", url: "https://ncissues.com", text: "A voter watchdog that tracks bills moving through the North Carolina General Assembly." },
  ],
} as const;

/** Plain-text guides for AI agents and LLM crawlers (llmstxt.org), linked from every page with pageMetadata. */
export const LLM_LINKS = { "text/plain": [{ url: "/llms.txt", title: "LLM guide" }, { url: "/llms-full.txt", title: "LLM guide (full)" }] };

/** Link-preview image for pages without their own (rendered by app/opengraph-image.tsx). */
export const DEFAULT_IMAGE = "/opengraph-image";

/** Title, description, canonical, Open Graph and Twitter for one public page. */
export function pageMetadata(o: { title: string; description: string; path: string; absoluteTitle?: boolean; image?: string; keywords?: string[] }): Metadata {
  const fullTitle = o.absoluteTitle ? o.title : `${o.title} | ${SITE.name}`;
  // A page's openGraph replaces the parent's entirely, so name the shared default image (app/opengraph-image.tsx).
  const image = o.image ?? DEFAULT_IMAGE;
  const ogImage = { images: [{ url: image, ...(o.image ? {} : { width: 1200, height: 630, alt: SITE.name }) }] };
  const twImage = { images: [image] };
  return {
    title: o.absoluteTitle ? { absolute: o.title } : o.title,
    description: o.description,
    ...(o.keywords ? { keywords: o.keywords } : {}),
    alternates: { canonical: o.path, types: LLM_LINKS },
    openGraph: { title: fullTitle, description: o.description, url: o.path, siteName: SITE.name, locale: "en_US", type: "website", ...ogImage },
    twitter: { card: "summary_large_image", title: fullTitle, description: o.description, ...twImage },
  };
}

export const abs = (path: string) => (path.startsWith("http") ? path : `${SITE.url}${path.startsWith("/") ? "" : "/"}${path}`);

export const ORG_ID = `${SITE.url}/#organization`;
export const WEBSITE_ID = `${SITE.url}/#website`;

/** Organization + WebSite graph, rendered once in the root layout. */
export function siteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "ProfessionalService"],
        "@id": ORG_ID,
        name: SITE.name,
        url: SITE.url,
        logo: { "@type": "ImageObject", url: SITE.logo },
        image: SITE.logo,
        description: SITE.description,
        slogan: SITE.tagline,
        areaServed: SITE.areaServed.map((name) => ({ "@type": "Place", name })),
        address: { "@type": "PostalAddress", addressRegion: "NC", addressCountry: "US" },
        knowsAbout: [
          "AI agents", "Business automation", "Custom software development", "Real estate technology",
          "HUD homes", "Local government software", "Civic technology", "Campaign technology",
          "Cemetery mapping software", "Digital marketing", "Workflow automation",
        ],
        contactPoint: { "@type": "ContactPoint", contactType: "sales", url: `${SITE.url}/contact`, availableLanguage: "English" },
        owns: SITE.related.map((r) => ({ "@type": "WebSite", name: r.name, url: r.url, description: r.text })),
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE.url,
        name: SITE.name,
        description: SITE.description,
        inLanguage: "en-US",
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

/** BreadcrumbList for a page: pass [label, path] pairs after Home. */
export function breadcrumbJsonLd(trail: [string, string][]) {
  const items: [string, string][] = [["Home", "/"], ...trail];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })),
  };
}

/** Safe JSON for a <script type="application/ld+json"> body. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

/** Paths crawlers should not visit: signed-in apps, APIs, payments and private previews. */
export const PRIVATE_PATHS = [
  "/api/", "/office", "/login", "/pay/", "/preview/",
  "/factory/dashboard", "/factory/projects/", "/factory/connections",
  "/onboarding/start/status", "/recycling/start/status",
  "/golf/admin", "/golf/me", "/golf/unlock",
];
