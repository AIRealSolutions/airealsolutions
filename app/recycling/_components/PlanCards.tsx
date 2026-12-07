"use client";

import { useEffect, useState } from "react";
import { credits, estimate, usd, type Catalog } from "../../lib/recycling/catalog";
import { loadCatalog } from "../../lib/recycling/load-catalog";

/** Live plan and upsell prices from the Factory catalog, so the landing page never disagrees with the wizard. */
export default function PlanCards({ kinds }: { kinds: ("base" | "agent" | "operations" | "usage")[] }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadCatalog().then(setCatalog).catch(() => setError("Prices are loading slowly — start the wizard to see them."));
  }, []);

  if (error) return <p className="note">{error}</p>;
  if (!catalog) return <p className="note">Loading prices…</p>;

  const base = estimate(catalog, [], "");
  const showBase = kinds.includes("base");
  const pkgs = catalog.packages.filter((p) => kinds.includes(p.kind) && p.kind !== "base");

  return (
    <>
      {showBase && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          <span className="yb-eyebrow" style={{ color: "var(--green)" }}>{catalog.plan?.name ?? "Base plan"}</span>
          <div className="big-price">
            {usd(base.plan_monthly_usd)}
            <span style={{ fontSize: "1rem", fontWeight: 600, color: "var(--muted)" }}>/month</span>
          </div>
          <p>
            Includes {credits(catalog.plan?.included_credits ?? 0)} of AI work every month. One-time setup about{" "}
            {usd(base.setup_usd)} in build credits — charged only after your free preview, and only if you go ahead.
          </p>
          <div className="grid" style={{ marginTop: "1rem" }}>
            {catalog.packages.filter((p) => p.kind === "base").map((p) => (
              <div key={p.code}>
                <h3>✓ {p.name}</h3>
                <p>{p.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {pkgs.length > 0 && (
        <div className="grid">
          {pkgs.map((p) => (
            <div className="card" key={p.code}>
              <h3>
                {p.name}
                {p.needs_approval && <span className="tag">You approve</span>}
              </h3>
              <p>{p.summary}</p>
              {p.details.length > 0 && (
                <ul>
                  {p.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
              <span className="price-tag">
                +{usd(p.monthly_price_cents / 100)}/mo
                {p.kind !== "usage" && p.monthly_credits > 0 && <> · ~{p.monthly_credits.toLocaleString()} credits/mo</>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
