// An industry's catalog (plan + packages) and the price estimate. Prices come from the Factory database
// (factory_vertical_catalog) so they can change without a redeploy; the built-in catalog in catalog-data.ts is the
// fallback when the database can't be reached, and is what the database was seeded from.

import {
  FREE_SITE_SPEC_RUNS, FREE_SYNTHESIS_RUNS, USD_PER_1000_CREDITS_CENTS, industryPackages, type PackageDef, type PackageKind,
} from "./catalog-data";
import { getIndustry } from "./industries";
import { rest } from "../recycling/factory-client";

export type CatalogPackage = Omit<PackageDef, "kind"> & { kind: PackageKind | "agent" | "operations" };

export type Catalog = {
  vertical: { code: string; name: string; industry_label: string; tagline: string | null; plan_code: string | null; free_site_spec_runs: number; free_synthesis_runs: number; usd_per_1000_credits_cents: number };
  plan: { code: string; name: string; monthly_price_cents: number; included_credits: number } | null;
  packages: CatalogPackage[];
  source: "database" | "built-in";
};

export function localCatalog(code: string): Catalog {
  const d = getIndustry(code);
  return {
    vertical: {
      code: d.code, name: d.name, industry_label: d.industry_label, tagline: d.tagline, plan_code: d.plan.code,
      free_site_spec_runs: FREE_SITE_SPEC_RUNS, free_synthesis_runs: FREE_SYNTHESIS_RUNS, usd_per_1000_credits_cents: USD_PER_1000_CREDITS_CENTS,
    },
    plan: { ...d.plan },
    packages: industryPackages(d),
    source: "built-in",
  };
}

/** Public catalog read (no sign-in). Falls back to the built-in catalog if the database is unreachable. */
export async function loadCatalog(code: string): Promise<Catalog> {
  try {
    const c = await rest<Omit<Catalog, "source"> | null>("rpc/factory_vertical_catalog", null, { method: "POST", body: JSON.stringify({ p_vertical: code }) });
    if (c?.vertical && Array.isArray(c.packages) && c.packages.length) return { vertical: c.vertical, plan: c.plan ?? null, packages: c.packages, source: "database" };
  } catch {
    /* fall through */
  }
  return localCatalog(code);
}

export const isUpsell = (p: { kind: string }) => p.kind === "addon" || p.kind === "industry" || p.kind === "agent" || p.kind === "operations";

export type EstimateLine = { code: string; name: string; kind: string; monthly_usd: number; setup_credits: number; monthly_credits: number };
export type Estimate = {
  plan_monthly_usd: number;
  addons_monthly_usd: number;
  usage_monthly_usd: number;
  monthly_usd: number;
  setup_credits: number;
  setup_usd: number;
  monthly_credits_needed: number;
  monthly_credits_included: number;
  monthly_overage_credits: number;
  monthly_overage_usd: number;
  lines: EstimateLine[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Base packages are always in; add-ons add a monthly fee and credits; a usage tier adds included credits. */
export function estimate(catalog: Catalog, addons: string[], usageTier: string): Estimate {
  const rate = catalog.vertical.usd_per_1000_credits_cents / 100 / 1000;
  const chosen = catalog.packages
    .filter((p) => p.kind === "base" || (isUpsell(p) && addons.includes(p.code)) || (p.kind === "usage" && p.code === usageTier))
    .sort((a, b) => a.sort_order - b.sort_order);
  const lines: EstimateLine[] = chosen.map((p) => ({
    code: p.code, name: p.name, kind: p.kind, monthly_usd: p.monthly_price_cents / 100, setup_credits: p.setup_credits, monthly_credits: p.kind === "usage" ? 0 : p.monthly_credits,
  }));
  const plan_monthly_usd = (catalog.plan?.monthly_price_cents ?? 0) / 100;
  const addons_monthly_usd = lines.filter(isUpsell).reduce((s, l) => s + l.monthly_usd, 0);
  const usage = chosen.find((p) => p.kind === "usage");
  const usage_monthly_usd = usage ? usage.monthly_price_cents / 100 : 0;
  const setup_credits = lines.reduce((s, l) => s + l.setup_credits, 0);
  const monthly_credits_needed = lines.reduce((s, l) => s + l.monthly_credits, 0);
  const monthly_credits_included = (catalog.plan?.included_credits ?? 0) + (usage?.monthly_credits ?? 0);
  const monthly_overage_credits = Math.max(0, monthly_credits_needed - monthly_credits_included);
  return {
    plan_monthly_usd,
    addons_monthly_usd: round2(addons_monthly_usd),
    usage_monthly_usd,
    monthly_usd: round2(plan_monthly_usd + addons_monthly_usd + usage_monthly_usd),
    setup_credits,
    setup_usd: round2(setup_credits * rate),
    monthly_credits_needed,
    monthly_credits_included,
    monthly_overage_credits,
    monthly_overage_usd: round2(monthly_overage_credits * rate),
    lines,
  };
}

export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0 });
export const credits = (n: number) => `${n.toLocaleString("en-US")} credits`;
