// Broadcast mode, shared by the scorekeeper's phone, the listening phones and the announcer route.
// Client-safe: no secrets here.
import { golfRpc, golfStart } from "./api";
import type { Commentary } from "./commentary";
import { settleWolf, money } from "./settle";
import { scoreHole, sides, totals, type HoleInput, type WolfRules } from "./wolf";
import { GREENIE, TEAM_NAMES, creditsOf, nassauOf, scoreLabel, scorePointsHole, pointsTotals, type PointsHoleInput, type PointsRules, type Team } from "./points";

export type Voice = "pbp" | "color" | "desk" | "host";
export type CallLine = { voice: Voice; text: string };
export type EventKind = "start" | "hole" | "shout" | "end";

export const VOICE_ROLES: Record<Voice, string> = {
  pbp: "play-by-play",
  color: "color commentary",
  desk: "odds & numbers",
  host: "from the cart",
};

/** One standings row as listeners see it. */
export type StandingRow = { name: string; points: number; strokes?: number; money?: string; team?: string };
export type Standings = { label: string; rows: StandingRow[]; teams?: { name: string; points: number }[]; thru: number; of: number };

/** What the scorekeeper's phone sends for one call. `facts` is the plain record the booth works from. */
export type BroadcastRequest = {
  code: string;
  hostKey: string;
  kind: EventKind;
  hole?: number | null;
  facts: string;
  fallback: CallLine[];
  headline: string;
  standings?: Standings;
  musicUrl?: string;
  noAi?: boolean;
  style?: Commentary;
  courseId?: number | null; // for the sponsor read
  playedOn?: string;
};

export type FeedEvent = {
  id: number;
  kind: EventKind;
  hole: number | null;
  headline: string | null;
  lines: CallLine[];
  data?: { storylines?: string[]; style?: Commentary; sponsor?: number } | null;
  audio?: number[]; // lines that have a recorded announcer voice
  at: string;
};
export type Feed = {
  code: string;
  title: string;
  format: "wolf" | "points";
  course: string | null;
  players: string[];
  musicUrl: string | null;
  standings: Standings | null;
  ended: boolean;
  events: FeedEvent[];
};

/** Where a recorded announcer line is served (cached by the CDN). */
export const audioHref = (code: string, eventId: number, line: number) => `/api/golf/broadcast/audio/${code.toUpperCase()}/${eventId}/${line}`;

export const liveHref = (code: string) => `/golf/live/${encodeURIComponent(code.toUpperCase())}`;

export async function startBroadcast(pin: string, p: { title: string; format: "wolf" | "points"; course: string; players: string[]; musicUrl?: string; public?: boolean }) {
  const r = await golfStart<{ code?: string; hostKey?: string; error?: string }>("golf_broadcast_start", p, pin);
  if (!r?.code || !r.hostKey) throw new Error(r?.error || "Could not start the broadcast.");
  return { code: r.code, hostKey: r.hostKey };
}

export const getFeed = (code: string, after = 0) => golfRpc<Feed | null>("golf_broadcast_feed", { p_code: code, p_after: after });

/** Sends one call through the announcer booth. Returns the new event id. */
export async function sendCall(req: BroadcastRequest): Promise<{ id: number; ai: boolean; voices: boolean; note?: string }> {
  const res = await fetch("/api/golf/broadcast", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: number; ai?: boolean; voices?: boolean; note?: string; error?: string };
  if (!res.ok || !body.id) throw new Error(body.error || "The call did not go out. Try again.");
  return { id: body.id, ai: Boolean(body.ai), voices: Boolean(body.voices), note: body.note };
}

/* ---------- Facts for the booth (one hole, written as plain text) ---------- */

const ordinal = (n: number) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};
const scoreWord = (par: number, s: number | null) => {
  if (!s) return "picked up";
  const label = scoreLabel(par, s);
  if (label) return `${s} (${label.toLowerCase()})`;
  const diff = s - par;
  return `${s} (${diff === 0 ? "par" : diff === 1 ? "bogey" : diff === 2 ? "double bogey" : `+${diff}`})`;
};
const holeLine = (h: { number: number; par: number; handicap: number | null; yardsWhite?: number | null }) =>
  `Hole ${h.number}, par ${h.par}${h.handicap ? `, handicap ${h.handicap}` : ""}${h.yardsWhite ? `, ${h.yardsWhite} yards from the whites` : ""}.`;

export type WolfCtx = {
  names: string[];
  course: { name: string; holes: { number: number; par: number; handicap: number | null; yardsWhite?: number | null }[] };
  holes: (HoleInput & { comment: string })[];
  rules: WolfRules;
  bet: number;
};

export function wolfStandings(ctx: WolfCtx): Standings {
  const t = totals(ctx.holes, ctx.names.length, ctx.rules);
  const pay = settleWolf(t.points, ctx.bet);
  const thru = ctx.holes.filter((h) => scoreHole(h, ctx.rules)).length;
  return {
    label: "Wolf points",
    thru,
    of: ctx.course.holes.length,
    rows: ctx.names
      .map((name, i) => ({ name, points: t.points[i], strokes: t.strokes[i], money: ctx.bet > 0 ? money(pay[i]) : undefined }))
      .sort((a, b) => b.points - a.points),
  };
}

function standingsText(s: Standings) {
  const rows = s.rows.map((r, i) => `${ordinal(i + 1)} ${r.name} ${r.points} pts${r.money ? ` (${r.money})` : ""}`).join("; ");
  const teams = s.teams ? ` Teams: ${s.teams.map((t) => `${t.name} ${t.points}`).join(", ")}.` : "";
  return `Standings after ${s.thru} of ${s.of} holes:${teams} ${rows}.`;
}

export function wolfHoleCall(ctx: WolfCtx, index: number) {
  const hole = ctx.holes[index];
  const ch = ctx.course.holes[index];
  const outcome = scoreHole(hole, ctx.rules);
  if (!outcome) return null;
  const { names } = ctx;
  const wolf = names[hole.wolfSeat];
  const { wolfSide, others } = sides(hole);
  const before = wolfStandings({ ...ctx, holes: ctx.holes.map((h, i) => (i === index ? { ...h, partnerSeat: null, loneWolf: false } : h)) });
  const after = wolfStandings(ctx);
  const pick = hole.loneWolf ? `${wolf} went LONE WOLF` : `${wolf} picked ${names[hole.partnerSeat as number]} as partner`;
  const scores = names.map((n, i) => `${n} ${scoreWord(ch.par, hole.strokes[i])}`).join(", ");
  const result =
    outcome.winner === "push"
      ? "Tied hole, no points."
      : `${outcome.winner === "wolf" ? (hole.loneWolf ? `${wolf} wins it alone` : `Wolf side (${wolfSide.map((s) => names[s]).join(" & ")}) wins`) : `${others.map((s) => names[s]).join(" & ")} win`}. Points: ${names
          .map((n, i) => (outcome.points[i] ? `${n} +${outcome.points[i]}` : ""))
          .filter(Boolean)
          .join(", ")}.`;
  const leaderBefore = before.rows[0];
  const leaderAfter = after.rows[0];
  const lines = [
    `Game: Wolf. ${holeLine(ch)}`,
    `${wolf} was the Wolf; ${pick}.`,
    `Scores: ${scores}.`,
    `Result: ${result}`,
    leaderBefore && leaderAfter && leaderBefore.name !== leaderAfter.name ? `Lead change: ${leaderAfter.name} takes the lead from ${leaderBefore.name}.` : "",
    standingsText(after),
    ctx.bet > 0 ? `Money: $${ctx.bet} a point.` : "",
    hole.comment.trim() ? `Scorekeeper's note on this hole: "${hole.comment.trim()}"` : "",
    index + 1 < ctx.course.holes.length ? `Next: hole ${ctx.course.holes[index + 1].number}, ${names[(index + 1) % names.length]} is the Wolf.` : "That was the last hole.",
  ];
  const headline =
    outcome.winner === "push" ? `Hole ${ch.number}: pushed` : outcome.winner === "wolf" ? `Hole ${ch.number}: ${hole.loneWolf ? `Lone Wolf ${wolf} cashes in` : `${wolf}'s pack wins`}` : `Hole ${ch.number}: the hunters beat ${wolf}`;
  const fallback: CallLine[] = [
    { voice: "pbp", text: `${headline}. ${result}` },
    { voice: "desk", text: `${leaderAfter?.name ?? ""} leads with ${leaderAfter?.points ?? 0} points.` },
  ];
  return { facts: lines.filter(Boolean).join("\n"), key: [scores, pick, result, hole.comment.trim()].join("\n"), headline, fallback, standings: after };
}

export type DotsCtx = {
  names: string[];
  teams: Team[];
  course: { name: string; holes: { number: number; par: number; handicap: number | null; yardsWhite?: number | null }[] };
  holes: (PointsHoleInput & { comment: string })[];
  rules: PointsRules;
  scramble?: boolean;
};

export function dotsStandings(ctx: DotsCtx): Standings {
  const t = pointsTotals(ctx.holes, ctx.names.length, ctx.rules);
  const thru = ctx.holes.filter((h) => scorePointsHole(h, ctx.rules)).length;
  return {
    label: "Dots",
    thru,
    of: ctx.course.holes.length,
    teams: (["black", "white"] as Team[]).map((team) => ({ name: TEAM_NAMES[team], points: t.team[team] })),
    rows: ctx.names.map((name, i) => ({ name, points: t.player[i], team: TEAM_NAMES[ctx.teams[i]] })).sort((a, b) => b.points - a.points),
  };
}

export function dotsHoleCall(ctx: DotsCtx, index: number) {
  const hole = ctx.holes[index];
  const ch = ctx.course.holes[index];
  const outcome = scorePointsHole(hole, ctx.rules);
  if (!outcome) return null;
  const { names, teams } = ctx;
  const after = dotsStandings(ctx);
  const bonusText = names
    .map((n, i) => (outcome.bonuses[i].length ? `${n}: ${outcome.bonuses[i].join(", ")}` : ""))
    .filter(Boolean)
    .join("; ");
  const creditText = creditsOf(hole, names)
    .map((c) => `${c.label === GREENIE ? "greenie, closest to the hole" : c.label.toLowerCase()}: ${c.who.join(", ")}`)
    .join("; ");
  const scores = ctx.scramble
    ? (["black", "white"] as Team[]).map((t) => `${TEAM_NAMES[t]} ${scoreWord(ch.par, hole.strokes[teams.indexOf(t)])}`).join(", ")
    : names.map((n, i) => `${n} (${TEAM_NAMES[teams[i]]}) ${scoreWord(ch.par, hole.strokes[i])}`).join(", ");
  const nassau = nassauOf(ctx.rules);
  const half = Math.ceil(ctx.course.holes.length / 2);
  const front = ctx.holes.slice(0, half).reduce((acc, h) => {
    const o = scorePointsHole(h, ctx.rules);
    if (o) (["black", "white"] as Team[]).forEach((t) => (acc[t] += o.teamPoints[t]));
    return acc;
  }, { black: 0, white: 0 } as Record<Team, number>);
  const teamLine = after.teams!.map((t) => `${t.name} ${t.points}`).join(" vs ");
  const lines = [
    `Game: Dots, team match Black Belt vs White Belt${ctx.scramble ? " (captain's choice scramble)" : ""}. ${holeLine(ch)}`,
    `Teams: ${names.map((n, i) => `${n} (${TEAM_NAMES[teams[i]]})`).join(", ")}.`,
    `Scores: ${scores}.`,
    `Best ball: ${outcome.bestBall ? `${TEAM_NAMES[outcome.bestBall]} wins it` : "tied"}. Dots this hole: Black Belt ${outcome.teamPoints.black}, White Belt ${outcome.teamPoints.white}.`,
    bonusText ? `Bonus dots: ${bonusText}.` : "",
    creditText ? `Who gets credit: ${creditText}.` : "",
    `Team score now: ${teamLine}.`,
    index + 1 === half ? `That's the turn. Front nine: Black Belt ${front.black}, White Belt ${front.white}.` : "",
    nassau.front || nassau.back || nassau.total ? `Nassau bets: front $${nassau.front}, back $${nassau.back}, total $${nassau.total}.` : "",
    standingsText(after),
    hole.comment.trim() ? `Scorekeeper's note on this hole: "${hole.comment.trim()}"` : "",
    index + 1 < ctx.course.holes.length ? `Next: hole ${ctx.course.holes[index + 1].number}.` : "That was the last hole.",
  ];
  const headline = outcome.bestBall ? `Hole ${ch.number}: ${TEAM_NAMES[outcome.bestBall]} takes it` : `Hole ${ch.number}: all square`;
  const fallback: CallLine[] = [
    { voice: "pbp", text: `${headline}. ${bonusText ? `${bonusText}. ` : ""}` },
    { voice: "desk", text: `Team score: ${teamLine}.` },
  ];
  return {
    facts: lines.filter(Boolean).join("\n"),
    key: [scores, bonusText, creditText, hole.comment.trim()].join("\n"),
    headline,
    fallback,
    standings: after,
  };
}

export function startFacts(p: { format: "wolf" | "points"; course: string; names: string[]; teams?: Team[]; bet?: number; first?: string }) {
  const field =
    p.format === "points" && p.teams
      ? `Black Belt: ${p.names.filter((_, i) => p.teams![i] === "black").join(" & ")}. White Belt: ${p.names.filter((_, i) => p.teams![i] === "white").join(" & ")}.`
      : `Players in tee order: ${p.names.join(", ")}.`;
  return [
    `Pre-round show. Game: ${p.format === "wolf" ? "Wolf" : "Dots (Black Belt vs White Belt)"}. Course: ${p.course}.`,
    field,
    p.bet ? `Money: $${p.bet} a point.` : "",
    p.first ? `${p.first} is the Wolf on the first hole.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
