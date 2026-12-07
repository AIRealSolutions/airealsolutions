import type { Catalog } from "./catalog";
import { rest, VERTICAL } from "./factory-client";

/** Public read of the vertical, its packages and its plan (factory_vertical_catalog, callable without signing in). */
export async function loadCatalog(code = VERTICAL): Promise<Catalog> {
  const c = await rest<Catalog | null>("rpc/factory_vertical_catalog", null, { method: "POST", body: JSON.stringify({ p_vertical: code }) });
  if (!c?.vertical) throw new Error("This industry isn't open for onboarding yet.");
  return { vertical: c.vertical, plan: c.plan ?? null, packages: c.packages ?? [] };
}
