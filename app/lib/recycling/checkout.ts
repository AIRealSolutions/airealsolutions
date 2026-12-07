// What a yard pays at launch: one-time development (the build credits for what it chose) plus the first month of the
// plan, add-ons and AI usage tier. Priced only from the catalog in the database, never from the browser.

import { estimate, type Catalog } from "./catalog";

export type CheckoutLine = { description: string; unit_price_cents: number };
export type CheckoutQuote = { lines: CheckoutLine[]; total_cents: number; setup_credits: number; monthly_cents: number };

/** `packages` is the project's saved list (base + upsells + at most one usage tier). */
export function checkoutQuote(catalog: Catalog, packages: string[], projectName: string): CheckoutQuote {
  const upsells = catalog.packages.filter((p) => (p.kind === "agent" || p.kind === "operations") && packages.includes(p.code)).map((p) => p.code);
  const tier = catalog.packages.find((p) => p.kind === "usage" && packages.includes(p.code))?.code ?? "";
  const est = estimate(catalog, upsells, tier);
  const cents = (usd: number) => Math.round(usd * 100);

  const lines: CheckoutLine[] = [];
  if (est.setup_credits > 0) {
    lines.push({
      description: `${projectName}: development of your approved preview into the live system (${est.setup_credits.toLocaleString("en-US")} build credits)`,
      unit_price_cents: cents(est.setup_usd),
    });
  }
  if (est.plan_monthly_usd > 0) {
    lines.push({ description: `${catalog.plan?.name ?? "Base plan"}: first month (includes ${(catalog.plan?.included_credits ?? 0).toLocaleString("en-US")} AI credits)`, unit_price_cents: cents(est.plan_monthly_usd) });
  }
  for (const l of est.lines.filter((x) => (x.kind === "agent" || x.kind === "operations" || x.kind === "usage") && x.monthly_usd > 0)) {
    lines.push({ description: `${l.name}: first month`, unit_price_cents: cents(l.monthly_usd) });
  }
  return {
    lines: lines.filter((l) => l.unit_price_cents > 0),
    total_cents: lines.reduce((s, l) => s + l.unit_price_cents, 0),
    setup_credits: est.setup_credits,
    monthly_cents: cents(est.monthly_usd),
  };
}
