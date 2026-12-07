// Lookups over the industry catalog. Browser-safe.

import { INDUSTRIES, type IndustryDef } from "./catalog-data";

export { INDUSTRIES };
export type { IndustryDef };

/** The specialized industries (everything except the general onboarding). */
export const SPECIALIZED = INDUSTRIES.filter((d) => d.code !== "general");

export const INDUSTRY_CODES = INDUSTRIES.map((d) => d.code);

export const isIndustry = (code: unknown): code is string => typeof code === "string" && INDUSTRY_CODES.includes(code);

export function getIndustry(code: string | null | undefined): IndustryDef {
  return INDUSTRIES.find((d) => d.code === code) ?? INDUSTRIES.find((d) => d.code === "general")!;
}

/** How the customer started: a specialized industry, the general onboarding, "build something special", or the agent. */
export type Path = "industry" | "general" | "special" | "agent";
export const PATHS: Path[] = ["industry", "general", "special", "agent"];
