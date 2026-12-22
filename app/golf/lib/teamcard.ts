// Split scoring: each Dots team keeps its own side of the card on its own phone.
// Both phones run the same sync: save my side of a hole when it changes, read the other side.
// See docs/golfbuddy-team-cards.sql.
import { golfRpc } from "./api";
import type { Spot, SpotLog } from "./geo";
import type { PointsRules, Team } from "./points";
import type { ShotLog } from "./skill";

export type HoleEntry = {
  strokes: (number | null)[];
  sandSaves: boolean[];
  regulation?: boolean[]; // green in regulation, by seat
  putts?: boolean[]; // captain's choice: who made the putt; regular rounds: one-putted
  closest: number | null;
  comment: string;
  shots?: ShotLog; // captain's choice: whose ball the team used, shot by shot
  spots?: SpotLog; // GPS: where each of those shots was hit from
  seatSpots?: (Spot | null)[][]; // GPS, regular rounds: each player's own shots, by seat
  done?: boolean; // split scoring: this phone moved on from the hole
  other?: { closest: number | null; comment: string; done: boolean }; // split scoring: from the other phone
};

/** One team's side of a hole, as saved on the server. Lists are by seat; the other team's seats stay blank. */
export type Side = {
  strokes: (number | null)[];
  sandSaves: boolean[];
  regulation: boolean[];
  putts: boolean[];
  closest: number | null;
  comment: string;
  shots: (number | null)[];
  spots: (Spot | null)[];
  seatSpots: (Spot | null)[][];
  done: boolean;
};

export type TeamCardSetup = {
  courseId: number;
  playedOn: string;
  players: string[];
  teams: Team[];
  scramble: boolean;
  rules: PointsRules;
  bet: { front: number; back: number; total: number; perDot: number };
  hostTeam: Team;
};
export type TeamCard = { code: string; setup: TeamCardSetup; closed: boolean; holes: { team: Team; hole: number; entry: Partial<Side> }[] };
/** `sent` is what the server has for my side, hole by hole, so unsaved changes survive a reload. */
export type Split = { code: string; mine: Team; sent: Record<number, string> };

export const otherTeam = (t: Team): Team => (t === "black" ? "white" : "black");
export const teamCardHref = (code: string) => `/golf/team/${encodeURIComponent(code.toUpperCase())}`;

export const blankEntry = (players: number): HoleEntry => ({
  strokes: Array(players).fill(null),
  sandSaves: Array(players).fill(false),
  regulation: Array(players).fill(false),
  putts: Array(players).fill(false),
  closest: null,
  comment: "",
});

const spot = (s: unknown): Spot | null =>
  Array.isArray(s) && s.length === 2 && s.every((x) => typeof x === "number" && Number.isFinite(x)) ? [s[0], s[1]] : null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 30) : []);

/** Clean copy with a fixed shape and only this team's seats, so two copies compare equal as text. */
export function cleanSide(raw: Partial<Side> | null | undefined, team: Team, teams: Team[]): Side {
  const r = raw ?? {};
  const own = (seat: unknown): seat is number => typeof seat === "number" && teams[seat] === team;
  const flags = (v: unknown) => teams.map((t, i) => t === team && list(v)[i] === true);
  return {
    strokes: teams.map((t, i) => {
      const s = list(r.strokes)[i];
      return t === team && typeof s === "number" && s >= 1 && s <= 15 ? Math.round(s) : null;
    }),
    sandSaves: flags(r.sandSaves),
    regulation: flags(r.regulation),
    putts: flags(r.putts),
    closest: own(r.closest) ? r.closest : null,
    comment: typeof r.comment === "string" ? r.comment.slice(0, 500) : "",
    shots: list(r.shots).map((s) => (own(s) ? s : null)),
    spots: list(r.spots).map(spot),
    seatSpots: teams.map((t, i) => (t === team ? list(list(r.seatSpots)[i]).map(spot) : [])),
    done: r.done === true,
  };
}

export const sideOf = (h: HoleEntry, team: Team, teams: Team[]) =>
  cleanSide({ ...h, shots: h.shots?.[team], spots: h.spots?.[team] }, team, teams);

/** Puts one team's side into a hole. `mine` = this phone keeps that team; otherwise it came from the other phone. */
export function putSide(h: HoleEntry, side: Side, team: Team, teams: Team[], mine: boolean): HoleEntry {
  const pick = <T,>(theirs: T[], ours: T[] | undefined, blank: T) => teams.map((t, i) => (t === team ? theirs[i] : (ours?.[i] ?? blank)));
  return {
    ...h,
    strokes: pick(side.strokes, h.strokes, null),
    sandSaves: pick(side.sandSaves, h.sandSaves, false),
    regulation: pick(side.regulation, h.regulation, false),
    putts: pick(side.putts, h.putts, false),
    shots: { ...h.shots, [team]: side.shots },
    spots: { ...h.spots, [team]: side.spots },
    seatSpots: pick(side.seatSpots, h.seatSpots, []),
    ...(mine
      ? { closest: side.closest, comment: side.comment, done: side.done }
      : { other: { closest: side.closest, comment: side.comment, done: side.done } }),
  };
}

export const closestClash = (h: HoleEntry) => h.closest !== null && (h.other?.closest ?? null) !== null;
/** Closest to the hole goes to one player. If both teams claim it, nobody gets it until one lets go. */
export const closestOf = (h: HoleEntry) => (closestClash(h) ? null : (h.closest ?? h.other?.closest ?? null));
export const commentOf = (h: HoleEntry) =>
  [h.comment, h.other?.comment ?? ""].map((c) => c.trim()).filter(Boolean).join(" / ").slice(0, 500);

/** Back to one phone: keep everything both teams entered. */
export const foldHole = (h: HoleEntry): HoleEntry => {
  const { other: _other, done: _done, ...rest } = h;
  return { ...rest, closest: closestOf(h), comment: commentOf(h) };
};

/** My holes that the server doesn't have yet. */
export function unsavedHoles(holes: HoleEntry[], teams: Team[], split: Split) {
  const blank = JSON.stringify(cleanSide(null, split.mine, teams));
  return holes.flatMap((h, hole) => {
    const side = sideOf(h, split.mine, teams);
    const text = JSON.stringify(side);
    return text === (split.sent[hole] ?? blank) ? [] : [{ hole, side, text }];
  });
}

/** Merges what the server has. My own unsaved changes always win over the server's copy. */
export function mergeCard(holes: HoleEntry[], teams: Team[], split: Split, card: Pick<TeamCard, "holes">) {
  const unsaved = new Set(unsavedHoles(holes, teams, split).map((u) => u.hole));
  const next = [...holes];
  const sent = { ...split.sent };
  let changed = false;
  for (const row of card.holes) {
    const h = next[row.hole];
    if (!h) continue;
    const mine = row.team === split.mine;
    const side = cleanSide(row.entry, row.team, teams);
    const text = JSON.stringify(side);
    if (mine) {
      if (unsaved.has(row.hole) || text === sent[row.hole]) continue;
      sent[row.hole] = text;
    } else {
      const have = cleanSide({ ...h, ...h.other, shots: h.shots?.[row.team], spots: h.spots?.[row.team] }, row.team, teams);
      if (h.other && JSON.stringify(have) === text) continue;
    }
    next[row.hole] = putSide(h, side, row.team, teams, mine);
    changed = true;
  }
  return changed ? { holes: next, sent } : null;
}

type Answer = { error?: string; pin?: boolean; missing?: boolean; closed?: boolean };
/** `stop` = asking again won't help (bad PIN, unknown code). */
export class TeamCardError extends Error {
  constructor(
    message: string,
    public stop: boolean,
  ) {
    super(message);
  }
}
const check = <T extends Answer>(r: T | null): T => {
  if (!r || r.error) throw new TeamCardError(r?.error || "The team card is unavailable.", Boolean(r?.pin || r?.missing));
  return r;
};

export const startTeamCard = async (pin: string, setup: TeamCardSetup) =>
  check(await golfRpc<Answer & { code: string }>("golf_team_card_start", { p_pin: pin, p: setup })).code;
export const getTeamCard = async (pin: string, code: string) =>
  check(await golfRpc<Answer & TeamCard>("golf_team_card_get", { p_pin: pin, p_code: code })) as TeamCard;
export const saveTeamHole = async (pin: string, code: string, team: Team, hole: number, entry: Side) =>
  check(await golfRpc<Answer & { ok?: boolean }>("golf_team_card_save", { p_pin: pin, p_code: code, p_team: team, p_hole: hole, p_entry: entry }));
export const closeTeamCard = async (pin: string, code: string) => check(await golfRpc<Answer>("golf_team_card_close", { p_pin: pin, p_code: code }));
