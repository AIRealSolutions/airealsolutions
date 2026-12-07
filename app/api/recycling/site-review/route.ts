// POST /api/site-review { url } → { review }
// Free during onboarding, so it is rate-limited per visitor and cached per site.

import { CrawlError, normalizeUrl } from "../../../lib/recycling/server/crawl";
import { reviewSite } from "../../../lib/recycling/server/site-review-agent";
import type { SiteReview } from "../../../lib/recycling/site-review";

export const runtime = "nodejs";
export const maxDuration = 120;

const HOUR = 3600_000;
const LIMIT_PER_HOUR = 6;
const hits = new Map<string, number[]>();
const cache = new Map<string, { at: number; review: SiteReview }>();

function allow(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < HOUR);
  if (list.length >= LIMIT_PER_HOUR) return false;
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear(); // per-instance memory guard
  return true;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { url?: unknown };
  let key: string;
  try {
    key = normalizeUrl(String(body.url ?? "")).toString();
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Bad address." }, { status: 400 });
  }

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * HOUR) return Response.json({ review: hit.review, cached: true });

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!allow(ip)) return Response.json({ error: "Too many reviews from here. Try again in an hour." }, { status: 429 });

  try {
    const review = await reviewSite(key);
    cache.set(key, { at: Date.now(), review });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return Response.json({ review });
  } catch (e) {
    if (e instanceof CrawlError) return Response.json({ error: e.message }, { status: 422 });
    console.error("site review failed", e);
    return Response.json({ error: "We couldn't review that website right now. You can fill in the details yourself." }, { status: 502 });
  }
}
