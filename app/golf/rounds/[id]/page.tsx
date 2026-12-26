import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate, golfRead, type Course, type SavedRound } from "../../lib/api";
import { shotYards, type Spot } from "../../lib/geo";
import { signedIn } from "../../lib/me";
import { getPin } from "../../lib/pin";
import { CREDITS, GREENIE, hasGreenie, TEAM_NAMES, nassauOf, scoreLabel, type Team } from "../../lib/points";
import { money, settleDots, settleWolf } from "../../lib/settle";
import { roundShotStats } from "../../lib/skill";
import Scoreboard from "../../Scoreboard";
import RoundVisibility from "./RoundVisibility";
import ShareButton from "./ShareButton";
import ShotMap, { type ShotMapHole, type ShotTrack } from "./ShotMap";
import { SEAT_COLORS } from "../../GpsPanel";
import styles from "../../golf.module.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getRound(id: string) {
  if (!UUID.test(id)) return null;
  const round = await golfRead<SavedRound | null>("golf_round", { p_id: id, p_pin: await getPin() }, null, 0);
  return round?.players?.length && round.holes?.length ? round : null;
}

const standings = (round: SavedRound) => [...round.players].sort((a, b) => b.points - a.points || a.strokes - b.strokes);

function winnerText(round: SavedRound) {
  if (round.format === "points") {
    const tp = round.teamPoints ?? { black: 0, white: 0 };
    if (tp.black === tp.white) return { who: "Black Belt & White Belt", verb: "tie." };
    return { who: TEAM_NAMES[tp.black > tp.white ? "black" : "white"], verb: "wins." };
  }
  const ranked = standings(round);
  const top = ranked[0].points;
  return { who: ranked.filter((p) => p.points === top).map((p) => p.name).join(" & "), verb: "wins." };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const round = await getRound((await params).id);
  if (!round) return { title: "Round not found" };
  const game = round.format === "points" ? "Dots" : "Wolf";
  const { who, verb } = winnerText(round);
  const title = `${who} ${verb === "tie." ? "tie" : "wins"} ${game} at ${round.course.name}`;
  const score =
    round.format === "points" && round.teamPoints
      ? `Black Belt ${round.teamPoints.black} dots, White Belt ${round.teamPoints.white} dots`
      : round.players.map((p) => `${p.name} ${p.points}`).join(", ");
  const description = `${formatDate(round.playedOn)} · ${score}. Scored with Golf Buddy by AI Real Solutions.`;
  return { title, description, robots: { index: false }, openGraph: { title, description, siteName: "Golf Buddy by AI Real Solutions" } };
}

function TeamTag({ team }: { team: Team | null }) {
  if (!team) return null;
  return <span className={`${styles.teamTag} ${team === "black" ? styles.teamBlack : styles.teamWhite}`}>{TEAM_NAMES[team]}</span>;
}

export default async function RoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const round = await getRound(id);
  if (!round) notFound();

  const isPoints = round.format === "points";
  const scramble = isPoints && Boolean(round.settings?.rules?.scramble);
  // Captain's choice: show one column per team (its first player carries the team score).
  const holeColumns = scramble
    ? (["black", "white"] as Team[]).flatMap((t) => {
        const p = round.players.find((x) => x.team === t);
        return p ? [{ ...p, name: TEAM_NAMES[t] }] : [];
      })
    : round.players;
  const ranked = standings(round);
  const { who, verb } = winnerText(round);
  const name = (seat: number | null | undefined) =>
    seat === null || seat === undefined ? "" : (round.players.find((p) => p.seat === seat)?.name ?? "");
  const resultLabel = { win: "W", loss: "L", tie: "T" } as const;
  const bet = Number(round.settings?.rules?.betPerPoint ?? round.settings?.betPerPoint ?? 0);
  const nassau = nassauOf(round.settings?.rules);
  const bySeat = [...round.players].sort((a, b) => a.seat - b.seat);
  const dots = isPoints
    ? settleDots(
        bySeat.map((p) => p.team ?? "black"),
        round.holes.map((h) => ({ number: h.number, teamPoints: h.extras?.teamPoints ?? { black: 0, white: 0 } })),
        nassau,
        bet,
      )
    : null;
  // Bets are the group's own business.
  const hasMoney = round.mine !== false && (isPoints ? bet > 0 || nassau.front > 0 || nassau.back > 0 || nassau.total > 0 : bet > 0);
  const shotStats = scramble ? roundShotStats(round.holes, bySeat.map((p) => p.seat)) : [];
  const shotsTracked = shotStats.some((s) => s.used > 0);
  const topShots = Math.max(0, ...shotStats.map((s) => s.used));

  // Greenies and sandies by player. Older captain's choice rounds kept sand saves by team, so they have no names.
  const credited = isPoints && round.holes.some((h) => h.extras?.byPlayer);
  const creditCount = (seat: number, key: (typeof CREDITS)[number]["key"]) => round.holes.filter((h) => h.extras?.[key]?.includes(seat)).length;

  // GPS: where shots were hit from, measured against the course map. Captain's choice tracks each
  // team's ball (extras.shots + shotSpots); regular rounds track each player's own ball (seatSpots).
  const spotted = (l: unknown) => Array.isArray(l) && l.some(Boolean);
  const hasSpots =
    isPoints &&
    round.holes.some((h) => Object.values(h.extras?.shotSpots ?? {}).some(spotted) || (h.extras?.seatSpots ?? []).some(spotted));
  const courseHoles = hasSpots
    ? ((await golfRead<Course[]>("golf_courses", { p_pin: await getPin() }, [], 300)).find((c) => c.id === round.course.id)?.holes ?? [])
    : [];
  const greenOf = (n: number) => (courseHoles.find((x) => x.number === n)?.green ?? null) as Spot | null;
  const drives: { seat: number; yds: number; hole: number }[] = [];
  const mapHoles: ShotMapHole[] = [];
  const addDrive = (h: { par: number; number: number }, spots: (Spot | null)[], seat: number | null | undefined) => {
    const yds = shotYards(spots, greenOf(h.number))[0];
    if (h.par >= 4 && yds !== null && yds >= 30 && yds <= 450 && seat !== null && seat !== undefined) drives.push({ seat, yds, hole: h.number });
  };
  if (hasSpots) {
    for (const h of round.holes) {
      const tracks: ShotTrack[] = [];
      for (const team of ["black", "white"] as Team[]) {
        const spots = (h.extras?.shotSpots?.[team] ?? []) as (Spot | null)[];
        if (!spotted(spots)) continue;
        const who = h.extras?.shots?.[team] ?? [];
        tracks.push({
          name: TEAM_NAMES[team],
          color: team === "black" ? "#111827" : "#ffffff",
          spots,
          who: spots.map((_, k) => (who[k] === null || who[k] === undefined ? "" : name(who[k]))),
        });
        addDrive(h, spots, who[0]);
      }
      (h.extras?.seatSpots ?? []).forEach((list, seat) => {
        const spots = (list ?? []) as (Spot | null)[];
        if (!spotted(spots)) return;
        tracks.push({ name: name(seat), color: SEAT_COLORS[seat % SEAT_COLORS.length], spots, who: spots.map(() => name(seat)) });
        addDrive(h, spots, seat);
      });
      const c = courseHoles.find((x) => x.number === h.number);
      if (tracks.length) mapHoles.push({ number: h.number, par: h.par, tee: (c?.tee ?? null) as Spot | null, green: greenOf(h.number), tracks });
    }
  }
  const longest = drives.sort((a, b) => b.yds - a.yds)[0];
  const payoutBySeat = new Map<number, number>();
  if (hasMoney) {
    const amounts = dots ? dots.perPlayer : settleWolf(bySeat.map((p) => p.points), bet);
    bySeat.forEach((p, i) => payoutBySeat.set(p.seat, amounts[i]));
  }

  return (
    <div className={styles.wrap}>
      <section className={styles.hero}>
        <p className="eyebrow">
          {round.group ? `${round.group} · ` : ""}
          {isPoints ? (scramble ? "Dots · Captain's choice" : "Dots") : "Wolf"} · {round.course.name} · {formatDate(round.playedOn)}
        </p>
        <h1>
          {who} <span>{verb}</span>
        </h1>
        <div className={styles.actions}>
          <ShareButton />
          {round.mine === false ? (
            <a className="button button-secondary" href="/golf?about=1">
              What is Golf Buddy?
            </a>
          ) : (
            <a className="button button-secondary" href={isPoints ? "/golf/points" : "/golf/wolf"}>
              Start a new round
            </a>
          )}
        </div>
        {round.mine && (await signedIn()) && <RoundVisibility id={round.id} initial={Boolean(round.public)} />}
      </section>

      {isPoints && round.teamPoints && (
        <div className={styles.teamScore} style={{ maxWidth: 520 }}>
          {(["black", "white"] as Team[]).map((team) => (
            <div key={team} className={team === "black" ? styles.teamBlack : styles.teamWhite}>
              <small>{TEAM_NAMES[team]} dots</small>
              <strong>{round.teamPoints![team]}</strong>
            </div>
          ))}
        </div>
      )}

      <Scoreboard
        holes={round.holes}
        rows={(isPoints ? holeColumns : ranked).map((p) => ({ key: p.seat, name: p.name, strokes: round.holes.map((h) => h.strokes[p.seat]) }))}
      />

      {dots && (
        <section className={styles.card}>
          <h2>Front, back and total</h2>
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
        </section>
      )}

      <section className={styles.card}>
        <h2>{isPoints ? "Players" : "Final standings"}</h2>
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                {!isPoints && <th>#</th>}
                <th>Player</th>
                {isPoints && <th>Team</th>}
                {!isPoints && <th className={styles.num}>Points</th>}
                <th className={styles.num}>Strokes</th>
                {isPoints && <th className={styles.num}>Result</th>}
                {hasMoney && <th className={styles.num}>{isPoints ? "Owes / wins" : `$${bet}/pt`}</th>}
                {credited && <th className={styles.num}>{GREENIE}</th>}
                {credited &&
                  CREDITS.map((c) => (
                    <th key={c.key} className={styles.num}>
                      {c.label}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {(isPoints ? round.players : ranked).map((p, i) => (
                <tr
                  key={p.seat}
                  className={(isPoints ? p.result === "win" : p.points === ranked[0].points) ? styles.winnerRow : undefined}
                >
                  {!isPoints && <td>{i + 1}</td>}
                  <td>{p.name}</td>
                  {isPoints && (
                    <td>
                      <TeamTag team={p.team} />
                    </td>
                  )}
                  {!isPoints && <td className={styles.num}>{p.points}</td>}
                  <td className={styles.num}>{p.strokes}</td>
                  {isPoints && <td className={styles.num}>{p.result ? resultLabel[p.result] : ""}</td>}
                  {hasMoney && <td className={styles.num}>{money(payoutBySeat.get(p.seat) ?? 0)}</td>}
                  {credited && <td className={styles.num}>{round.holes.filter((h) => hasGreenie(h.par) && h.extras?.closest === p.seat).length}</td>}
                  {credited &&
                    CREDITS.map((c) => (
                      <td key={c.key} className={styles.num}>
                        {creditCount(p.seat, c.key)}
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {round.submittedBy && <p className={styles.muted}>Scorekeeper: {round.submittedBy}</p>}
      </section>

      {shotsTracked && (
        <section className={styles.card}>
          <h2>Shots used</h2>
          <p className={styles.muted}>
            Captain&apos;s choice: whose ball the team played, shot by shot.{" "}
            <strong>
              Most shots used: {shotStats.filter((s) => s.used === topShots).map((s) => name(s.seat)).join(" & ")} ({topShots})
            </strong>
            {longest && (
              <>
                {" "}
                · <strong>Longest drive: {name(longest.seat)}, {longest.yds} yds</strong> (hole {longest.hole})
              </>
            )}
          </p>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Team</th>
                  <th className={styles.num}>Shots used</th>
                  <th className={styles.num}>Tee shots</th>
                  <th className={styles.num}>Holed</th>
                </tr>
              </thead>
              <tbody>
                {[...shotStats].sort((a, b) => b.used - a.used).map((s) => (
                  <tr key={s.seat} className={s.used === topShots ? styles.winnerRow : undefined}>
                    <td>{name(s.seat)}</td>
                    <td>
                      <TeamTag team={round.players.find((p) => p.seat === s.seat)?.team ?? null} />
                    </td>
                    <td className={styles.num}>{s.used}</td>
                    <td className={styles.num}>{s.tee}</td>
                    <td className={styles.num}>{s.holed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {mapHoles.length > 0 && (
        <section className={styles.card}>
          <h2>Shot map</h2>
          {longest && !shotsTracked && (
            <p className={styles.muted}>
              <strong>Longest drive: {name(longest.seat)}, {longest.yds} yds</strong> (hole {longest.hole})
            </p>
          )}
          <ShotMap holes={mapHoles} />
        </section>
      )}

      <section className={styles.card}>
        <h2>Hole by hole</h2>
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Hole</th>
                <th>{isPoints ? "Result" : "Wolf"}</th>
                {holeColumns.map((p) => (
                  <th key={p.seat} className={styles.num}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {round.holes.map((h) => {
                const ex = h.extras ?? {};
                return (
                  <tr key={h.number}>
                    <td>
                      <strong>{h.number}</strong>
                      <br />
                      <small className={styles.muted}>Par {h.par}</small>
                    </td>
                    <td>
                      {isPoints ? (
                        <>
                          {ex.bestBall ? `${TEAM_NAMES[ex.bestBall]} best ball` : "Best ball tied"}
                          <br />
                          <small className={styles.muted}>
                            Dots: B {ex.teamPoints?.black ?? 0} · W {ex.teamPoints?.white ?? 0}
                          </small>
                        </>
                      ) : (
                        <>
                          🐺 {name(h.wolfSeat)}
                          <br />
                          <small className={styles.muted}>{h.loneWolf ? "Lone Wolf" : `w/ ${name(h.partnerSeat)}`}</small>
                        </>
                      )}
                      {h.comment && <div className={styles.comment}>“{h.comment}”</div>}
                    </td>
                    {holeColumns.map((p) => {
                      const s = h.strokes[p.seat];
                      const label = isPoints ? scoreLabel(h.par, s) : null;
                      // Captain's choice has one column per team, so name the player who got each credit.
                      const credits = !isPoints
                        ? []
                        : !ex.byPlayer
                          ? [ex.sandSaves?.includes(p.seat) && "Sand"]
                          : CREDITS.map((c) => {
                              const seats = ex[c.key] ?? [];
                              if (!scramble) return seats.includes(p.seat) && c.label;
                              const who = seats.filter((seat) => round.players.find((x) => x.seat === seat)?.team === p.team);
                              return who.length > 0 && `${c.label}: ${who.map(name).join(", ")}`;
                            });
                      const closest = round.players.find((x) => x.seat === ex.closest);
                      const greenie = !isPoints
                        ? false
                        : ex.byPlayer && scramble
                          ? closest?.team === p.team && closest && `${GREENIE}: ${closest.name}`
                          : ex.closest === p.seat && (hasGreenie(h.par) ? GREENIE : "Closest"); // older rounds had it on every hole
                      const notes = [label, ...credits, greenie].filter(Boolean);
                      const shots = scramble && p.team ? (ex.shots?.[p.team] ?? []) : [];
                      const yds = scramble && p.team ? shotYards((ex.shotSpots?.[p.team] ?? []) as (Spot | null)[], greenOf(h.number)) : [];
                      const ownYds = !scramble && isPoints ? shotYards((ex.seatSpots?.[p.seat] ?? []) as (Spot | null)[], greenOf(h.number)) : [];
                      const shotLine = shots.some((x) => x !== null && x !== undefined)
                        ? shots
                            .map((x, k) => `${x === null || x === undefined ? "–" : name(x).split(" ")[0]}${yds[k] ? ` ${yds[k]}y` : ""}`)
                            .join(" → ")
                        : "";
                      return (
                        <td key={p.seat} className={styles.num}>
                          {s}
                          {!isPoints && h.points[p.seat] > 0 && <span className={styles.pts}>+{h.points[p.seat]}</span>}
                          {notes.length > 0 && (
                            <small className={styles.muted} style={{ display: "block", whiteSpace: "normal" }}>
                              {notes.join(" · ")}
                            </small>
                          )}
                          {shotLine && (
                            <small className={styles.muted} style={{ display: "block", whiteSpace: "normal" }}>
                              {shotLine}
                            </small>
                          )}
                          {ownYds.some((y) => y !== null) && (
                            <small className={styles.muted} style={{ display: "block", whiteSpace: "normal" }}>
                              {ownYds.map((y) => (y === null ? "–" : `${y}y`)).join(" · ")}
                            </small>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
