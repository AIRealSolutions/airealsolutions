// POST /api/golf/broadcast — the scorekeeper's phone sends one call (a hole, the pre-round show, a shout,
// the final wrap). The AI booth writes it up and it goes into the live feed every listening phone polls.
// If the booth can't answer (no key, AI busy, call limit), the plain call the phone sent goes out instead,
// so the broadcast never stalls.
import { golfRpc } from "../../../golf/lib/api";
import type { BroadcastRequest, CallLine, Feed } from "../../../golf/lib/broadcast";
import { toCommentary } from "../../../golf/lib/commentary";
import { BoothError, callTheShot, type PastCall } from "../../../lib/golf/announcer";
import { recordCall } from "../../../lib/golf/voices";

export const runtime = "nodejs";
export const maxDuration = 60;

const KINDS = new Set(["start", "hole", "shout", "end"]);
const VOICES = new Set(["pbp", "color", "desk", "host"]);

const cleanLines = (lines: unknown): CallLine[] =>
  (Array.isArray(lines) ? lines : [])
    .filter((l): l is CallLine => Boolean(l) && VOICES.has((l as CallLine).voice) && typeof (l as CallLine).text === "string")
    .slice(0, 6)
    .map((l) => ({ voice: l.voice, text: l.text.trim().slice(0, 400) }))
    .filter((l) => l.text);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<BroadcastRequest>;
  const code = String(body.code ?? "").trim().toUpperCase();
  const hostKey = String(body.hostKey ?? "");
  const kind = KINDS.has(String(body.kind)) ? (body.kind as BroadcastRequest["kind"]) : null;
  const facts = String(body.facts ?? "").slice(0, 6000);
  const fallback = cleanLines(body.fallback);
  const style = toCommentary(body.style);
  if (!/^[A-Z0-9]{6}$/.test(code) || !hostKey || !kind) return Response.json({ error: "Bad broadcast request." }, { status: 400 });
  if (!fallback.length && !facts) return Response.json({ error: "Nothing to say." }, { status: 400 });

  let headline = String(body.headline ?? "").slice(0, 120);
  let lines = fallback;
  let storylines: string[] | undefined;
  let ai = false;
  let note: string | undefined;

  if (!body.noAi && facts) {
    try {
      const claim = await golfRpc<{ ok: boolean; error?: string }>("golf_broadcast_claim_ai", { p_code: code, p_host_key: hostKey });
      if (!claim?.ok) throw new BoothError(claim?.error || "This broadcast has ended.");
      const feed = await golfRpc<Feed | null>("golf_broadcast_feed", { p_code: code, p_after: 0 });
      const past: PastCall[] = (feed?.events ?? []).map((e) => ({
        kind: e.kind,
        hole: e.hole,
        headline: e.headline,
        lines: e.lines,
        storylines: e.data?.storylines,
      }));
      const call = await callTheShot(kind, facts, past, style);
      headline = call.headline || headline;
      lines = call.lines;
      storylines = call.storylines;
      ai = true;
    } catch (e) {
      note = e instanceof BoothError ? e.message : "The announcers missed this one.";
      if (!(e instanceof BoothError)) console.error("golf broadcast booth failed", e);
      if (!fallback.length) return Response.json({ error: note }, { status: 502 });
    }
  }

  // Real announcer voices, recorded once here so every phone plays the same audio.
  const audio = await recordCall(lines, style).catch(() => null);

  try {
    const posted = await golfRpc<{ id?: number; error?: string }>("golf_broadcast_post", {
      p_code: code,
      p_host_key: hostKey,
      p: {
        kind,
        hole: body.hole ?? null,
        headline,
        lines,
        data: { style, ...(storylines ? { storylines } : {}) },
        audio: audio ?? [],
        ...(body.standings ? { standings: body.standings } : {}),
        ...(typeof body.musicUrl === "string" ? { musicUrl: body.musicUrl } : {}),
      },
    });
    if (!posted?.id) return Response.json({ error: posted?.error || "The call did not go out." }, { status: 403 });
    return Response.json({ id: posted.id, ai, voices: Boolean(audio?.some(Boolean)), note });
  } catch (e) {
    console.error("golf broadcast post failed", e);
    return Response.json({ error: "The broadcast service is unavailable. Try again." }, { status: 502 });
  }
}
