// Sponsors on the scorecard, on closest to the pin and on the air (docs/golfbuddy-sponsors.sql).
import { golfRead } from "./api";

export type Sponsor = {
  id: number;
  name: string;
  line: string | null;
  url: string | null;
  read: string | null; // what the announcer says
  courses: number[] | null; // null = every course
  holes: number[] | null; // null = any hole without its own sponsor
  card: boolean;
  pin: boolean;
  air: boolean;
};
export type Spot = "card" | "pin" | "air";

/** Today's sponsors, or none when they aren't set up or can't be read. */
export const getSponsors = () => golfRead<Sponsor[]>("golf_sponsors", {}, [], 0);

/**
 * Who has this spot. A sponsor that picked the hole gets it; everyone else takes turns on the open holes.
 * `turn` moves the order along, so the same name isn't on hole 1 every day.
 */
export function pickSponsor(all: Sponsor[], spot: Spot, courseId: number | null, hole: number, turn = 0): Sponsor | null {
  const here = all.filter((s) => s[spot] && (!s.courses || (courseId !== null && s.courses.includes(courseId))));
  const own = here.filter((s) => s.holes?.includes(hole));
  const pool = own.length ? own : here.filter((s) => !s.holes);
  if (!pool.length) return null;
  return pool[(own.length ? turn : hole + turn) % pool.length];
}
/** A number that goes up by one each day the round is played on. */
export const dayTurn = (iso: string) => Math.max(0, Math.floor((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) || 0) / 86_400_000));

/** The announcers read a sponsor after every third hole. */
export const READ_EVERY = 3;
export function sponsorRead(all: Sponsor[], courseId: number | null, hole: number, turn: number) {
  if (hole % READ_EVERY) return null;
  // Count reads, not holes, so sponsors without a hole of their own take turns evenly.
  const s = all.some((x) => x.air && x.holes?.includes(hole) && (!x.courses || (courseId !== null && x.courses.includes(courseId))))
    ? pickSponsor(all, "air", courseId, hole, turn)
    : pickSponsor(all, "air", courseId, 0, turn + hole / READ_EVERY);
  return s?.read ? { sponsor: s, text: `Golf Buddy is brought to you by ${s.name}. ${s.read}` } : null;
}
