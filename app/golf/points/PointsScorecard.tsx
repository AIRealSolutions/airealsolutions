"use client";

import { useEffect, useMemo, useState } from "react";
import type { Course, GolfSettings } from "../lib/api";
import { money, settleDots } from "../lib/settle";
import PostRound from "../PostRound";
import PlayerPicker from "../PlayerPicker";
import {
  nassauOf,
  TEAM_NAMES,
  TEAMS,
  isPointsHoleComplete,
  teamsWaiting,
  pointsTotals,
  scoreLabel,
  scorePointsHole,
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
  type ShotLog,
} from "../lib/skill";
import { shotYards, type Spot, type SpotLog } from "../lib/geo";
import { useGps } from "../lib/useGps";
import type { MapShot } from "../HoleMap";
import GpsPanel, { SEAT_COLORS } from "../GpsPanel";
import { useBroadcast } from "../BroadcastPanel";
import { dotsHoleCall, dotsStandings, startFacts, type DotsCtx } from "../lib/broadcast";
import styles from "../golf.module.css";

type HoleEntry = {
  strokes: (number | null)[];
  sandSaves: boolean[];
  closest: number | null;
  comment: string;
  shots?: ShotLog; // captain's choice: whose ball the team used, shot by shot
  spots?: SpotLog; // GPS: where each of those shots was hit from
  seatSpots?: (Spot | null)[][]; // GPS, regular rounds: each player's own shots, by seat
};
type RoundBet = { front: number; back: number; total: number; perDot: number };
type DotRules = GolfSettings["games"]["points"]["rules"];
const DOT_FIELDS: [keyof DotRules, string][] = [
  ["bestBall", "Best ball (per hole)"],
  ["birdie", "Birdie"],
  ["eagleBonus", "Extra for eagle or better"],
  ["sandSave", "Sand save"],
  ["closest", "Closest to the hole"],
];
type Draft = {
  scramble?: boolean; // captain's choice: one team score per hole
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

function TeamTag({ team }: { team: Team }) {
  return <span className={`${styles.teamTag} ${team === "black" ? styles.teamBlack : styles.teamWhite}`}>{TEAM_NAMES[team]}</span>;
}

export default function PointsScorecard({
  courses,
  settings,
  roster,
  stats = [],
  pin = "",
}: {
  courses: Course[];
  settings: GolfSettings;
  roster: string[];
  stats?: PlayerStat[];
  pin?: string;
}) {
  const skills = useMemo(() => buildSkills(stats), [stats]);
  const panelRules = settings.games.points.rules;
  const [draft, setDraft] = useState<Draft>(() => newDraft(courses[0]?.id ?? null));
  // Dot values: from the control panel unless changed for this round on the setup screen.
  const rules = useMemo(() => ({ ...panelRules, ...draft.rules }), [panelRules, draft.rules]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setDraft(JSON.parse(saved) as Draft);
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {}
  }, [draft, loaded]);

  const course = courses.find((c) => c.id === draft.courseId) ?? null;
  const { players: names, teams } = draft;
  const captains: Record<Team, number> = { black: teams.indexOf("black"), white: teams.indexOf("white") };
  const n = names.length;
  const holeInputs: PointsHoleInput[] = useMemo(
    () => draft.holes.map((h, i) => ({ ...h, par: course?.holes[i]?.par ?? 4, teams })),
    [draft.holes, teams, course],
  );
  const running = useMemo(() => pointsTotals(holeInputs, n, rules), [holeInputs, n, rules]);
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  // Broadcast mode: the booth works from the same numbers the scorecard shows.
  const dotsCtx = (): DotsCtx => ({
    names,
    teams,
    course: course ?? { name: "", holes: [] },
    holes: holeInputs.map((h, idx) => ({ ...h, comment: draft.holes[idx]?.comment ?? "" })),
    rules,
    scramble: draft.scramble,
  });
  const broadcast = useBroadcast({
    format: "points",
    roundKey: `points|${draft.playedOn}|${draft.courseId}|${names.join(",")}`,
    courseName: course?.name ?? "the course",
    players: names,
    pin,
    holeCount: course?.holes.length ?? 0,
    startFacts: () => startFacts({ format: "points", course: course?.name ?? "", names, teams }),
    holeCall: (idx) => (course && draft.phase !== "setup" ? dotsHoleCall(dotsCtx(), idx) : null),
    finalStandings: () => dotsStandings(dotsCtx()),
  });
  const goTo = (patch: Partial<Draft>) => {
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
    setDraft((d) => ({ ...d, holes: d.holes.map((h, i) => (i === index ? { ...h, ...patch } : h)) }));

  // GPS: live position while turned on (rangefinder + shot marking).
  const gps = useGps();
  const [marking, setMarking] = useState<string | null>(null);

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
        const next = { ...h, strokes: h.strokes.map((v, j) => (j === cap ? placed.strokes : v)), spots: { ...h.spots, [team]: placed.spots } };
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
        const next = { ...h, strokes: h.strokes.map((v, j) => (j === seat ? placed.strokes : v)), seatSpots };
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
        holes: course.holes.map(() => ({
          strokes: cleaned.map(() => null),
          sandSaves: cleaned.map(() => false),
          closest: null,
          comment: "",
        })),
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
        <button type="button" className="button button-secondary" onClick={() => setDraft(newDraft(courses[0].id))}>
          Start over
        </button>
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
                  closest: h.closest,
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
                comment: draft.holes[i].comment.trim(),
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
          <PostRound
            pinRequired={settings.pinRequired}
            defaultPin={pin}
            draftKey={STORAGE_KEY}
            buildPayload={buildPayload}
            onBack={() => update({ phase: "play" })}
          />
        </section>
        {broadcast.panel}
      </div>
    );
  }

  /* ---------- Hole by hole ---------- */
  const i = draft.current;
  const hole = course.holes[i];
  const entry = draft.holes[i];
  const outcome = scorePointsHole(holeInputs[i], rules);
  const setStroke = (seat: number, delta: number) => {
    const current = entry.strokes[seat] ?? hole.par;
    const next = entry.strokes[seat] === null ? hole.par : Math.min(15, Math.max(1, current + delta));
    updateHole(i, { strokes: entry.strokes.map((s, j) => (j === seat ? next : s)) });
  };
  const yards = [hole.yardsWhite && `${hole.yardsWhite} white`, hole.yardsBlue && `${hole.yardsBlue} blue`].filter(Boolean).join(" · ");
  // Captain's choice keeps the team score on the first player of each team.
  const rowSeats = draft.scramble ? TEAMS.map((t) => captains[t]) : names.map((_, seat) => seat);
  const rowName = (seat: number) => (draft.scramble ? TEAM_NAMES[teams[seat]] : names[seat]);

  return (
    <div className={styles.scorecard}>
      <section className={styles.card}>
        {teamScore}
        <div className={styles.holeHead} style={{ marginTop: 16 }}>
          <h2>Hole {hole.number}</h2>
          <span className={styles.holeMeta}>
            Par {hole.par}
            {hole.handicap ? ` · HCP ${hole.handicap}` : ""}
          </span>
        </div>
        {yards && <p className={styles.holeMeta}>{yards}</p>}
        {!outcome && (
          <p className={styles.waiting} role="status">
            {teamsWaiting(holeInputs[i]).map((t) => TEAM_NAMES[t]).join(" and ")} still{" "}
            {teamsWaiting(holeInputs[i]).length > 1 ? "need" : "needs"} a score.{" "}
            {draft.scramble
              ? "Enter one team score per hole."
              : "One score per team is enough; players who picked up can stay blank."}{" "}
            Tap + or − to enter one (the first tap sets par).
          </p>
        )}

        <GpsPanel
          gps={gps}
          tee={hole.tee}
          green={hole.green}
          hint="Yards to the green, and mark where each shot is hit from."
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
        {draft.scramble && <span className={styles.wolfBadge}>Captain&apos;s choice: one score per team</span>}
        {rowSeats.map((seat) => {
          const name = rowName(seat);
          const s = entry.strokes[seat];
          const label = s ? scoreLabel(hole.par, s) : null;
          return (
            <div className={styles.strokeRow} key={seat}>
              <div>
                <strong>{name}</strong>
                <small>
                  {!draft.scramble && <TeamTag team={teams[seat]} />}
                  {label && <span className={styles.birdie}>{label}</span>}
                </small>
                <button
                  type="button"
                  className={`${styles.chip} ${styles.chipSmall} ${entry.sandSaves[seat] ? styles.chipOn : ""}`}
                  aria-pressed={entry.sandSaves[seat]}
                  onClick={() => updateHole(i, { sandSaves: entry.sandSaves.map((v, j) => (j === seat ? !v : v)) })}
                >
                  Sand save
                </button>
                {!draft.scramble && gps.on && (
                  <PlayerShots
                    spots={seatSpotsFor(entry, seat)}
                    green={hole.green}
                    par={hole.par}
                    busy={marking !== null}
                    working={marking === `seat${seat}`}
                    onMark={() => void markPlayerShot(i, seat)}
                  />
                )}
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
          );
        })}

        {draft.scramble &&
          TEAMS.map((team) => {
            const list = shotsFor(entry, team);
            const spots = spotsFor(entry, team);
            const dist = shotYards(spots, hole.green);
            const members = names.map((_, seat) => seat).filter((seat) => teams[seat] === team);
            if (!gps.on && (!list.length || members.length < 2)) return null;
            const open = spots.findIndex((x) => !x);
            const nextShot = (open >= 0 ? open : list.length) + 1;
            const setShot = (k: number, seat: number) =>
              updateHole(i, {
                shots: { ...entry.shots, [team]: list.map((v, j) => (j === k ? (v === seat ? null : seat) : v)) },
              });
            return (
              <fieldset key={team} className={styles.shotBox}>
                <legend>
                  <TeamTag team={team} /> {members.length > 1 ? "Whose shot did you use?" : "Shots"}
                </legend>
                {gps.on && (
                  <p style={{ margin: "4px 0 8px" }}>
                    <button
                      type="button"
                      className={styles.markButton}
                      disabled={marking !== null}
                      onClick={() => void markShot(i, team)}
                    >
                      {marking === team ? "Getting GPS…" : `📍 Shot ${nextShot} from here`}
                    </button>
                  </p>
                )}
                {list.map((picked, k) => (
                  <div className={styles.shotRow} key={k}>
                    <span>
                      {shotLabel(k, list.length, hole.par)}
                      {dist[k] !== null ? (
                        <small className={styles.spotOn} style={{ display: "block" }}>
                          {dist[k]} yds
                        </small>
                      ) : spots[k] ? (
                        <small className={styles.spotOn} style={{ display: "block" }}>
                          📍
                        </small>
                      ) : null}
                    </span>
                    <div className={styles.chips} style={{ margin: 0 }}>
                      {members.map((seat) => (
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
                    </div>
                  </div>
                ))}
              </fieldset>
            );
          })}

        <p className={styles.holeMeta} style={{ marginTop: 14, marginBottom: 6 }}>
          Closest to the hole
        </p>
        <div className={styles.chips}>
          {rowSeats.map((seat) => (
            <button
              type="button"
              key={seat}
              className={`${styles.chip} ${entry.closest === seat ? styles.chipOn : ""}`}
              onClick={() => updateHole(i, { closest: entry.closest === seat ? null : seat })}
            >
              {rowName(seat)}
            </button>
          ))}
        </div>

        <label className={styles.field}>
          <span>Comment on this hole</span>
          <textarea
            className={styles.textarea}
            maxLength={500}
            placeholder="Chip-in, lost ball, trash talk…"
            value={entry.comment}
            onChange={(e) => updateHole(i, { comment: e.target.value })}
          />
        </label>

        <p className={styles.holeMeta}>
          {outcome
            ? `${outcome.bestBall ? `${TEAM_NAMES[outcome.bestBall]} wins best ball.` : "Best ball tied."} Dots this hole: Black Belt ${outcome.teamPoints.black}, White Belt ${outcome.teamPoints.white}.`
            : "Dots for this hole show here once every score is in."}
        </p>

        <div className={styles.holeNav}>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => (i === 0 ? update({ phase: "setup" }) : goTo({ current: i - 1 }))}
          >
            {i === 0 ? "Setup" : "← Prev"}
          </button>
          {i < course.holes.length - 1 ? (
            <button type="button" className={`button ${styles.greenButton}`} onClick={() => goTo({ current: i + 1 })}>
              Next hole →
            </button>
          ) : (
            <button type="button" className={`button ${styles.greenButton}`} onClick={() => goTo({ phase: "review" })}>
              Finish round
            </button>
          )}
        </div>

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
              if (confirm("Throw away this scorecard?")) setDraft(newDraft(courses[0].id));
            }}
          >
            Discard
          </button>
        </p>
      </section>
      {broadcast.panel}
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
