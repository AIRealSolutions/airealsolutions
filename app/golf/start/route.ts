// POST /golf/start → the three things only a signed-in player may do: post a round, split the
// scoring, go live. The session is an httpOnly cookie the browser code can't read, so it is added here;
// the database checks it again (docs/golfbuddy-start-signed-in.sql).
import { golfRpc } from "../lib/api";
import { getPlayerToken, signedIn } from "../lib/me";

const FUNCTIONS = ["golf_submit_round", "golf_team_card_start", "golf_broadcast_start"];
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const signedOut = () => reply({ error: "Sign in under Me first, then try again. Your card is saved on this phone." });

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { fn?: unknown; p?: unknown; pin?: unknown } | null;
  if (!b || typeof b.fn !== "string" || !FUNCTIONS.includes(b.fn) || !b.p || typeof b.p !== "object") return reply({ error: "Bad request." }, 400);
  if (!(await signedIn())) return signedOut();
  const args = b.fn === "golf_submit_round" ? { p: b.p } : { p_pin: typeof b.pin === "string" ? b.pin : "", p: b.p };
  try {
    let result: unknown;
    try {
      result = await golfRpc(b.fn, { ...args, p_token: await getPlayerToken() });
    } catch (e) {
      // The database update hasn't been run yet: use the function it replaces (signed in, checked above).
      if (!/could not find the function/i.test((e as Error).message)) throw e;
      result = await golfRpc(b.fn, args);
    }
    return (result as { error?: string } | null)?.error === "signed_out" ? signedOut() : reply(result);
  } catch (e) {
    return reply({ error: (e as Error).message || "Golf Buddy is not available right now." });
  }
}
