// Server-side data for a live broadcast's link preview: who is playing, and on which side.
import { cache } from "react";
import { getFeed } from "./broadcast";

export type LiveCard = { title: string; course: string; sides: { name: string; players: string[] }[] };

export const cleanCode = (raw: string) => {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return code.length === 6 ? code : "";
};

/** Null when the code is unknown or expired, or the data service is down. */
export const getLiveCard = cache(async (code: string): Promise<LiveCard | null> => {
  if (!code) return null;
  try {
    const feed = await getFeed(code, Number.MAX_SAFE_INTEGER); // the round's details without its calls
    if (!feed) return null;
    // Dots standings say which side each player is on. Wolf has no fixed sides.
    const rows = feed.standings?.rows ?? [];
    const sideOf = new Map(rows.map((r) => [r.name, r.team]));
    const teams = (feed.standings?.teams ?? []).map((t) => ({ name: t.name, players: feed.players.filter((p) => sideOf.get(p) === t.name) }));
    const split = teams.length === 2 && teams.every((t) => t.players.length) && teams[0].players.length + teams[1].players.length === feed.players.length;
    return { title: feed.title, course: feed.course ?? "", sides: split ? teams : [{ name: "", players: feed.players }] };
  } catch {
    return null;
  }
});
