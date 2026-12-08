// Start-page copy (link previews, share box, share image, hero).
// Every page is a call to action to BUILD: an industry product for your business, or a personal product for you,
// with AI agents that specialize in that field. Agents lead the build; they are never presented as professionals in
// the field (e.g. Moneta specializes in advisory practices; she is not an advisor).

import type { IndustryDef } from "./industries";

/** What the customer is building for (business track). */
const BUSINESS_NOUN: Record<string, string> = {
  real_estate: "real estate business",
  financial_advising: "advisory practice",
  health_care: "practice",
  home_repair: "home service business",
  construction: "construction company",
  barbershop: "barbershop",
  car_detailing: "detailing business",
  cleaning_service: "cleaning business",
  debris_removal: "hauling business",
  landscaping: "landscaping business",
  sales_rep: "sales business",
  retail_store: "store",
  pet_sitting: "pet care business",
  consignment: "consignment shop",
  ecommerce: "online store",
  social_builder: "brand",
  general: "business",
};

/** How the field reads in "agents who specialize in …", where the short name doesn't fit. */
const FIELD: Record<string, string> = {
  barbershop: "barbershops", retail_store: "retail stores", consignment: "consignment and resale", sales_rep: "product sales",
};

export type ShareCopy = {
  /** <title> and og:title */
  title: string;
  /** meta description and og:description */
  description: string;
  /** text sent with the link from the share box */
  text: string;
  /** hero heading and the big line on the share image */
  headline: string;
  /** smaller line under the headline */
  sub: string;
  /** who leads the build */
  agentLine: string;
  /** button text */
  cta: string;
};

export function shareCopy(d: IndustryDef): ShareCopy {
  const agent = d.agent.name;
  if (d.track === "personal") {
    const role = `${d.agent.title.toLowerCase().replace(/\s*specialist$/, "")} agent`; // "stock research agent"
    return {
      title: `Build your own AI ${role} | AI Real Solutions`,
      description: `Build your own personal AI ${role} with AI Real Solutions. ${d.tagline} ${agent}, our ${d.agent.title.toLowerCase()}, sets it up around you. Start free and see a preview before you pay.`,
      text: `Build your own personal AI ${role} with AI Real Solutions: ${d.tagline} Start free with ${agent}:`,
      headline: `Build your own AI ${role}`,
      sub: d.tagline,
      agentLine: `Set up with ${agent}, our ${d.agent.title.toLowerCase()}`,
      cta: "Build yours free",
    };
  }
  const noun = BUSINESS_NOUN[d.code] ?? "business";
  const general = d.code === "general";
  const field = general ? "service businesses" : (FIELD[d.code] ?? d.short.toLowerCase());
  return {
    title: `Build your ${noun}'s system with AI agents | AI Real Solutions`,
    description: `Build a custom system for your ${noun} — website, CRM, scheduling, marketing and automation — with AI agents who specialize in ${field}. ${agent} leads your build. ${d.tagline} Start free and see a preview before you pay.`,
    text: `Build your ${noun}'s own system with AI agents who specialize in ${field}: ${d.tagline} Start free with ${agent} at AI Real Solutions:`,
    headline: `Build your ${noun}'s system with AI agents`,
    sub: `Agents who specialize in ${field}. ${d.tagline}`,
    agentLine: `Your build is led by ${agent}, our ${general ? "small business" : d.short.toLowerCase()} specialist`,
    cta: "Start building free",
  };
}

/** Copy for the /start index: one page that introduces Cicero and every specialist. */
export const START_INDEX_SHARE = {
  title: "Build your own AI agent team — start free | AI Real Solutions",
  description:
    "Pick a specialist AI agent for your field — real estate, health care, home services, retail, e-commerce, pet care, consignment, product sales, social media or any small business — or a personal agent for scheduling, family care, email, travel, stocks and more. Cicero, our Factory manager, plans your build. Start free and see a preview before you pay.",
  text: "Meet the AI agents who build custom systems for your business — or for you. Pick a specialist and start free at AI Real Solutions:",
  headline: "Your AI agent team is ready to build.",
  sub: "Pick a specialist for your field — or let Cicero match you. Free to start, preview before you pay.",
  cta: "Start free",
} as const;
