// The onboarding AI endpoints serve registered builds only. Each request carries the customer's Supabase token and
// their build id; recording the activity on the build (factory_onboarding_track, run as that user) both proves the
// build is theirs and tracks how they use the agents. If the database can't be reached, the request is allowed and
// logged, so an outage never stops an onboarding in progress.

import { SUPABASE_KEY, SUPABASE_URL } from "../../recycling/factory-client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const notRegistered = () =>
  Response.json({ error: "Please register to start your build.", code: "register" }, { status: 401 });

/** True when the request belongs to a registered build (and records `event` on it). */
export async function verifyBuild(req: Request, event: "agent" | "discovery", detail: Record<string, unknown> = {}): Promise<boolean> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const build = (req.headers.get("x-onboarding-build") || "").trim();
  if (!token || token.length > 4096 || !UUID.test(build)) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/factory_onboarding_track`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ p_build: build, p_event: event, p_detail: detail }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return false;
    if (!res.ok) {
      console.error("onboarding registration check failed", res.status);
      return res.status >= 500; // database trouble: don't block a customer mid-onboarding
    }
    return (await res.json().catch(() => false)) === true;
  } catch (e) {
    console.error("onboarding registration check unavailable", e);
    return true;
  }
}
