// Turns a scorecard reading into courses to save: one 18-hole course, or combinations of nines
// (27-hole clubs). Client-safe, no secrets.

export type CardTee = { name: string; rating: number; slope: number; totalYards: number };
export type CardHole = { number: number; par: number; handicap: number; yards: { tee: string; yards: number }[] };
export type CardSection = { name: string; holes: CardHole[] };
export type CardReading = { courseName: string; city: string; state: string; tees: CardTee[]; sections: CardSection[]; notes: string };

export type Slot = "white" | "blue" | "black";
export const SLOTS: Slot[] = ["black", "blue", "white"];
export type TeeMap = Record<Slot, string>; // slot -> card tee name ("" = none)

export type SaveHole = { number: number; par: number; handicap: number | null; white: number | null; blue: number | null; black: number | null };
export type CourseDraft = { key: string; name: string; holes: SaveHole[]; handicapNote?: string };

const yardsFor = (h: CardHole, tee: string) => (tee ? h.yards.find((y) => y.tee === tee)?.yards || null : null);

/** Guess which card tees are black / blue / white: by color name first, then by length. */
export function guessTeeMap(tees: CardTee[]): TeeMap {
  const byName = (re: RegExp) => tees.find((t) => re.test(t.name))?.name ?? "";
  const map: TeeMap = { black: byName(/black|champ|tips|tour/i), blue: byName(/blue/i), white: byName(/white/i) };
  const free = [...tees]
    .filter((t) => !/red|ladies|forward|women/i.test(t.name) && !Object.values(map).includes(t.name))
    .sort((a, b) => b.totalYards - a.totalYards);
  for (const slot of SLOTS) if (!map[slot] && free.length) map[slot] = free.shift()!.name;
  return map;
}

/** The tee whose rating/slope is stored with the course: blue, else white, else black. */
export const ratingTee = (tees: CardTee[], map: TeeMap) =>
  tees.find((t) => t.name === (map.blue || map.white || map.black)) ?? null;

const toSave = (h: CardHole, number: number, handicap: number | null, map: TeeMap): SaveHole => ({
  number,
  par: h.par,
  handicap,
  white: yardsFor(h, map.white),
  blue: yardsFor(h, map.blue),
  black: yardsFor(h, map.black),
});

/** Rank a nine's handicaps 1..9 (lowest printed = 1). Null when any is missing. */
function nineRanks(holes: CardHole[]): number[] | null {
  if (holes.some((h) => !h.handicap)) return null;
  const order = holes.map((h, i) => ({ i, v: h.handicap })).sort((a, b) => a.v - b.v);
  const ranks = Array(holes.length).fill(0);
  order.forEach((o, r) => (ranks[o.i] = r + 1));
  return ranks;
}

/** An 18-hole card (front + back, numbered 1-18) as one course, handicaps as printed. */
export function eighteen(reading: CardReading, map: TeeMap): CourseDraft {
  const holes = reading.sections.flatMap((s) => s.holes).sort((a, b) => a.number - b.number);
  const renumber = holes.some((h, i) => h.number !== i + 1);
  return {
    key: "18",
    name: reading.courseName.trim(),
    holes: holes.map((h, i) => toSave(h, renumber ? i + 1 : h.number, h.handicap || null, map)),
  };
}

/**
 * Two nines played as 18. Handicaps: each nine is ranked 1-9; the first nine takes the odd
 * numbers (1, 3, … 17) and the second the even ones, the usual way 27-hole clubs allocate strokes.
 */
export function combo(reading: CardReading, a: CardSection, b: CardSection, map: TeeMap): CourseDraft {
  const ra = nineRanks(a.holes);
  const rb = nineRanks(b.holes);
  const holes = [
    ...a.holes.map((h, i) => toSave(h, i + 1, ra ? ra[i] * 2 - 1 : null, map)),
    ...b.holes.map((h, i) => toSave(h, i + 10, rb ? rb[i] * 2 : null, map)),
  ];
  return {
    key: `${a.name}|${b.name}`,
    name: `${reading.courseName.trim()} · ${a.name}/${b.name}`,
    holes,
    handicapNote: ra && rb ? undefined : "Some handicaps were missing on the card; fill them in before saving.",
  };
}

/** A single nine on its own. */
export function nine(reading: CardReading, s: CardSection, map: TeeMap): CourseDraft {
  return { key: `9|${s.name}`, name: `${reading.courseName.trim()} · ${s.name}`, holes: s.holes.map((h, i) => toSave(h, i + 1, h.handicap || null, map)) };
}

/** Default nine pairs for a 27-hole club: A/B, B/C, C/A. */
export function defaultPairs(sections: CardSection[]): [number, number][] {
  if (sections.length < 3) return sections.length === 2 ? [[0, 1]] : [];
  return sections.map((_, i) => [i, (i + 1) % sections.length] as [number, number]);
}

/** Problems to fix before saving (empty = ready). */
export function problems(c: CourseDraft): string[] {
  const out: string[] = [];
  if (!c.name.trim()) out.push("Course name is missing.");
  if (c.holes.length !== 9 && c.holes.length !== 18) out.push(`It has ${c.holes.length} holes; it needs 9 or 18.`);
  c.holes.forEach((h) => {
    if (!(h.par >= 3 && h.par <= 6)) out.push(`Hole ${h.number}: par is missing.`);
  });
  const hcps = c.holes.map((h) => h.handicap).filter((x): x is number => !!x);
  if (hcps.length && new Set(hcps).size !== hcps.length) out.push("Two holes share the same handicap.");
  return out;
}
