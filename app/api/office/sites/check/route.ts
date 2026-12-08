// Owner-only live check for the Sites page: is each website answering, and how fast?
// Only public http(s) host names are fetched (no IP addresses, localhost or internal names).
import { errorResponse, HttpError, requireAdmin } from "../../../../lib/integrations/server";

export const maxDuration = 30;

type Result = { url: string; ok: boolean; status: number | null; ms: number | null; finalUrl: string | null; error: string | null };

function publicUrl(raw: string): URL | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") return null;
    if (/^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return null; // IPv4 / IPv6 literals
    if (u.username || u.password) return null;
    return u;
  } catch {
    return null;
  }
}

async function check(raw: string): Promise<Result> {
  const u = publicUrl(raw);
  if (!u) return { url: raw, ok: false, status: null, ms: null, finalUrl: null, error: "Not a public web address." };
  const started = Date.now();
  try {
    // Follow up to 4 redirects by hand so every hop is checked as a public address.
    let at = u;
    for (let hop = 0; hop < 5; hop++) {
      const r = await fetch(at, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": "AIRealSolutions-Office-SiteCheck/1.0" } });
      void r.body?.cancel();
      const next = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!next) return { url: raw, ok: r.ok, status: r.status, ms: Date.now() - started, finalUrl: at.toString(), error: null };
      const to = publicUrl(new URL(next, at).toString());
      if (!to) return { url: raw, ok: false, status: r.status, ms: null, finalUrl: next, error: "Redirects somewhere that is not a public web address." };
      at = to;
    }
    return { url: raw, ok: false, status: null, ms: null, finalUrl: at.toString(), error: "Too many redirects." };
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    return { url: raw, ok: false, status: null, ms: null, finalUrl: null, error: timedOut ? "No answer in 8 seconds." : "Could not connect." };
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = (await request.json().catch(() => ({}))) as { urls?: unknown };
    if (!Array.isArray(body.urls)) throw new HttpError(400, "Send { urls: [...] }.");
    const urls = [...new Set(body.urls.filter((x): x is string => typeof x === "string" && x.length < 300))].slice(0, 60);
    return Response.json({ results: await Promise.all(urls.map(check)) });
  } catch (e) {
    return errorResponse(e);
  }
}
