// Prospect Scout: which products fit this prospect. POST { prospect, knowledge? }
// Loads the prospect's industry catalog (live Factory prices, built-in fallback) and asks the Opportunity Planner to
// pick from it. Returns the picks with names and prices so the owner can tick what goes on the deal.
import { officeAiConfigured, runOpportunityPlanner } from "../../../../lib/agents/office-agents";
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";
import { logged } from "../../../../lib/office/agent-log";
import { loadCatalog } from "../../../../lib/onboarding/catalog";
import { INDUSTRY_CODES } from "../../../../lib/onboarding/industries";
import type { KnowledgeBase } from "../../../../lib/onboarding/knowledge";

export const maxDuration = 90;

const clip = (v: unknown, n = 400) => (typeof v === "string" ? v.slice(0, n) : "");
const list = (v: unknown, n = 12, m = 200) => (Array.isArray(v) ? v.map((x) => clip(x, m)).filter(Boolean).slice(0, n) : []);

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const { prospect, knowledge } = await readJson<{ prospect?: Record<string, unknown>; knowledge?: KnowledgeBase | null }>(request);
    if (!prospect || typeof prospect !== "object") throw new HttpError(400, "Send the prospect form.");
    if (!officeAiConfigured()) throw new HttpError(503, "AI is not set up on the server (ANTHROPIC_API_KEY); pick products by hand.");

    const industry = INDUSTRY_CODES.includes(String(prospect.industry)) ? String(prospect.industry) : "general";
    const catalog = await loadCatalog(industry);
    const items = [
      ...(catalog.plan ? [{ code: catalog.plan.code, name: `${catalog.plan.name} plan`, kind: "plan", summary: catalog.vertical.tagline || "Base plan: website, portal and core systems.", monthly_usd: catalog.plan.monthly_price_cents / 100 }] : []),
      ...catalog.packages.filter((p) => p.kind !== "usage").map((p) => ({ code: p.code, name: p.name, kind: p.kind, summary: p.summary, monthly_usd: p.monthly_price_cents / 100 })),
    ];

    const k = knowledge && typeof knowledge === "object" ? knowledge : null;
    const material = {
      form: {
        business_name: clip(prospect.business_name, 160), contact: clip(prospect.contact_name, 120), title: clip(prospect.contact_title, 80),
        website: clip(prospect.website, 200), city: clip(prospect.city, 80), state: clip(prospect.state, 20), industry,
        services: list(prospect.services), notes: clip(prospect.notes, 1500),
      },
      photo: { kind: clip(prospect.photo_kind, 40), summary: clip(prospect.photo_summary, 600), observations: list(prospect.observations, 8) },
      website_scan: k ? {
        about: clip(k.about, 900), services: list(k.services), tools_already_used: list(k.tools_detected), social: (k.social ?? []).map((s) => s.network).slice(0, 10),
        gaps: list(k.issues, 10, 300), has_faqs: (k.faqs ?? []).length > 0, testimonials_shown: (k.testimonials ?? []).length, hours: clip(k.business?.hours, 200),
        pages: (k.pages ?? []).slice(0, 8).map((p) => p.title), brand_voice: clip(k.brand_voice, 120),
      } : "No website scanned.",
    };

    const rest = asUser(user);
    const { data } = await logged(rest, "opportunity-planner", () => runOpportunityPlanner(material, items), { subject: material.form.business_name || null });
    const byCode = new Map(items.map((i) => [i.code, i]));
    const picks = data.picks
      .filter((p, i, all) => byCode.has(p.code) && all.findIndex((x) => x.code === p.code) === i)
      .map((p) => ({ ...p, name: byCode.get(p.code)!.name, kind: byCode.get(p.code)!.kind, monthly_usd: byCode.get(p.code)!.monthly_usd }));
    return Response.json({
      industry,
      industry_name: catalog.vertical.name,
      catalog_source: catalog.source,
      plan: { ...data, picks, custom: data.custom.slice(0, 3).map((c) => ({ ...c, est_monthly_usd: Math.max(0, Math.round(c.est_monthly_usd)) })) },
      catalog: items,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
