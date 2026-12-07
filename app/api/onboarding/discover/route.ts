// POST /api/onboarding/discover { website?, links?: string[], pasted? } → { knowledge }
// Registered builds only: Authorization: Bearer <customer token> and x-onboarding-build: <build id>.
// The Discovery agent: reads the business's website, social and other public accounts, and pasted text.
// Free during onboarding, so it is rate-limited per visitor and cached per set of sources.

import { discover } from "../../../lib/onboarding/server/discover";
import { rateLimiter } from "../../../lib/onboarding/server/ai";
import { notRegistered, verifyBuild } from "../../../lib/onboarding/server/registration";
import type { KnowledgeBase } from "../../../lib/onboarding/knowledge";

export const runtime = "nodejs";
export const maxDuration = 120;

const allow = rateLimiter(8);
const cache = new Map<string, { at: number; knowledge: KnowledgeBase }>();
const HOUR = 3600_000;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { website?: unknown; links?: unknown; pasted?: unknown };
  const website = typeof body.website === "string" ? body.website.trim().slice(0, 300) : "";
  const links = (Array.isArray(body.links) ? body.links : typeof body.links === "string" ? body.links.split(/\s+/) : [])
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, 400))
    .filter((x) => x.length > 3)
    .slice(0, 10);
  const pasted = typeof body.pasted === "string" ? body.pasted.slice(0, 12000) : "";
  if (!website && !links.length && pasted.trim().length < 20) {
    return Response.json({ error: "Add a website, a social or other account link, or paste some text about your business." }, { status: 400 });
  }

  if (!(await verifyBuild(req, "discovery", { website: website.slice(0, 200), links: links.length, pasted: pasted.length }))) return notRegistered();

  const key = JSON.stringify([website.toLowerCase(), [...links].sort(), pasted.trim()]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * HOUR) return Response.json({ knowledge: hit.knowledge, cached: true });
  if (!allow(req)) return Response.json({ error: "Too many reviews from here. Try again in an hour, or fill in the details yourself." }, { status: 429 });

  try {
    const knowledge = await discover({ website, links, pasted });
    cache.set(key, { at: Date.now(), knowledge });
    if (cache.size > 300) cache.delete(cache.keys().next().value as string);
    return Response.json({ knowledge });
  } catch (e) {
    console.error("onboarding discovery failed", e);
    return Response.json({ error: "We couldn't review those sources right now. You can fill in the details yourself." }, { status: 502 });
  }
}
