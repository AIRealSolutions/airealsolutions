// POST /golf/new/create → starts a group, signs its organizer in, and tells the office CRM.
// The number of groups is limited in the database (golfbuddy.platform, see docs/golfbuddy-groups.sql).
import { NextResponse } from "next/server";
import { serviceRpc } from "../../../lib/integrations/server";
import { intakeLead } from "../../../lib/office/crm";
import { asService } from "../../../lib/office/server";
import { setGroup } from "../../lib/group-cookie";
import { setSession } from "../../lib/me";

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");

export async function POST(request: Request) {
  // JSON only, so another website can't submit this from a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Bad request." }, 415);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return reply({ error: "Bad request." }, 400);
  // Bots fill the hidden field, or submit faster than a person can type.
  if (b.website || Date.now() - Number(b.started || 0) < 2500) return reply({ error: "That was quick! Wait a few seconds and try again." }, 400);
  const p = { group: text(b.group, 61), name: text(b.name, 41), email: text(b.email, 121), pin: text(b.pin, 9), contactOk: b.contactOk === true };

  let result: { error?: string; full?: boolean; slug?: string; token?: string };
  try {
    result = await serviceRpc("golf_group_create", { p });
  } catch (e) {
    console.error("[golf-new]", e instanceof Error ? e.message : "failed");
    return reply({ error: "Your group could not be set up right now. Try again in a minute." }, 502);
  }
  if (result.error) return reply({ error: result.error }, 400);

  // The office should know, but a CRM problem must not stop the group.
  const lead = await intakeLead(asService(), {
    name: p.name, email: p.email, company: p.group, business: "ai-real-solutions", source: result.full ? "golf-buddy-waitlist" : "golf-buddy-new-group",
    message: [
      result.full ? "Golf Buddy: wanted to start a group, but every spot is taken. Told them we'd email when one opens." : "Golf Buddy: started a group.",
      `Group: ${p.group}`,
      `May contact about golf and offers: ${p.contactOk ? "yes" : "no"}`,
    ].join("\n"),
  }).then(() => true).catch((e) => (console.error("[golf-new] lead", e), false));
  if (result.full) return lead ? reply({ full: true }) : reply({ error: "Every spot is taken right now. Try again another day." }, 400);

  const url = new URL(request.url);
  const response = reply({ ok: true });
  await setGroup(response, url, result.slug!);
  setSession(response, url, result.token!);
  return response;
}
