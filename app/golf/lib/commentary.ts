// Commentary styles for Broadcast mode. Client-safe: the names and labels everyone sees.
// How each one talks lives in app/lib/golf/announcer.ts, and how each one sounds in app/lib/golf/voices.ts.
import type { Voice } from "./broadcast";

export type Commentary = "booth" | "rapper" | "caddie" | "tia";

export const COMMENTARY: Record<Commentary, { label: string; blurb: string; name?: string }> = {
  booth: { label: "📺 TV booth", blurb: "Chip, Duke and the Stats Desk call it like Sunday at a major." },
  rapper: { label: "🎤 Gangsta rapper", blurb: "MC Bogey rhymes every hole and talks big trash. Clean lyrics.", name: "MC Bogey" },
  caddie: { label: "🏴󠁧󠁢󠁳󠁣󠁴󠁿 Scottish caddie", blurb: "Angus has carried bags for forty years and is hard to impress.", name: "Angus" },
  tia: { label: "💋 Tia", blurb: "Glamorous, flirty, and has a compliment for every golfer.", name: "Tia" },
};
export const COMMENTARY_KEYS = Object.keys(COMMENTARY) as Commentary[];

export const toCommentary = (v: unknown): Commentary => (COMMENTARY_KEYS.includes(v as Commentary) ? (v as Commentary) : "booth");

const BOOTH_NAMES: Record<Voice, string> = {
  pbp: "Chip Callaway",
  color: "Duke Dawson",
  desk: "The Stats Desk",
  host: "Scorekeeper",
};
/** Who is speaking a line. Solo styles speak every line except the scorekeeper's own. */
export const speakerName = (style: unknown, voice: Voice) => (voice === "host" ? BOOTH_NAMES.host : (COMMENTARY[toCommentary(style)].name ?? BOOTH_NAMES[voice]));
