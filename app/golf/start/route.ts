// POST /golf/start → what only a signed-in player may do: post a round, split the scoring, go live,
// and make a posted round public or private. The session is an httpOnly cookie the browser code can't read, so it is added here;
// the database checks it again (docs/golfbuddy-start-signed-in.sql).
import { golfRpc } from "../lib/api";
import { getPlayerToken, signedIn } from "../lib/me";

const FUNCTIONS = ["golf_submit_round", "golf_team_card_start", "golf_broadcast_start", "golf_round_visibility"];
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const signedOut = () => reply({ error: "Sign in under Me first, then try again. Your card is saved on this phone." });

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { fn?: unknown; p?: unknown; pin?: unknown } | null;
  if (!b || typeof b.fn !== "string" || !FUNCTIONS.includes(b.fn) || !b.p || typeof b.p !== "object") return reply({ error: "Bad request." }, 400);
  if (!(await signedIn())) return signedOut();
  const p = b.p as Record<string, unknown>;
  const args: Record<string, unknown> =
    b.fn === "golf_submit_round" ? { p } : b.fn === "golf_round_visibility" ? { p_id: p.id, p_public: p.public === true } : { p_pin: typeof b.pin === "string" ? b.pin : "", p };
  try {
    const result = await golfRpc(b.fn, { ...args, p_token: await getPlayerToken() });
    return (result as { error?: string } | null)?.error === "signed_out" ? signedOut() : reply(result);
  } catch (e) {
    return reply({ error: (e as Error).message || "Golf Buddy is not available right now." });
  }
}
