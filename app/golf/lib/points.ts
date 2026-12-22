// Dots scoring (Black Belt vs White Belt). Every dot counts for the team. Gross scores, no handicaps.
//   Best ball on the hole        -> 1 point to that team (tie: no point)
//   Birdie                        -> +1 for the player's team
//   Eagle or better               -> +1 more (2 total)
//   Sand save                     -> +1
//   Greenie ("regulation")        -> +1, closest to the hole on a par 3 (one player per hole)
//   Putt                          -> credited to a player; worth dots only when given a value (default 0)
// Teams can change every round; each player's record (W-L-T) is kept by name.

export type Team = "black" | "white";
export const TEAMS: Team[] = ["black", "white"];
export const TEAM_NAMES: Record<Team, string> = { black: "Black Belt", white: "White Belt" };
export const DOTS_NAME = "Dots";

export const nassauOf = (rules: Partial<typeof POINTS_RULES> | undefined) => ({
  front: Number(rules?.nassauFront ?? 0),
  back: Number(rules?.nassauBack ?? 0),
  total: Number(rules?.nassauTotal ?? 0),
});
export const POINTS_RULES = { bestBall: 1, birdie: 1, eagleBonus: 1, sandSave: 1, closest: 1, putt: 0, nassauFront: 0, nassauBack: 0, nassauTotal: 0 };
export type PointsRules = typeof POINTS_RULES;

export type PointsHoleInput = {
  par: number;
  strokes: (number | null)[];
  teams: Team[];
  sandSaves: boolean[];
  closest: number | null;
  putts?: boolean[];
};

export type PointsHoleOutcome = {
  points: number[]; // personal bonus points by seat
  bonuses: string[][]; // labels by seat, e.g. ["Birdie", "Sandy"]
  bestBall: Team | null;
  teamPoints: Record<Team, number>;
};

const hasScore = (s: number | null | undefined): s is number => typeof s === "number" && s > 0;

/** The greenie, also called the regulation: closest to the hole, par 3s only. Stored as the hole's `closest` seat. */
export const GREENIE = "Greenie";
export const hasGreenie = (par: number) => par === 3;

/** Credited to a player on any hole, by name. Kept as lists by seat. */
export type CreditKey = "sandSaves" | "putts";
export const CREDITS: { key: CreditKey; label: string }[] = [
  { key: "sandSaves", label: "Sandy" },
  { key: "putts", label: "Putt" },
];
export const creditHelp = (scramble?: boolean) =>
  `Sandy: up and down from the sand. Putt: ${scramble ? "who made the putt" : "holed out with one putt"}.`;

/** Who got credit on a hole, e.g. [{ label: "Greenie", who: ["Marc"] }]. Leaves out empty ones. */
export function creditsOf(hole: Pick<PointsHoleInput, CreditKey | "par" | "closest">, names: string[]) {
  return [
    { label: GREENIE, who: names.filter((_, seat) => hasGreenie(hole.par) && hole.closest === seat) },
    ...CREDITS.map(({ key, label }) => ({ label, who: names.filter((_, seat) => hole[key]?.[seat]) })),
  ].filter((c) => c.who.length);
}

/** Teams that still need a score on this hole (best ball needs one score per team). */
export const teamsWaiting = (hole: PointsHoleInput) =>
  TEAMS.filter((team) => !hole.strokes.some((s, seat) => hole.teams[seat] === team && hasScore(s)));

/** A hole counts once each team has at least one score; players who picked up can stay blank. */
export const isPointsHoleComplete = (hole: PointsHoleInput) => teamsWaiting(hole).length === 0;

export function scoreLabel(par: number, strokes: number | null | undefined) {
  if (!hasScore(strokes)) return null;
  const diff = strokes - par;
  if (strokes === 1) return "Ace";
  if (diff <= -3) return "Albatross";
  if (diff === -2) return "Eagle";
  if (diff === -1) return "Birdie";
  return null;
}

export function scorePointsHole(hole: PointsHoleInput, rules = POINTS_RULES): PointsHoleOutcome | null {
  if (!isPointsHoleComplete(hole)) return null;
  const strokes = hole.strokes;
  const points = strokes.map(() => 0);
  const bonuses: string[][] = strokes.map(() => []);

  strokes.forEach((s, seat) => {
    const diff = hasScore(s) ? s - hole.par : 0;
    if (diff <= -1) {
      points[seat] += rules.birdie;
      bonuses[seat].push(diff <= -2 ? (scoreLabel(hole.par, s) ?? "Eagle") : "Birdie");
    }
    if (diff <= -2) points[seat] += rules.eagleBonus;
    if (hole.sandSaves[seat]) {
      points[seat] += rules.sandSave;
      bonuses[seat].push("Sandy");
    }
    if (hasGreenie(hole.par) && hole.closest === seat) {
      points[seat] += rules.closest;
      bonuses[seat].push("Greenie");
    }
    if (hole.putts?.[seat] && rules.putt > 0) {
      points[seat] += rules.putt;
      bonuses[seat].push("Putt");
    }
  });

  const best = (team: Team) => Math.min(...strokes.filter((s, seat) => hole.teams[seat] === team && hasScore(s)).map(Number));
  const black = best("black");
  const white = best("white");
  const bestBall: Team | null = black < white ? "black" : white < black ? "white" : null;

  const teamPoints: Record<Team, number> = { black: 0, white: 0 };
  points.forEach((p, seat) => (teamPoints[hole.teams[seat]] += p));
  if (bestBall) teamPoints[bestBall] += rules.bestBall;
  return { points, bonuses, bestBall, teamPoints };
}

export function pointsTotals(holes: PointsHoleInput[], playerCount: number, rules = POINTS_RULES) {
  const team: Record<Team, number> = { black: 0, white: 0 };
  const player = Array(playerCount).fill(0);
  holes.forEach((hole) => {
    const outcome = scorePointsHole(hole, rules);
    if (!outcome) return;
    team.black += outcome.teamPoints.black;
    team.white += outcome.teamPoints.white;
    outcome.points.forEach((p, i) => (player[i] += p));
  });
  return { team, player };
}
