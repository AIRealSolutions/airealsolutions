// Golf Buddy broadcast voices: records each announcer line with OpenAI text-to-speech so every phone
// plays a real broadcaster's voice instead of the phone's built-in one.
// Server-only: reads OPENAI_API_KEY. Never import from a "use client" file.
import type { CallLine, Voice } from "../../golf/lib/broadcast";
import type { Commentary } from "../../golf/lib/commentary";

const MODEL = process.env.GOLF_TTS_MODEL || "gpt-4o-mini-tts";

export const voicesConfigured = () => Boolean(process.env.OPENAI_API_KEY);

/** Each announcer: an OpenAI voice plus how to deliver the lines. */
const CAST: Record<Voice, { voice: string; instructions: string }> = {
  pbp: {
    voice: process.env.GOLF_VOICE_PBP || "ash",
    instructions:
      "You are Chip Callaway, a TV golf play-by-play announcer. Energetic, crisp and warm, with real excitement on big moments (birdies, lead changes, lone-wolf gambles) and a hushed, tense golf-broadcast tone when the match is tight. Natural sports-broadcast pacing, not robotic.",
  },
  color: {
    voice: process.env.GOLF_VOICE_COLOR || "onyx",
    instructions:
      "You are Duke Dawson, a veteran golf color commentator: gravelly, wry and playful, with a hint of a Carolina drawl. Deliver jabs with a grin and a chuckle in the voice, slow down for emphasis, sound like you've seen it all.",
  },
  desk: {
    voice: process.env.GOLF_VOICE_DESK || "coral",
    instructions:
      "You are the stats-desk anchor on a golf broadcast: bright, quick and precise, confident with numbers, a little playful.",
  },
  host: {
    voice: process.env.GOLF_VOICE_HOST || "verse",
    instructions: "A friendly golf buddy on the course passing along news over the broadcast, casual and upbeat, like talking on a radio from the golf cart.",
  },
};

/** Solo commentary styles: one voice reads every line except the scorekeeper's. */
const SOLO: Partial<Record<Commentary, { voice: string; instructions: string }>> = {
  rapper: {
    voice: process.env.GOLF_VOICE_RAPPER || "echo",
    instructions:
      "You are MC Bogey, a larger-than-life West Coast gangsta rapper calling a golf round. Deep, laid-back and full of swagger. Ride a slow head-nod rhythm, land hard on the rhymes, and leave a beat of space after each punchline.",
  },
  caddie: {
    voice: process.env.GOLF_VOICE_CADDIE || "fable",
    instructions:
      "You are Angus, a veteran caddie from St Andrews with a warm, natural Scottish accent. Dry, gruff and unhurried, with a twinkle of mischief, and genuine pride in the voice when someone hits a good one.",
  },
  tia: {
    voice: process.env.GOLF_VOICE_TIA || "shimmer",
    instructions:
      "You are Tia, a glamorous, flirty and confident hostess calling a golf round. Smooth, warm, velvety voice with a smile in it, playful and a little breathy, lingering on the compliments and the players' names. Tasteful and classy.",
  },
};

async function record(line: CallLine, style: Commentary, signal: AbortSignal): Promise<string | null> {
  const cast = (line.voice === "host" ? null : SOLO[style]) ?? CAST[line.voice] ?? CAST.pbp;
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, voice: cast.voice, input: line.text.slice(0, 600), instructions: cast.instructions, response_format: "mp3" }),
    signal,
  });
  if (!res.ok) {
    console.error("golf voices: OpenAI speech failed", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return null;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > 600_000) return null;
  return buf.toString("base64");
}

/**
 * Records every line in parallel. Returns base64 MP3 per line (null where a line failed),
 * or null when voices aren't set up. Never throws: the phones fall back to their own voice.
 */
export async function recordCall(lines: CallLine[], style: Commentary): Promise<(string | null)[] | null> {
  if (!voicesConfigured() || !lines.length) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    return await Promise.all(lines.map((l) => record(l, style, controller.signal).catch(() => null)));
  } finally {
    clearTimeout(timer);
  }
}
