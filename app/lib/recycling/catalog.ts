// The vertical's catalog (factory_verticals + factory_vertical_packages + its plan) and the price estimate.
// The catalog lives in the Factory database so prices change without a redeploy.

export type PackageKind = "base" | "agent" | "operations" | "usage";

export type VerticalPackage = {
  code: string;
  kind: PackageKind;
  name: string;
  summary: string;
  details: string[];
  addon_code: string | null;
  agent_codes: string[];
  monthly_price_cents: number;
  setup_credits: number;
  monthly_credits: number;
  needs_approval: boolean;
  sort_order: number;
};

export type Vertical = {
  code: string;
  name: string;
  industry_label: string;
  tagline: string | null;
  plan_code: string | null;
  free_site_spec_runs: number;
  free_synthesis_runs: number;
  usd_per_1000_credits_cents: number;
};

export type Plan = { code: string; name: string; monthly_price_cents: number; included_credits: number };

export type Catalog = { vertical: Vertical; plan: Plan | null; packages: VerticalPackage[] };

export type Estimate = {
  plan_monthly_usd: number;
  upsells_monthly_usd: number;
  usage_monthly_usd: number;
  monthly_usd: number;
  setup_credits: number;
  setup_usd: number;
  monthly_credits_needed: number;
  monthly_credits_included: number;
  monthly_overage_credits: number;
  monthly_overage_usd: number;
  lines: { code: string; name: string; kind: PackageKind; monthly_usd: number; setup_credits: number; monthly_credits: number }[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What the chosen options cost. Base packages are always in. Upsells add a monthly fee and credits.
 * A usage tier adds a monthly fee and included credits. Setup (development) credits are paid by the customer
 * after the free preview, at the vertical's credit rate.
 */
export function estimate(catalog: Catalog, upsells: string[], usageTier: string): Estimate {
  const rate = catalog.vertical.usd_per_1000_credits_cents / 100 / 1000; // USD per credit
  const chosen = catalog.packages
    .filter((p) => p.kind === "base" || (p.kind !== "usage" && upsells.includes(p.code)) || (p.kind === "usage" && p.code === usageTier))
    .sort((a, b) => a.sort_order - b.sort_order);

  const lines = chosen.map((p) => ({
    code: p.code,
    name: p.name,
    kind: p.kind,
    monthly_usd: p.monthly_price_cents / 100,
    setup_credits: p.setup_credits,
    monthly_credits: p.kind === "usage" ? 0 : p.monthly_credits,
  }));

  const plan_monthly_usd = (catalog.plan?.monthly_price_cents ?? 0) / 100;
  const upsells_monthly_usd = lines.filter((l) => l.kind === "agent" || l.kind === "operations").reduce((s, l) => s + l.monthly_usd, 0);
  const usage = chosen.find((p) => p.kind === "usage");
  const usage_monthly_usd = usage ? usage.monthly_price_cents / 100 : 0;
  const setup_credits = lines.reduce((s, l) => s + l.setup_credits, 0);
  const monthly_credits_needed = lines.reduce((s, l) => s + l.monthly_credits, 0);
  const monthly_credits_included = (catalog.plan?.included_credits ?? 0) + (usage?.monthly_credits ?? 0);
  const monthly_overage_credits = Math.max(0, monthly_credits_needed - monthly_credits_included);

  return {
    plan_monthly_usd,
    upsells_monthly_usd: round2(upsells_monthly_usd),
    usage_monthly_usd,
    monthly_usd: round2(plan_monthly_usd + upsells_monthly_usd + usage_monthly_usd),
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
