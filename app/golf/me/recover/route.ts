// POST /golf/me/recover → everything the /golf-recover page needs (see docs/golfbuddy-recovery.sql).
//   { action: "send", email }                    emails a sign-in link, if the address is on file
//   { action: "info" | "player" | "admin_pin" }  with the emailed link's token
import { NextResponse } from "next/server";
import { HttpError, serviceRpc, SUPABASE_KEY, SUPABASE_URL, userRest } from "../../../lib/integrations/server";
import { SITE_URL } from "../../lib/api";
import { setGroup } from "../../lib/group-cookie";
import { setMessage, setSession } from "../../lib/me";

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  // JSON only, so another website can't submit this from a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Bad request." }, 415);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return reply({ error: "Bad request." }, 400);

  if (b.action === "send") {
    const email = String(b.email ?? "").trim().toLowerCase().slice(0, 120);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply({ error: "Enter your email address." }, 400);
    try {
      if (await serviceRpc<boolean>("golf_recover_start", { p_email: email })) {
        const r = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${encodeURIComponent(`${SITE_URL}/golf-recover`)}`, {
          method: "POST",
          cache: "no-store",
          headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ email, create_user: true }),
        });
        if (!r.ok) throw new Error(`otp ${r.status}`);
      }
      return reply({ ok: true }); // same answer whether or not the address is on file
    } catch (e) {
      console.error("[golf-recover]", e instanceof Error ? e.message : "failed");
      return reply({ error: "The email could not be sent right now. Try again in a few minutes." }, 502);
    }
  }

  const token = String(b.token ?? "");
  if (!token || !["info", "player", "admin_pin"].includes(String(b.action))) return reply({ error: "Bad request." }, 400);
  try {
    const user = { id: "", email: null, token };
    const result = await userRest<{ error?: string; token?: string; slug?: string }>(user, "rpc/golf_recover", {
      method: "POST",
      body: JSON.stringify({ p_action: b.action, p_player: Number(b.player) || null, p_pin: b.pin ? String(b.pin) : null, p_group: String(b.group ?? "") || null }),
    });
    if (result.error) return reply({ error: result.error }, 400);
    const url = new URL(request.url);
    if (b.action !== "player") {
      const res = reply(result);
      if (result.slug) await setGroup(res, url, result.slug);
      return res;
    }
    // The emailed link has done its job: end that session and keep only the golf one.
    await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
    }).catch(() => null);
    const res = reply({ ok: true });
    await setGroup(res, url, result.slug!);
    setSession(res, url, result.token!);
    setMessage(res, url, "You're signed in. Choose a new PIN below and save, so you can sign in next time.");
    return res;
  } catch (e) {
    return reply({ error: "This link has expired. Ask for a new one." }, e instanceof HttpError ? 401 : 502);
  }
}
