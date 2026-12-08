// Lookups over the industry catalog. Browser-safe.

import { INDUSTRIES, type IndustryDef } from "./catalog-data";

export { INDUSTRIES };
export type { IndustryDef };

/** The specialized business industries (everything except the general onboarding and personal services). */
export const SPECIALIZED = INDUSTRIES.filter((d) => d.track === "business" && d.code !== "general");

/** Personal agentic services. */
export const PERSONAL = INDUSTRIES.filter((d) => d.track === "personal");

// Short, shareable start-page slugs: /start/<slug>.
const SLUGS: Record<string, string> = {
  real_estate: "real-estate", financial_advising: "financial-advising", health_care: "health-care", home_repair: "home-repair",
  construction: "construction", general: "small-business", privacy_tools: "privacy", scheduling_tools: "scheduling",
  elder_care: "family-care", news_tools: "news", email_management: "email",
  travel_agent: "travel", stock_agent: "stocks", shopping_agent: "shopping", legal_agent: "legal",
  security_agent: "security", home_automation: "home-automation", personal_assistant: "personal-assistant", re_investor: "real-estate-investing",
  cleaning_service: "cleaning", sales_rep: "sales-agent", retail_store: "retail", social_builder: "social-media",
};
export const slugOf = (code: string) => SLUGS[code] ?? code.replace(/_/g, "-");
export const bySlug = (slug: string) => INDUSTRIES.find((d) => slugOf(d.code) === slug || d.code.replace(/_/g, "-") === slug);
export const startPath = (code: string) => `/start/${slugOf(code)}`;
/** Where "Start" goes: the registration and onboarding wizard for this specialty. */
export const wizardPath = (code: string) => `/onboarding/start?industry=${code}&path=${code === "general" ? "general" : "industry"}`;

export const INDUSTRY_CODES = INDUSTRIES.map((d) => d.code);

export const isIndustry = (code: unknown): code is string => typeof code === "string" && INDUSTRY_CODES.includes(code);

export function getIndustry(code: string | null | undefined): IndustryDef {
  return INDUSTRIES.find((d) => d.code === code) ?? INDUSTRIES.find((d) => d.code === "general")!;
}

/** How the customer started: a specialized industry, the general onboarding, "build something special", or the agent. */
export type Path = "industry" | "general" | "special" | "agent";
export const PATHS: Path[] = ["industry", "general", "special", "agent"];
