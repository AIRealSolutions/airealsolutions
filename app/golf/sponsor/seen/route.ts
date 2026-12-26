import { serviceRpc } from "../../../lib/integrations/server";
import { signedIn } from "../../lib/me";

/** A sponsor was on a scorekeeper's screen. Only signed-in players count, so the numbers can't be run up from outside. */
export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { course?: unknown; id?: unknown; spot?: unknown } | null;
  if (!b || !Number.isInteger(b.id) || !["card", "pin"].includes(String(b.spot))) return new Response(null, { status: 400 });
  if (!(await signedIn())) return new Response(null, { status: 204 });
  try {
    await serviceRpc("golf_sponsor_count", { p: { course: Number(b.course) || 0, items: [{ id: b.id, spot: b.spot }] } });
  } catch (e) {
    console.error("[golf-sponsor]", e instanceof Error ? e.message : "failed");
  }
  return new Response(null, { status: 204 });
}
