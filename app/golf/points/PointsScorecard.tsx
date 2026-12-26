"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Course, GolfSettings } from "../lib/api";
import { money, settleDots } from "../lib/settle";
import PostRound from "../PostRound";
import PlayerPicker from "../PlayerPicker";
import {
  CREDITS,
  GREENIE,
  hasGreenie,
  creditsOf,
  nassauOf,
  TEAM_NAMES,
  TEAMS,
  isPointsHoleComplete,
  teamsWaiting,
  pointsTotals,
  scoreLabel,
  scoreWord,
  scorePointsHole,
  type CreditKey,
  type PointsHoleInput,
  type Team,
} from "../lib/points";
import {
  balanceTeams,
  buildSkills,
  keyOf,
  ratingFor,
  roundShotStats,
  shotLabel,
  teamStrength,
  type PlayerStat,
} from "../lib/skill";
import {
  blankEntry,
  closestClash,
  closestOf,
  closeTeamCard,
  commentOf,
  foldHole,
  mergeCard,
  otherTeam,
  putSide,
  saveTeamHole,
  sideOf,
  startTeamCard,
  type HoleEntry,
  type Split,
  type TeamCardSetup,
} from "../lib/teamcard";
import { useTeamSync } from "./useTeamSync";
import SplitPanel, { SyncLine } from "./SplitPanel";
import { shotYards, type Spot } from "../lib/geo";
import { useGps } from "../lib/useGps";
import type { MapShot } from "../HoleMap";
import GpsPanel, { SEAT_COLORS } from "../GpsPanel";
import { useBroadcast } from "../BroadcastPanel";
import { dotsHoleCall, dotsStandings, startFacts, type DotsCtx } from "../lib/broadcast";
import { dayTurn, pickSponsor, type Sponsor } from "../lib/sponsors";
import HoleSponsor from "../HoleSponsor";
import styles from "../golf.module.css";

type RoundBet = { front: number; back: number; total: number; perDot: number };
type DotRules = GolfSettings["games"]["points"]["rules"];
const DOT_FIELDS: [keyof DotRules, string][] = [
  ["bestBall", "Best ball (per hole)"],
  ["birdie", "Birdie"],
  ["eagleBonus", "Extra for eagle or better"],
  ["sandSave", "Sandy (sand save)"],
  ["closest", "Greenie (closest on par 3s)"],
];
type Draft = {
  scramble?: boolean; // captain's choice: one team score per hole
  trackShots?: boolean; // captain's choice: also record whose shot the team used
  bet?: RoundBet;
  rules?: Partial<DotRules>;
  phase: "setup" | "play" | "review";
  courseId: number | null;
  playedOn: string;
  players: string[];
  teams: Team[];
  submittedBy: string;
  holes: HoleEntry[];
  current: number;
  split?: Split; // each team keeps its own score on its own phone
};

const STORAGE_KEY = "golfbuddy.points.draft.v1";
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const newDraft = (courseId: number | null): Draft => ({
  phase: "setup",
  courseId,
  playedOn: today(),
  players: ["", "", "", ""],
  teams: ["black", "white", "black", "white"],
  submittedBy: "",
  holes: [],
  current: 0,
});

/** The other team's phone: the round is already set up, and only their side is entered here. */
const guestDraft = (code: string, setup: TeamCardSetup, holes: number): Draft => ({
  phase: "play",
  courseId: setup.courseId,
  playedOn: setup.playedOn,
  players: setup.players,
  teams: setup.teams,
  scramble: setup.scramble,
  rules: setup.rules,
  bet: setup.bet,
  submittedBy: "",
  holes: Array.from({ length: holes }, () => blankEntry(setup.players.length)),
  current: 0,
  split: { code, mine: otherTeam(setup.hostTeam), sent: {} },
});

function TeamTag({ team }: { team: Team }) {
  return <span className={`${styles.teamTag} ${team === "black" ? styles.teamBlack : styles.teamWhite}`}>{TEAM_NAMES[team]}</span>;
}

export default function PointsScorecard({
  courses,
  settings,
  roster,
  sponsors = [],
  stats = [],
  pin = "",
  guest,
}: {
  courses: Course[];
  settings: GolfSettings;
  roster: string[];
  sponsors?: Sponsor[];
  stats?: PlayerStat[];
  pin?: string;
  guest?: { code: string; setup: TeamCardSetup };
}) {
  const storageKey = guest ? `golfbuddy.team.${guest.code}.v1` : STORAGE_KEY;
  const skills = useMemo(() => buildSkills(stats), [stats]);
  const panelRules = settings.games.points.rules;
  const [draft, setDraft] = useState<Draft>(() =>
    guest
      ? guestDraft(guest.code, guest.setup, courses.find((c) => c.id === guest.setup.courseId)?.holes.length ?? 0)
      : newDraft(courses[0]?.id ?? null),
  );
  // Dot values: from the control panel unless changed for this round on the setup screen.
  const rules = useMemo(() => ({ ...panelRules, ...draft.rules }), [panelRules, draft.rules]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setDraft(JSON.parse(saved) as Draft);
    } catch {}
    setLoaded(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {}
  }, [draft, loaded]);

  const course = courses.find((c) => c.id === draft.courseId) ?? null;
  const { players: names, teams } = draft;
  const captains: Record<Team, number> = { black: teams.indexOf("black"), white: teams.indexOf("white") };
  const n = names.length;
  const holeInputs: PointsHoleInput[] = useMemo(
    () => draft.holes.map((h, i) => ({ ...h, closest: closestOf(h), par: course?.holes[i]?.par ?? 4, teams })),
    [draft.holes, teams, course],
  );
  const running = useMemo(() => pointsTotals(holeInputs, n, rules), [holeInputs, n, rules]);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  // Broadcast mode: the booth works from the same numbers the scorecard shows.
  const dotsCtx = (): DotsCtx => ({
    names,
    teams,
    course: course ?? { name: "", holes: [] },
    holes: holeInputs.map((h, idx) => ({ ...h, comment: draft.holes[idx] ? commentOf(draft.holes[idx]) : "" })),
    rules,
    scramble: draft.scramble,
  });
  const broadcast = useBroadcast({
    format: "points",
    roundKey: `${guest ? "guest" : "points"}|${draft.playedOn}|${draft.courseId}|${names.join(",")}`,
    courseName: course?.name ?? "the course",
    players: names,
    pin,
    holeCount: course?.holes.length ?? 0,
    courseId: draft.courseId,
    playedOn: draft.playedOn,
    startFacts: () => startFacts({ format: "points", course: course?.name ?? "", names, teams }),
    holeCall: (idx) => (course && draft.phase !== "setup" ? dotsHoleCall(dotsCtx(), idx) : null),
    finalStandings: () => dotsStandings(dotsCtx()),
  });
  // Split scoring: this phone keeps one team (`mine`); the other side arrives from the other phone.
  const split = draft.split ?? null;
  const patchSplit = (code: string, change: (d: Draft, split: Split) => Partial<Draft> | null) =>
    setDraft((d) => {
      const patch = d.split?.code === code ? change(d, d.split) : null;
      return patch ? { ...d, ...patch } : d;
    });
  const sync = useTeamSync({
    split: loaded ? split : null,
    holes: draft.holes,
    teams,
    pin,
    onSaved: (code, hole, text) => patchSplit(code, (_, sp) => ({ split: { ...sp, sent: { ...sp.sent, [hole]: text } } })),
    onCard: (code, card) =>
      patchSplit(code, (d, sp) => {
        const merged = mergeCard(d.holes, d.teams, sp, card);
        return merged && { holes: merged.holes, split: { ...sp, sent: merged.sent } };
      }),
  });
  const startSplit = async (mine: Team) => {
    if (!course) return;
    const theirs = otherTeam(mine);
    const code = await startTeamCard(pin, {
      courseId: course.id,
      playedOn: draft.playedOn,
      players: names,
      teams,
      scramble: Boolean(draft.scramble),
      rules,
      bet: draft.bet ?? { ...nassauOf(rules), perDot: settings.betPerPoint },
      hostTeam: mine,
    });
    // Holes already on this card: hand the other team its side, keep mine (and the comments) here.
    const blank = JSON.stringify(sideOf(blankEntry(n), theirs, teams));
    const seeds = draft.holes.map((h) => ({ ...sideOf(h, theirs, teams), comment: "", done: false }));
    for (const [hole, side] of seeds.entries()) {
      if (JSON.stringify(side) !== blank) await saveTeamHole(pin, code, theirs, hole, side);
    }
    setDraft((d) => ({
      ...d,
      split: { code, mine, sent: {} },
      holes: d.holes.map((h, k) => putSide(putSide(h, { ...sideOf(h, mine, d.teams), done: false }, mine, d.teams, true), seeds[k], theirs, d.teams, false)),
    }));
  };
  const closeCard = async () => {
    if (split) await closeTeamCard(pin, split.code);
  };
  const stopSplit = () => {
    closeCard().catch(() => {}); // the other phone may keep a stale card if this fails; this phone has what it needs
    setDraft((d) => ({ ...d, split: undefined, holes: d.holes.map(foldHole) }));
  };

  // On one phone a hole goes on air when you leave it. With two phones it waits until both have left it.
  const aired = useRef<{ code: string; holes: Map<number, string> } | null>(null);
  useEffect(() => {
    if (!loaded || guest || !split) return;
    const first = aired.current?.code !== split.code;
    if (first) aired.current = { code: split.code, holes: new Map() };
    const seen = aired.current!.holes;
    draft.holes.forEach((h, idx) => {
      if (!h.done || !h.other?.done || !isPointsHoleComplete(holeInputs[idx])) return;
      const now = JSON.stringify([h.strokes, h.sandSaves, closestOf(h), commentOf(h)]);
      if (seen.get(idx) === now) return;
      seen.set(idx, now);
      if (!first) broadcast.holeDone(idx);
    });
  }, [loaded, draft.holes, split?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (patch: Partial<Draft>) => {
    if (draft.phase === "play" && split) {
      const left = draft.current;
      return setDraft((d) => ({ ...d, ...patch, holes: d.holes.map((h, k) => (k === left ? { ...h, done: true } : h)) }));
    }
    if (draft.phase === "play") broadcast.holeDone(draft.current);
    update(patch);
  };
  // Captain's choice: one pick per team stroke (trimmed if the score went down).
  const shotsFor = (h: HoleEntry, team: Team) => {
    const count = h.strokes[captains[team]] ?? 0;
    const list = h.shots?.[team] ?? [];
    return Array.from({ length: count }, (_, k) => list[k] ?? null);
  };
  const spotsFor = (h: HoleEntry, team: Team): (Spot | null)[] => {
    const count = h.strokes[captains[team]] ?? 0;
    const list = h.spots?.[team] ?? [];
    return Array.from({ length: count }, (_, k) => list[k] ?? null);
  };
  const updateHole = (index: number, patch: Partial<HoleEntry>) =>
    setDraft((d) => ({ ...d, holes: d.holes.map((h, i) => (i === index ? { ...h, ...patch, done: false } : h)) }));

  // GPS: live position while turned on (rangefinder + shot marking).
  const gps = useGps();
  const [marking, setMarking] = useState<string | null>(null);
  const [commentHole, setCommentHole] = useState<number | null>(null); // the hole whose comment box is open

  /** Regular rounds: where each player's own shots were hit from (one list per seat). */
  const seatSpotsFor = (h: HoleEntry, seat: number): (Spot | null)[] => {
    const count = h.strokes[seat] ?? 0;
    const list = h.seatSpots?.[seat] ?? [];
    return Array.from({ length: count }, (_, k) => list[k] ?? null);
  };

  /** Puts a GPS spot at shot k (or the next unmarked shot, adding a stroke when all are marked). */
  const placeSpot = (list: (Spot | null)[] | undefined, count: number, spot: Spot, k?: number) => {
    const spots = Array.from({ length: Math.max(count, list?.length ?? 0) }, (_, j) => list?.[j] ?? null);
    const open = spots.slice(0, count).findIndex((x) => !x);
    const at = k ?? (open >= 0 ? open : count);
    spots[at] = spot;
    return { spots, strokes: at >= count ? Math.min(15, at + 1) : count };
  };

  const withFix = async (key: string, apply: (spot: Spot) => void) => {
    setMarking(key);
    try {
      apply((await gps.read()).spot);
    } catch (e) {
      gps.setError(e instanceof Error ? e.message : "Could not get a GPS fix.");
    } finally {
      setMarking(null);
    }
  };

  /** Captain's choice: marks where the team's next shot is hit from. */
  const markShot = (index: number, team: Team, k?: number) =>
    withFix(team, (spot) =>
      setDraft((d) => {
        const h = d.holes[index];
        const cap = d.teams.indexOf(team);
        const placed = placeSpot(h.spots?.[team], h.strokes[cap] ?? 0, spot, k);
        const next = { ...h, strokes: h.strokes.map((v, j) => (j === cap ? placed.strokes : v)), spots: { ...h.spots, [team]: placed.spots }, done: false };
        return { ...d, holes: d.holes.map((x, j) => (j === index ? next : x)) };
      }),
    );

  /** Regular rounds: marks where one player's next shot is hit from. */
  const markPlayerShot = (index: number, seat: number) =>
    withFix(`seat${seat}`, (spot) =>
      setDraft((d) => {
        const h = d.holes[index];
        const placed = placeSpot(h.seatSpots?.[seat], h.strokes[seat] ?? 0, spot);
        const seatSpots = d.players.map((_, j) => (j === seat ? placed.spots : (h.seatSpots?.[j] ?? [])));
        const next = { ...h, strokes: h.strokes.map((v, j) => (j === seat ? placed.strokes : v)), seatSpots, done: false };
        return { ...d, holes: d.holes.map((x, j) => (j === index ? next : x)) };
      }),
    );

  if (!loaded) return <section className={styles.card} aria-busy="true" style={{ minHeight: 320 }} />;

  if (!courses.length) {
    return (
      <section className={styles.card}>
        <h2>Courses are unavailable</h2>
        <p className={styles.muted}>The course list could not be loaded. Please try again in a minute.</p>
      </section>
    );
  }

  // Today's bet: starts from the control panel, can be changed for this round only.
  const defaults = nassauOf(rules);
  const roundBet: RoundBet = draft.bet ?? { ...defaults, perDot: settings.betPerPoint };
  const nassau = { front: roundBet.front, back: roundBet.back, total: roundBet.total };
  const bet = roundBet.perDot;
  const setBet = (key: keyof RoundBet, value: string) =>
    update({ bet: { ...roundBet, [key]: Math.max(0, Math.min(1000, Number(value) || 0)) } });
  const hasMoney = bet > 0 || nassau.front > 0 || nassau.back > 0 || nassau.total > 0;
  const scoredHoles = holeInputs.flatMap((h, idx) => {
    const o = scorePointsHole(h, rules);
    return o ? [{ number: course?.holes[idx]?.number ?? idx + 1, teamPoints: o.teamPoints }] : [];
  });
  const dots = settleDots(teams, scoredHoles, nassau, bet);
  const segmentLine = dots.segments
    .filter((seg) => seg.key !== "total")
    .map((seg) => `${seg.label} ${seg.black}–${seg.white}`)
    .join(" · ");

  const teamScore = (
    <>
      <div className={styles.teamScore} aria-live="polite">
        {TEAMS.map((team) => (
          <div key={team} className={team === "black" ? styles.teamBlack : styles.teamWhite}>
            <small>{TEAM_NAMES[team]} dots</small>
            <strong>{running.team[team]}</strong>
          </div>
        ))}
      </div>
      {segmentLine && (
        <p className={styles.holeMeta} style={{ marginTop: -6 }}>
          {segmentLine}
        </p>
      )}
    </>
  );

  /* ---------- Setup ---------- */
  if (draft.phase === "setup") {
    const shuffle = () => {
      const order = names.map((_, i) => i).sort(() => Math.random() - 0.5);
      const next = [...teams];
      order.forEach((seat, k) => (next[seat] = k % 2 === 0 ? "black" : "white"));
      update({ teams: next });
    };
    const ratings = names.map((name) => ratingFor(skills, name));
    const strength = teamStrength(ratings, teams);
    const hasHistory = names.some((name) => name.trim() && skills.has(keyOf(name)));
    const balance = () => update({ teams: balanceTeams(ratings) });
    const start = () => {
      const cleaned = names.map((p) => p.trim());
      if (!course) return setError("Pick a course.");
      if (cleaned.some((p) => !p)) return setError("Enter a name for every player, or remove the empty spot.");
      if (new Set(cleaned.map((p) => p.toLowerCase())).size !== cleaned.length)
        return setError("Each player needs a different name.");
      if (!teams.includes("black") || !teams.includes("white")) return setError("Each team needs at least one player.");
      setError(null);
      update({
        players: cleaned,
        phase: "play",
        current: 0,
        holes: course.holes.map(() => blankEntry(cleaned.length)),
        split: undefined,
      });
    };
    return (
      <div className={styles.scorecard}>
        <section className={styles.card}>
          <p className="eyebrow">New Dots round</p>
          <h2>Pick the teams</h2>
          {error && <p className={styles.error}>{error}</p>}
          <label className={styles.field}>
            <span>Course</span>
            <select className={styles.select} value={draft.courseId ?? ""} onChange={(e) => update({ courseId: Number(e.target.value) })}>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.city ? ` · ${c.city}, ${c.state ?? ""}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Date played</span>
            <input className={styles.input} type="date" value={draft.playedOn} onChange={(e) => update({ playedOn: e.target.value })} />
          </label>
          <div className={styles.field}>
            <span>Players and teams (2 to 8). Tap the team to switch.</span>
            {names.map((name, i) => (
              <div className={styles.playerRow} key={i}>
                <PlayerPicker
                  label={`Player ${i + 1}`}
                  value={name}
                  roster={roster}
                  taken={names.filter((_, j) => j !== i)}
                  onChange={(value) => update({ players: names.map((p, j) => (j === i ? value : p)) })}
                />
                <button
                  type="button"
                  className={`${styles.teamToggle} ${teams[i] === "black" ? styles.teamBlack : styles.teamWhite}`}
                  aria-label={`${name || `Player ${i + 1}`} is on ${TEAM_NAMES[teams[i]]}. Switch team.`}
                  onClick={() => update({ teams: teams.map((t, j) => (j === i ? (t === "black" ? "white" : "black") : t)) })}
                >
                  {TEAM_NAMES[teams[i]]}
                </button>
                {n > 2 && (
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Remove player ${i + 1}`}
                    onClick={() => update({ players: names.filter((_, j) => j !== i), teams: teams.filter((_, j) => j !== i) })}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <p style={{ display: "flex", gap: 16, margin: 0 }}>
              {n < 8 && (
                <button
                  type="button"
                  className={styles.textButton}
                  onClick={() => update({ players: [...names, ""], teams: [...teams, n % 2 === 0 ? "black" : "white"] })}
                >
                  + Add a player
                </button>
              )}
              <button type="button" className={styles.textButton} onClick={shuffle}>
                Shuffle teams
              </button>
              <button type="button" className={styles.textButton} onClick={balance}>
                Balance by skill
              </button>
            </p>
          </div>
          <div className={styles.skillBox} aria-live="polite">
            <div className={styles.skillChips}>
              {names.map((name, i) => {
                const skill = name.trim() ? skills.get(keyOf(name)) : undefined;
                if (!name.trim()) return null;
                return (
                  <span key={i} className={styles.skillChip} title={skill?.basis ?? "New player: uses the group average"}>
                    <strong>{name.trim()}</strong> {skill && !skill.provisional ? `${skill.tier} · ${skill.rating}` : `new · ${ratings[i]}`}
                  </span>
                );
              })}
            </div>
            <small className={styles.muted}>
              Team skill (lower is better): {TEAM_NAMES.black} {strength.black} · {TEAM_NAMES.white} {strength.white}
              {Math.abs(strength.black - strength.white) <= 1 ? " · Even match" : ""}.
              {hasHistory
                ? " From handicaps, scores and captain's choice shots used."
                : " Ratings fill in as rounds are posted and players get handicaps in the control panel."}
            </small>
          </div>
          <label className={styles.checkRow}>
            <input type="checkbox" checked={Boolean(draft.scramble)} onChange={(e) => update({ scramble: e.target.checked })} />
            <span>Captain&apos;s choice (one team score per hole)</span>
          </label>
          {draft.scramble && (
            <label className={styles.checkRow}>
              <input type="checkbox" checked={Boolean(draft.trackShots)} onChange={(e) => update({ trackShots: e.target.checked })} />
              <span>Track who made each shot (optional, for player stats)</span>
            </label>
          )}
          <details className={styles.rulesBox}>
            <summary>Dot values for this round</summary>
            {DOT_FIELDS.map(([key, label]) => (
              <label className={styles.ruleRow} key={key}>
                <span>{label}</span>
                <input
                  className={styles.input}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={99}
                  value={rules[key]}
                  onChange={(e) =>
                    update({ rules: { ...draft.rules, [key]: Math.max(0, Math.min(99, Number(e.target.value) || 0)) } as Partial<DotRules> })
                  }
                />
              </label>
            ))}
            <small className={styles.muted}>Starts from the control panel. Changes here only apply to this round.</small>
          </details>
          <fieldset className={styles.betBox}>
            <legend>Today's bet ($ per player)</legend>
            <div className={styles.betGrid}>
              {(
                [
                  ["front", "Front 9"],
                  ["back", "Back 9"],
                  ["total", "Total"],
                  ["perDot", "Per dot"],
                ] as [keyof RoundBet, string][]
              ).map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  <input
                    className={styles.input}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={1000}
                    value={roundBet[key]}
                    onChange={(e) => setBet(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <small className={styles.muted}>Losing team pays each segment per player; winners split it. Ties push. Use 0 for no money.</small>
          </fieldset>
          <label className={styles.field}>
            <span>Your name (optional, shown as scorekeeper)</span>
            <input className={styles.input} value={draft.submittedBy} maxLength={60} onChange={(e) => update({ submittedBy: e.target.value })} />
          </label>
          <button type="button" className={`button ${styles.greenButton}`} onClick={start}>
            Tee off
          </button>
        </section>
      </div>
    );
  }

  if (!course) {
    return (
      <section className={styles.card}>
        <h2>That course is no longer available</h2>
        {!guest && (
          <button type="button" className="button button-secondary" onClick={() => setDraft(newDraft(courses[0].id))}>
            Start over
          </button>
        )}
      </section>
    );
  }

  /* ---------- Review & submit ---------- */
  if (draft.phase === "review") {
    const completed = holeInputs.map((h, i) => ({ h, i })).filter(({ h }) => isPointsHoleComplete(h));
    const buildPayload = () =>
      completed.length
        ? {
            format: "points",
            courseId: course.id,
            playedOn: draft.playedOn,
            submittedBy: draft.submittedBy,
            settings: {
              format: "points",
              rules: {
                ...rules,
                nassauFront: nassau.front,
                nassauBack: nassau.back,
                nassauTotal: nassau.total,
                betPerPoint: bet,
                scramble: draft.scramble ? 1 : 0,
              },
              betPerPoint: bet,
            },
            players: names,
            teams,
            holes: completed.map(({ h, i }) => {
              const outcome = scorePointsHole(h, rules)!;
              return {
                number: course.holes[i].number,
                par: course.holes[i].par,
                strokes: draft.scramble ? h.strokes.map((_, seat) => h.strokes[captains[teams[seat]]]) : h.strokes,
                points: outcome.points,
                extras: {
                  sandSaves: h.sandSaves.flatMap((on, seat) => (on ? [seat] : [])),
                  byPlayer: true,
                  closest: hasGreenie(h.par) ? h.closest : null,
                  bestBall: outcome.bestBall,
                  teamPoints: outcome.teamPoints,
                  ...(draft.scramble ? { shots: { black: shotsFor(draft.holes[i], "black"), white: shotsFor(draft.holes[i], "white") } } : {}),
                  ...(!draft.scramble && names.some((_, seat) => seatSpotsFor(draft.holes[i], seat).some(Boolean))
                    ? { seatSpots: names.map((_, seat) => seatSpotsFor(draft.holes[i], seat)) }
                    : {}),
                  ...(draft.scramble && TEAMS.some((t) => spotsFor(draft.holes[i], t).some(Boolean))
                    ? { shotSpots: { black: spotsFor(draft.holes[i], "black"), white: spotsFor(draft.holes[i], "white") } }
                    : {}),
                },
                comment: commentOf(draft.holes[i]),
              };
            }),
          }
        : "Finish at least one hole before posting the round.";
    return (
      <div className={styles.scorecard}>
        <section className={styles.card}>
          <p className="eyebrow">Review</p>
          <h2>{course.name}</h2>
          <p className={styles.muted}>
            {completed.length} of {course.holes.length} holes complete. Unfinished holes are left off.
          </p>
          {teamScore}
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th></th>
                  <th className={styles.num}>Black</th>
                  <th className={styles.num}>White</th>
                  <th>Winner</th>
                  {hasMoney && <th className={styles.num}>Bet</th>}
                </tr>
              </thead>
              <tbody>
                {dots.segments.map((seg) => (
                  <tr key={seg.key}>
                    <td>
                      <strong>{seg.label}</strong>
                    </td>
                    <td className={styles.num}>{seg.black}</td>
                    <td className={styles.num}>{seg.white}</td>
                    <td>{seg.winner ? <TeamTag team={seg.winner} /> : "Push"}</td>
                    {hasMoney && <td className={styles.num}>{seg.amount ? `$${seg.amount}` : ""}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.tableScroll} style={{ marginTop: 12 }}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Team</th>
                  <th className={styles.num}>Strokes</th>
                  {hasMoney && <th className={styles.num}>Owes / wins</th>}
                  <th className={styles.num}>{GREENIE}</th>
                  {CREDITS.map((c) => (
                    <th key={c.key} className={styles.num}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {names.map((name, i) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>
                      <TeamTag team={teams[i]} />
                    </td>
                    <td className={styles.num}>
                      {completed.reduce((sum, { h }) => sum + (h.strokes[draft.scramble ? captains[teams[i]] : i] ?? 0), 0)}
                    </td>
                    {hasMoney && <td className={styles.num}>{money(dots.perPlayer[i])}</td>}
                    <td className={styles.num}>{completed.filter(({ h }) => hasGreenie(h.par) && h.closest === i).length}</td>
                    {CREDITS.map((c) => (
                      <td key={c.key} className={styles.num}>
                        {completed.filter(({ h }) => h[c.key]?.[i]).length}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {draft.scramble && (
            <ShotsTable
              names={names}
              teams={teams}
              stats={roundShotStats(
                completed.map(({ i }) => ({ extras: { shots: { black: shotsFor(draft.holes[i], "black"), white: shotsFor(draft.holes[i], "white") } } })),
                names.map((_, seat) => seat),
              )}
            />
          )}
          {split && <SyncLine sync={sync} guest={Boolean(guest)} />}
          {guest ? (
            <>
              <p className={styles.muted}>Your side is done. {TEAM_NAMES[guest.setup.hostTeam]}&apos;s scorekeeper posts the round for both teams.</p>
              <button type="button" className="button button-secondary" onClick={() => update({ phase: "play" })}>
                Back to the card
              </button>
            </>
          ) : (
            <PostRound
              pinRequired={settings.pinRequired}
              defaultPin={pin}
              draftKey={STORAGE_KEY}
              buildPayload={buildPayload}
              onBack={() => update({ phase: "play" })}
              onPosted={closeCard}
            />
          )}
        </section>
        {!guest && broadcast.panel}
      </div>
    );
  }

  /* ---------- Hole by hole ---------- */
  const i = draft.current;
  const hole = course.holes[i];
  const entry = draft.holes[i];
  const outcome = scorePointsHole(holeInputs[i], rules);
  const commentOpen = commentHole === i;
  const turn = dayTurn(draft.playedOn);
  const holeSponsor = pickSponsor(sponsors, "card", course.id, hole.number, turn);
  // Par 3s also have closest to the pin: a different sponsor from the hole's when there is one.
  const pinSponsor = hasGreenie(hole.par)
    ? (pickSponsor(sponsors.filter((s) => s.id !== holeSponsor?.id), "pin", course.id, hole.number, turn) ?? pickSponsor(sponsors, "pin", course.id, hole.number, turn))
    : null;
  const seenKey = `${draft.playedOn}|${course.id}|${names.join(",")}|${hole.number}`;
  // Rounds already under way with shots picked keep tracking until it is turned off.
  const tracking = Boolean(draft.scramble) && (draft.trackShots ?? draft.holes.some((h) => TEAMS.some((t) => h.shots?.[t]?.some((x) => typeof x === "number"))));
  const setStroke = (seat: number, delta: number) => {
    const current = entry.strokes[seat] ?? hole.par;
    const next = entry.strokes[seat] === null ? hole.par : Math.min(15, Math.max(1, current + delta));
    updateHole(i, { strokes: entry.strokes.map((s, j) => (j === seat ? next : s)) });
  };
  const yards = [hole.yardsWhite && `${hole.yardsWhite} white`, hole.yardsBlue && `${hole.yardsBlue} blue`].filter(Boolean).join(" · ");
  // Captain's choice keeps the team score on the first player of each team.
  // With split scoring only my own team can be changed here.
  const myTeams = split ? [split.mine] : TEAMS;
  const rowSeats = draft.scramble ? myTeams.map((t) => captains[t]) : names.map((_, seat) => seat).filter((seat) => myTeams.includes(teams[seat]));
  const rowName = (seat: number) => (draft.scramble ? TEAM_NAMES[teams[seat]] : names[seat]);
  // Captain's choice is one ball, so each credit goes to one player per team. Regular rounds credit everyone who did it.
  const toggleCredit = (key: CreditKey, seat: number) => {
    const list = names.map((_, j) => entry[key]?.[j] ?? false);
    updateHole(i, { [key]: list.map((v, j) => (j === seat ? !v : draft.scramble && teams[j] === teams[seat] ? false : v)) });
  };
  const theirs = split ? otherTeam(split.mine) : null;
  const theirSeats = theirs ? (draft.scramble ? [captains[theirs]] : names.map((_, seat) => seat).filter((seat) => teams[seat] === theirs)) : [];

  // The other phone's credits, as they claimed them (the greenie shows even while both teams claim it).
  const theirCredits = theirs
    ? creditsOf({ ...holeInputs[i], closest: entry.other?.closest ?? null }, names)
        .map((c) => ({ ...c, who: c.who.filter((nm) => teams[names.indexOf(nm)] === theirs) }))
        .filter((c) => c.who.length)
    : [];

  /** Captain's choice extras: whose shot the team used (when tracking) and GPS marks (when GPS is on). */
  const teamShots = (team: Team, members: number[]) => {
    if (!tracking && !gps.on) return null;
    const list = shotsFor(entry, team);
    const spots = spotsFor(entry, team);
    const dist = shotYards(spots, hole.green);
    const open = spots.findIndex((x) => !x);
    const setShot = (k: number, seat: number) =>
      updateHole(i, { shots: { ...entry.shots, [team]: list.map((v, j) => (j === k ? (v === seat ? null : seat) : v)) } });
    return (
      <div className={styles.shotList} role="group" aria-label={`Shots, ${TEAM_NAMES[team]}`}>
        {tracking && <small className={styles.muted}>{list.length ? "Who made each shot?" : "Enter the score, then tap who made each shot."}</small>}
        {gps.on && (
          <p style={{ margin: "4px 0 8px" }}>
            <button type="button" className={styles.markButton} disabled={marking !== null} onClick={() => void markShot(i, team)}>
              {marking === team ? "Getting GPS…" : `📍 Shot ${(open >= 0 ? open : list.length) + 1} from here`}
            </button>
          </p>
        )}
        {list.map((picked, k) =>
          tracking || spots[k] ? (
            <div className={styles.shotRow} key={k}>
              <span>{shotLabel(k, list.length, hole.par)}</span>
              <div className={styles.chips} style={{ margin: 0, alignItems: "center" }}>
                {tracking &&
                  members.map((seat) => (
                    <button
                      type="button"
                      key={seat}
                      aria-pressed={picked === seat}
                      className={`${styles.chip} ${styles.chipSmall} ${picked === seat ? styles.chipOn : ""}`}
                      onClick={() => setShot(k, seat)}
                    >
                      {names[seat]}
                    </button>
                  ))}
                {spots[k] && <small className={styles.spotOn}>{dist[k] !== null ? `${dist[k]} yds` : "📍"}</small>}
              </div>
            </div>
          ) : null,
        )}
      </div>
    );
  };

  return (
    <div className={styles.scorecard}>
      <section className={styles.card}>
        {teamScore}
        <div className={styles.holeHead} style={{ marginTop: 16 }}>
          <h2>Hole {hole.number}</h2>
          <span className={styles.holeMeta}>
            Par {hole.par}
            {hole.handicap ? ` · HCP ${hole.handicap}` : ""}
            {yards ? ` · ${yards}` : ""}
          </span>
        </div>
        <HoleSponsor
          sponsor={holeSponsor}
          spot="card"
          label={`Hole ${hole.number} is brought to you by`}
          courseId={course.id}
          seenKey={seenKey}
        />
        {split && <SyncLine sync={sync} guest={Boolean(guest)} />}
        {(gps.on || gps.error) && (
          <GpsPanel
            gps={gps}
            tee={hole.tee}
            green={hole.green}
            shots={
              draft.scramble
                ? TEAMS.flatMap((team) => {
                    const picks = shotsFor(entry, team);
                    return spotsFor(entry, team).flatMap((spot, k): MapShot[] =>
                      spot
                        ? [
                            {
                              spot,
                              label: picks[k] !== null && picks[k] !== undefined ? names[picks[k]!].slice(0, 1).toUpperCase() : String(k + 1),
                              color: team === "black" ? "#111827" : "#ffffff",
                            },
                          ]
                        : [],
                    );
                  })
                : names.flatMap((nm, seat) =>
                    seatSpotsFor(entry, seat).flatMap((spot): MapShot[] =>
                      spot ? [{ spot, label: nm.slice(0, 1).toUpperCase(), color: SEAT_COLORS[seat % SEAT_COLORS.length] }] : [],
                    ),
                  )
            }
          />
        )}

        {/* Always shown: the score (which reveals a birdie), the greenie on par 3s, and the sandy. */}
        {rowSeats.map((seat) => {
          const name = rowName(seat);
          const s = entry.strokes[seat];
          const word = scoreWord(hole.par, s);
          const team = teams[seat];
          const members = names.map((_, j) => j).filter((j) => teams[j] === team);
          const credits = [
            ...(hasGreenie(hole.par)
              ? [{ label: GREENIE, on: (j: number) => entry.closest === j, tap: (j: number) => updateHole(i, { closest: entry.closest === j ? null : j }) }]
              : []),
            ...CREDITS.map((c) => ({ label: c.label, on: (j: number) => Boolean(entry[c.key]?.[j]), tap: (j: number) => toggleCredit(c.key, j) })),
          ];
          return (
            <div className={styles.scoreBox} key={seat}>
              <div className={styles.scoreTop}>
                <div>
                  <strong>{name}</strong>
                  <small>
                    {!draft.scramble && <TeamTag team={team} />} <span className={scoreLabel(hole.par, s) ? styles.scoreGood : undefined}>{word}</span>
                  </small>
                </div>
                <div className={styles.stepper}>
                  <button type="button" aria-label={`One less stroke for ${name}`} onClick={() => setStroke(seat, -1)}>
                    −
                  </button>
                  <output aria-label={`${name} strokes`}>{s ?? "–"}</output>
                  <button type="button" aria-label={`One more stroke for ${name}`} onClick={() => setStroke(seat, 1)}>
                    +
                  </button>
                </div>
              </div>
              {draft.scramble ? (
                credits.map((c) => (
                  <div className={styles.creditRow} key={c.label} role="group" aria-label={`${c.label}, ${TEAM_NAMES[team]}`}>
                    <span>{c.label}</span>
                    {members.map((j) => (
                      <button type="button" key={j} aria-pressed={c.on(j)} className={`${styles.chip} ${c.on(j) ? styles.chipOn : ""}`} onClick={() => c.tap(j)}>
                        {names[j]}
                      </button>
                    ))}
                  </div>
                ))
              ) : (
                <div className={styles.creditRow}>
                  {credits.map((c) => (
                    <button
                      type="button"
                      key={c.label}
                      aria-pressed={c.on(seat)}
                      aria-label={`${c.label} for ${name}`}
                      className={`${styles.chip} ${c.on(seat) ? styles.chipOn : ""}`}
                      onClick={() => c.tap(seat)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
              {draft.scramble ? (
                teamShots(team, members)
              ) : gps.on ? (
                <PlayerShots
                  spots={seatSpotsFor(entry, seat)}
                  green={hole.green}
                  par={hole.par}
                  busy={marking !== null}
                  working={marking === `seat${seat}`}
                  onMark={() => void markPlayerShot(i, seat)}
                />
              ) : null}
            </div>
          );
        })}
        <HoleSponsor sponsor={pinSponsor} spot="pin" label="Closest to the pin, presented by" courseId={course.id} seenKey={seenKey} />

        {theirs && (
          <div className={styles.shotBox}>
            <p style={{ margin: 0 }}>
              <TeamTag team={theirs} /> <small className={styles.muted}>{entry.other?.done ? "Done with this hole" : "Entered on their phone"}</small>
            </p>
            <p style={{ margin: "6px 0 0" }}>{theirSeats.map((seat) => `${rowName(seat)} ${entry.strokes[seat] ?? "–"}`).join(" · ")}</p>
            {theirCredits.map((c) => (
              <p key={c.label} style={{ margin: "2px 0 0" }}>
                <strong>{c.label}:</strong> {c.who.join(", ")}
              </p>
            ))}
            {entry.other?.comment && <p className={styles.comment}>“{entry.other.comment}”</p>}
          </div>
        )}

        {hasGreenie(hole.par) && closestClash(entry) && (
          <p className={styles.waiting} role="status">
            Both teams claimed the greenie, so nobody gets the dot. One team needs to tap theirs off.
          </p>
        )}

        <p className={styles.holeMeta} style={{ marginTop: 12 }} aria-live="polite">
          {outcome
            ? `${outcome.bestBall ? `${TEAM_NAMES[outcome.bestBall]} wins best ball.` : "Best ball tied."} Dots this hole: Black Belt ${outcome.teamPoints.black}, White Belt ${outcome.teamPoints.white}.`
            : `Tap + to start at par.${draft.scramble ? "" : " Anyone who picked up can stay blank."}`}
        </p>

        <div className={styles.holeNav}>
          <button
            type="button"
            className="button button-secondary"
            disabled={i === 0 && Boolean(split)}
            onClick={() => (i === 0 ? update({ phase: "setup" }) : goTo({ current: i - 1 }))}
          >
            {i === 0 && !split ? "Setup" : "← Prev"}
          </button>
          {i < course.holes.length - 1 ? (
            <button type="button" className={`button ${styles.greenButton}`} onClick={() => goTo({ current: i + 1 })}>
              Next hole →
            </button>
          ) : (
            <button type="button" className={`button ${styles.greenButton}`} onClick={() => goTo({ phase: "review" })}>
              {guest ? "Finish our side" : "Finish round"}
            </button>
          )}
        </div>

        <div className={styles.extras} role="group" aria-label="Extras">
          <button type="button" aria-expanded={commentOpen} className={`${styles.chip} ${styles.chipSmall}`} onClick={() => setCommentHole(commentOpen ? null : i)}>
            💬 {entry.comment ? "Comment added" : "Comment"}
          </button>
          {draft.scramble && (
            <button type="button" aria-pressed={tracking} className={`${styles.chip} ${styles.chipSmall} ${tracking ? styles.chipOn : ""}`} onClick={() => update({ trackShots: !tracking })}>
              👤 Track shots
            </button>
          )}
          <button
            type="button"
            aria-pressed={gps.on}
            className={`${styles.chip} ${styles.chipSmall} ${gps.on ? styles.chipOn : ""}`}
            onClick={() => {
              gps.setError(null);
              gps.setOn(!gps.on);
            }}
          >
            📍 GPS
          </button>
        </div>
        {commentOpen && (
          <label className={styles.field} style={{ marginTop: 10 }}>
            <span>Comment on this hole</span>
            <textarea
              className={styles.textarea}
              maxLength={500}
              placeholder="Chip-in, lost ball, trash talk…"
              value={entry.comment}
              onChange={(e) => updateHole(i, { comment: e.target.value })}
            />
          </label>
        )}

        <div className={styles.dots} aria-label="Jump to hole">
          {course.holes.map((h, idx) => (
            <button
              type="button"
              key={h.number}
              className={`${styles.dot} ${isPointsHoleComplete(holeInputs[idx]) ? styles.dotDone : ""} ${idx === i ? styles.dotCurrent : ""}`}
              onClick={() => goTo({ current: idx })}
            >
              {h.number}
            </button>
          ))}
        </div>
      </section>

      {!guest && <SplitPanel split={split} onStart={startSplit} onStop={stopSplit} />}

      {!guest && (
      <section className={styles.card}>
        <p style={{ margin: 0 }}>
          <button type="button" className={styles.textButton} onClick={() => goTo({ phase: "review" })}>
            Review and post the round
          </button>
          {" · "}
          <button
            type="button"
            className={styles.textButton}
            onClick={() => {
              if (!confirm("Throw away this scorecard?")) return;
              closeCard().catch(() => {});
              setDraft(newDraft(courses[0].id));
            }}
          >
            Discard
          </button>
        </p>
      </section>
      )}
      {!guest && broadcast.panel}
    </div>
  );
}

/** Captain's choice: how many of each player's shots the team used. */
function ShotsTable({ names, teams, stats }: { names: string[]; teams: Team[]; stats: ReturnType<typeof roundShotStats> }) {
  if (!stats.some((s) => s.used)) return null;
  const top = Math.max(...stats.map((s) => s.used));
  return (
    <div className={styles.tableScroll} style={{ marginTop: 12 }}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Shots used</th>
            <th>Team</th>
            <th className={styles.num}>Shots</th>
            <th className={styles.num}>Tee</th>
            <th className={styles.num}>Holed</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.seat} className={s.used === top ? styles.winnerRow : undefined}>
              <td>{names[s.seat]}</td>
              <td>
                <TeamTag team={teams[s.seat]} />
              </td>
              <td className={styles.num}>{s.used}</td>
              <td className={styles.num}>{s.tee}</td>
              <td className={styles.num}>{s.holed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Regular rounds with GPS on: "Shot N from here" for one player, and their shot distances so far. */
function PlayerShots({
  spots,
  green,
  par,
  busy,
  working,
  onMark,
}: {
  spots: (Spot | null)[];
  green?: Spot | null;
  par: number;
  busy: boolean;
  working: boolean;
  onMark: () => void;
}) {
  const yds = shotYards(spots, green);
  const open = spots.findIndex((x) => !x);
  const next = (open >= 0 ? open : spots.length) + 1;
  return (
    <span style={{ display: "block", marginTop: 6 }}>
      <button type="button" className={styles.markButton} style={{ padding: "3px 10px" }} disabled={busy} onClick={onMark}>
        {working ? "Getting GPS…" : `📍 Shot ${next}`}
      </button>
      {spots.some(Boolean) && (
        <small className={styles.spotOn} style={{ display: "block", whiteSpace: "normal" }}>
          {yds.map((y, k) => `${k === 0 && par >= 4 ? "Drive " : ""}${y ?? (spots[k] ? "📍" : "–")}`).join(" · ")}
          {yds.some((y) => y !== null) ? " yds" : ""}
        </small>
      )}
    </span>
  );
}
