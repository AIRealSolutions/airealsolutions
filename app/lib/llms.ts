// /llms.txt and /llms-full.txt: plain-Markdown guides that let AI agents and answer engines
// understand the site without crawling it (format: https://llmstxt.org). Built from the same
// catalogs as the pages, so they stay current with every product and agent added.

import { FACTORY_MANAGER } from "./onboarding/catalog-data";
import { PERSONAL, SPECIALIZED, startPath } from "./onboarding/industries";
import { AGENT_PRODUCTS, SOFTWARE_PRODUCTS, type ProductDef } from "./products/catalog";
import { getVideo } from "./products/videos";
import { abs, SITE } from "./seo";

const usd = (cents: number) => `$${Math.round(cents / 100)}/mo`;
const link = (title: string, path: string, note?: string) => `- [${title}](${abs(path)})${note ? `: ${note}` : ""}`;

const PAGES: [string, string, string][] = [
  ["Home", "/", "Overview of AI Real Solutions, its AI agents and products"],
  ["Services", "/services", "Business automation, app development, civic tech, marketing, PR, procurement and AI consulting"],
  ["Products", "/products", "Every software product and specialty AI agent"],
  ["Product videos", "/videos", "A short overview video of every product and agent, with chapters and text"],
  ["Meet the AI agents", "/start", "Pick a specialist agent and start a free build"],
  ["Industry onboarding", "/onboarding", "How onboarding works: scheduling, CRM, marketing, social, accounting and a customer portal"],
  ["Build your software", "/build", "Turn an idea into a build-ready brief"],
  ["Software Factory", "/factory", "Live portfolio of projects from discovery to production"],
  ["About", "/about", "Who we are"],
  ["Contact", "/contact", "Request a demo or start a project"],
  ["Site map", "/site-map", "Every public page"],
];

function header() {
  return [
    `# ${SITE.name}`,
    "",
    `> ${SITE.description}`,
    "",
    "AI Real Solutions offers two things: (1) specialty AI agents that set up a complete business system (website, scheduling, CRM, marketing, social media, accounting and a customer portal) for one industry, each with a free preview before anything is billed; and (2) focused software products for local government, campaigns, real estate, cemeteries, parades, sign shops, golf groups and more. Custom builds go through the AI Real Solutions Software Factory.",
    "",
    "Key facts for agents:",
    `- Website: ${SITE.url}`,
    `- Contact and demo requests: ${abs("/contact")}`,
    `- Every product page has a free demo request form; every agent start page (${abs("/start")}) is free to start.`,
    `- ${FACTORY_MANAGER.name} is the Factory manager agent who coordinates every build.`,
    "- Based in North Carolina, serving clients across the United States.",
  ];
}

const productLine = (p: ProductDef) => link(p.name, `/${p.slug}`, `${p.category}. ${p.headline}${p.price ? ` ${p.price}.` : ""}`);

const portfolio = () => SITE.related.map((r) => `- [${r.name}](${r.url}): ${r.text}`);

/** The short guide: what the site is and where everything lives. */
export function llmsTxt() {
  return [
    ...header(),
    "",
    "## Main pages",
    "",
    ...PAGES.map(([t, p, n]) => link(t, p, n)),
    "",
    "## Specialty AI agents (for businesses)",
    "",
    ...AGENT_PRODUCTS.map(productLine),
    "",
    "## Personal AI agents",
    "",
    ...PERSONAL.map((d) => link(`${d.agent.name}, ${d.name}`, startPath(d.code), `${d.tagline} From ${usd(d.plan.monthly_price_cents)}.`)),
    "",
    "## Software products",
    "",
    ...SOFTWARE_PRODUCTS.map(productLine),
    "",
    "## Portfolio websites",
    "",
    ...portfolio(),
    "",
    "## Optional",
    "",
    link("Full guide with every feature and price", "/llms-full.txt"),
    link("XML sitemap", "/sitemap.xml"),
    "",
  ].join("\n");
}

function productSection(p: ProductDef) {
  const video = getVideo(p.slug);
  return [
    `### ${p.name}`,
    "",
    `URL: ${abs(`/${p.slug}`)}`,
    `Category: ${p.category}${p.status ? ` (${p.status})` : ""}`,
    ...(p.price ? [`Price: ${p.price}, free preview before billing`] : []),
    ...(p.liveUrl ? [`Get started: ${abs(p.liveUrl)}`] : []),
    ...(video ? [`Video: ${abs(video.path)}`] : []),
    `Built for: ${p.audience.join(", ")}`,
    "",
    p.intro,
    "",
    "Features:",
    ...p.features.map((f) => `- **${f.title}**: ${f.text}`),
    "",
    `${p.agentName ? `${p.agentName}'s skills` : "Demo covers"}: ${p.demo.join("; ")}.`,
    "",
  ];
}

/** The long guide: every product and agent in full, so an agent can answer questions without fetching pages. */
export function llmsFullTxt() {
  return [
    ...header(),
    "",
    "## Main pages",
    "",
    ...PAGES.map(([t, p, n]) => link(t, p, n)),
    "",
    "## Specialty AI agents (for businesses)",
    "",
    ...AGENT_PRODUCTS.flatMap(productSection),
    "## Personal AI agents",
    "",
    ...PERSONAL.flatMap((d) => [
      `### ${d.agent.name}, ${d.name}`,
      "",
      `URL: ${abs(startPath(d.code))}`,
      `Price: from ${usd(d.plan.monthly_price_cents)}, free to start`,
      `For: ${d.who}`,
      "",
      `${d.tagline} ${d.agent.bio}`,
      "",
      `Skills: ${d.agent.skills.join("; ")}.`,
      "",
    ]),
    "## Software products",
    "",
    ...SOFTWARE_PRODUCTS.flatMap(productSection),
    "## Business industries served",
    "",
    ...SPECIALIZED.map((d) => `- ${d.name}: ${d.who}`),
    "",
    "## Portfolio websites",
    "",
    ...portfolio(),
    "",
  ].join("\n");
}

export const textResponse = (body: string) =>
  new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
