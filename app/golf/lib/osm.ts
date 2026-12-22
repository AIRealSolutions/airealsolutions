// Matches OpenStreetMap "golf=hole" lines to a course's card. Clubs with 27 or 36 holes have several
// "hole 1"s close together, so each nine is matched as a whole: the lengths should fit the card's
// yardages, the pars should agree, and each tee should be near the previous green.
import { yardsBetween, type Spot } from "./geo";

export type OsmWay = { tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] };
export type CardHole = {
  number: number;
  par: number;
  yardsWhite: number | null;
  yardsBlue: number | null;
  yardsBlack: number | null;
};
export type HolePins = { tee: Spot; green: Spot };

type Candidate = HolePins & { ref: number; par: number | null; yards: number };

const SKIP = 250; // cost of leaving a hole unmatched
const WRONG_PAR = 150;
const MAX_WALK = 300; // cap, so one long cart ride doesn't outweigh the card

function toCandidate(way: OsmWay): Candidate | null {
  const ref = Number(way.tags?.ref);
  const g = way.geometry ?? [];
  if (!Number.isInteger(ref) || ref < 1 || g.length < 2) return null;
  const spots = g.map((p): Spot => [p.lat, p.lon]);
  const yards = spots.slice(1).reduce((sum, s, i) => sum + (yardsBetween(spots[i], s) ?? 0), 0);
  return { ref, par: Number(way.tags?.par) || null, yards, tee: spots[0], green: spots[spots.length - 1] };
}

/** Yards the mapped length falls outside the card's shortest-to-longest tees. */
function lengthMiss(hole: CardHole, yards: number) {
  const card = [hole.yardsWhite, hole.yardsBlue, hole.yardsBlack].filter((y): y is number => y !== null && y > 0);
  if (!card.length) return 0;
  return Math.max(Math.min(...card) - yards, yards - Math.max(...card), 0);
}

/** Best run through one nine. Holes that fit nothing are left out. */
function matchNine(holes: CardHole[], all: Candidate[]): { pins: Map<number, HolePins>; cost: number } {
  type Path = { cost: number; last: Candidate | null; picks: Map<number, HolePins> };
  let paths: Path[] = [{ cost: 0, last: null, picks: new Map() }];
  for (const hole of holes) {
    const options = all.filter((c) => c.ref === hole.number);
    const next: Path[] = [];
    // Skipping keeps the best path so far; its last green is forgotten because a hole is missing.
    const best = paths.reduce((a, b) => (b.cost < a.cost ? b : a));
    next.push({ cost: best.cost + SKIP, last: null, picks: best.picks });
    for (const c of options) {
      const own = lengthMiss(hole, c.yards) + (c.par !== null && c.par !== hole.par ? WRONG_PAR : 0);
      const via = paths
        .map((p) => ({ p, cost: p.cost + (p.last ? Math.min(yardsBetween(p.last.green, c.tee) ?? 0, MAX_WALK) : 0) }))
        .reduce((a, b) => (b.cost < a.cost ? b : a));
      next.push({ cost: via.cost + own, last: c, picks: new Map(via.p.picks).set(hole.number, { tee: c.tee, green: c.green }) });
    }
    paths = next;
  }
  const best = paths.reduce((a, b) => (b.cost < a.cost ? b : a));
  return { pins: best.picks, cost: best.cost };
}

/** Tee and green pins by hole number for every hole that could be matched. */
export function matchOsmHoles(holes: CardHole[], ways: OsmWay[]): Map<number, HolePins> {
  const candidates = ways.map(toCandidate).filter((c): c is Candidate => c !== null);
  const sorted = [...holes].sort((a, b) => a.number - b.number);
  const result = new Map<number, HolePins>();
  for (const nine of [sorted.filter((h) => h.number <= 9), sorted.filter((h) => h.number > 9)]) {
    if (!nine.length) continue;
    const asNumbered = matchNine(nine, candidates);
    let best = asNumbered;
    if (nine[0].number > 9) {
      // Clubs with several nines number each one 1 to 9, so the back nine is also tried as holes 1 to 9.
      const taken = new Set([...result.values()]);
      const free = candidates.filter((c) => ![...taken].some((t) => t.tee === c.tee && t.green === c.green));
      const shifted = matchNine(nine, free.map((c) => ({ ...c, ref: c.ref + 9 })));
      if (shifted.cost < asNumbered.cost) best = shifted;
    }
    best.pins.forEach((pins, number) => result.set(number, pins));
  }
  return result;
}
