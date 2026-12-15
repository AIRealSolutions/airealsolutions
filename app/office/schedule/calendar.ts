// Date/time helpers and item building for the Office calendar. Every date is an Office-local
// "YYYY-MM-DD" and every time an Office-local "HH:MM" (America/New_York).
import { OFFICE_TZ, eventHref, shiftDate, type Recurrence, type Reminder, type Task } from "../lib/client";

export type View = "day" | "week" | "month" | "agenda";
export type Kind = "event" | "block" | "reminder" | "task";
export type CalEvent = { id: string; day: string; endDay?: string; summary: string; allDay: boolean; start: string; end: string; htmlLink: string; location: string | null; guests?: number };
export type Block = { id: string; business_id: string | null; weekday: number; start_time: string; end_time: string; label: string | null };
export type Item = {
  key: string; kind: Kind; day: string; title: string;
  start: string | null; end: string | null; allDay: boolean;
  business_id: string | null; href: string; location?: string | null; repeat?: boolean; projected?: boolean;
  /** The source row or Google event id. */
  id: string;
  /** Can be dragged to a new day or time. */
  movable?: boolean;
  /** All-day events: length in days, and which day of it this piece is. */
  days?: number; offset?: number;
  guests?: number;
};

export const KINDS: { kind: Kind; label: string; color: string }[] = [
  { kind: "event", label: "Google Calendar", color: "#7c3aed" },
  { kind: "reminder", label: "Reminders", color: "#d97706" },
  { kind: "task", label: "Tasks due", color: "#0f766e" },
  { kind: "block", label: "Time blocks", color: "#1d4ed8" },
];
export const BIZ_COLORS = ["#2563eb", "#db2777", "#059669", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#4f46e5", "#dc2626", "#65a30d"];
export const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const isoDow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
export const monday = (date: string) => shiftDate(date, 1 - isoDow(date));
export const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
export const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const twelve = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  if (h === 24) return "12a";
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "a" : "p"}`;
};
export const span = (s: string | null, e: string | null) => (s ? `${twelve(s)}${e && e !== s ? `–${twelve(e)}` : ""}` : "All day");
const d = (date: string) => new Date(`${date}T12:00:00Z`);
export const fmt = (date: string, o: Intl.DateTimeFormatOptions) => d(date).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });

export function addMonths(date: string, n: number): string {
  const x = d(firstOfMonth(date));
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
}

/** Office-local date and time of an instant. */
export const dayOf = (iso: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: OFFICE_TZ }).format(new Date(iso));
export const timeOf = (iso: string | Date) => new Intl.DateTimeFormat("en-GB", { timeZone: OFFICE_TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)).replace(/^24/, "00");

/** ISO instant for an Office-local date and time. */
export function officeInstant(date: string, time = "00:00"): string {
  const off = new Intl.DateTimeFormat("en-US", { timeZone: OFFICE_TZ, timeZoneName: "longOffset" })
    .formatToParts(d(date)).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "-05:00";
  return new Date(`${date}T${time}:00${off || "+00:00"}`).toISOString();
}

export function rangeFor(view: View, anchor: string): { start: string; end: string; days: string[] } {
  const start = view === "day" || view === "agenda" ? anchor : view === "week" ? monday(anchor) : monday(firstOfMonth(anchor));
  const n = view === "day" ? 1 : view === "week" ? 7 : view === "agenda" ? 14 : 42;
  const days = Array.from({ length: n }, (_, i) => shiftDate(start, i));
  return { start, end: shiftDate(start, n), days };
}

export function stepFor(view: View, anchor: string, dir: 1 | -1): string {
  if (view === "month") return addMonths(anchor, dir);
  return shiftDate(anchor, dir * (view === "day" ? 1 : view === "week" ? 7 : 14));
}

export function titleFor(view: View, anchor: string, days: string[]): string {
  if (view === "day") return fmt(anchor, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  if (view === "month") return fmt(anchor, { month: "long", year: "numeric" });
  const a = days[0], b = days[days.length - 1];
  const year = b.slice(0, 4);
  const left = fmt(a, { month: "short", day: "numeric" }) + (a.slice(0, 4) !== year ? `, ${a.slice(0, 4)}` : "");
  const right = a.slice(0, 7) === b.slice(0, 7) ? String(Number(b.slice(8))) : fmt(b, { month: "short", day: "numeric" });
  return `${left} – ${right}, ${year}`;
}

/** The next date a repeating duty comes back after `date`. */
function nextOccurrence(date: string, rec: Recurrence): string {
  if (rec === "daily") return shiftDate(date, 1);
  if (rec === "weekly") return shiftDate(date, 7);
  if (rec === "weekdays") { let n = shiftDate(date, 1); while (isoDow(n) > 5) n = shiftDate(n, 1); return n; }
  // monthly: same day of month, clamped to the month's last day
  const want = Number(date.slice(8, 10));
  const first = addMonths(date, 1);
  const last = Number(shiftDate(addMonths(first, 1), -1).slice(8, 10));
  return `${first.slice(0, 8)}${String(Math.min(want, last)).padStart(2, "0")}`;
}

/** Future repeats of a duty whose next date is `anchor`, inside [start, end). The anchor itself is excluded. */
export function projected(anchor: string, rec: Recurrence, start: string, end: string): string[] {
  if (rec === "none") return [];
  const out: string[] = [];
  let x = anchor;
  for (let i = 0; i < 800; i++) {
    x = nextOccurrence(x, rec);
    if (x >= end) break;
    if (x >= start) out.push(x);
  }
  return out;
}

export function buildItems(
  range: { start: string; end: string; days: string[] },
  data: { events: CalEvent[]; blocks: Block[]; tasks: Task[]; reminders: Reminder[]; repeatTasks: Task[]; repeatReminders: Reminder[] },
  byIdName: (id: string | null) => string | null,
): Map<string, Item[]> {
  const map = new Map<string, Item[]>(range.days.map((day) => [day, []]));
  const push = (it: Item) => map.get(it.day)?.push(it);
  const { start, end } = range;

  for (const e of data.events) {
    const last = e.endDay && e.endDay > e.day ? e.endDay : e.day;
    const href = eventHref(e);
    const base = { id: e.id, kind: "event" as const, title: e.summary, business_id: null, href, location: e.location, guests: e.guests || 0 };
    const length = Math.round((Date.parse(`${last}T12:00:00Z`) - Date.parse(`${e.day}T12:00:00Z`)) / 86_400_000) + 1;
    if (e.allDay) {
      for (let x = e.day < start ? start : e.day; x <= last && x < end; x = shiftDate(x, 1)) {
        const offset = Math.round((Date.parse(`${x}T12:00:00Z`) - Date.parse(`${e.day}T12:00:00Z`)) / 86_400_000);
        push({ ...base, key: `e${e.id}${x}`, day: x, start: null, end: null, allDay: true, movable: true, days: length, offset });
      }
      continue;
    }
    if (last === e.day) {
      push({ ...base, key: `e${e.id}`, day: e.day, start: e.start, end: e.end <= e.start ? fromMin(Math.min(toMin(e.start) + 30, 1440)) : e.end, allDay: false, movable: e.end > e.start });
      continue;
    }
    // Spans midnight: tail of the first day, whole middle days, head of the last day.
    for (let x = e.day; x <= last; x = shiftDate(x, 1)) {
      const first = x === e.day, lastDay = x === last;
      // Overnight events are left in place: open them in Google Calendar to move them.
      if (!first && !lastDay) push({ ...base, key: `e${e.id}${x}`, day: x, start: null, end: null, allDay: true });
      else if (first) push({ ...base, key: `e${e.id}${x}`, day: x, start: e.start, end: "24:00", allDay: false });
      else if (e.end !== "00:00") push({ ...base, key: `e${e.id}${x}`, day: x, start: "00:00", end: e.end, allDay: false });
    }
  }

  for (const day of range.days) {
    const dow = isoDow(day);
    for (const b of data.blocks) if (b.weekday === dow) {
      push({ id: b.id, key: `b${b.id}${day}`, kind: "block", day, title: b.label || byIdName(b.business_id) || "Block", start: b.start_time.slice(0, 5), end: b.end_time.slice(0, 5), allDay: false, business_id: b.business_id, href: `/office/schedule/block/${b.id}` });
    }
  }

  const reminder = (r: Reminder, day: string, projectedRepeat: boolean) => {
    const t = timeOf(r.remind_at);
    push({ id: r.id, key: `r${r.id}${day}`, kind: "reminder", day, title: r.title, start: t, end: null, allDay: false, business_id: r.business_id, href: `/office/schedule/reminder/${r.id}`, repeat: r.recurrence !== "none", projected: projectedRepeat, movable: !projectedRepeat });
  };
  for (const r of data.reminders) reminder(r, dayOf(r.remind_at), false);
  for (const r of data.repeatReminders) for (const day of projected(dayOf(r.remind_at), r.recurrence, start, end)) reminder(r, day, true);

  const task = (t: Task, day: string, projectedRepeat: boolean) =>
    push({ id: t.id, key: `t${t.id}${day}`, kind: "task", day, title: t.title, start: null, end: null, allDay: true, business_id: t.business_id, href: `/office/schedule/task/${t.id}`, repeat: t.recurrence !== "none", projected: projectedRepeat, movable: !projectedRepeat });
  for (const t of data.tasks) if (t.due_on) task(t, t.due_on, false);
  for (const t of data.repeatTasks) if (t.due_on) for (const day of projected(t.due_on, t.recurrence, start, end)) task(t, day, true);

  const order: Record<Kind, number> = { event: 0, task: 1, reminder: 2, block: 3 };
  for (const list of map.values()) {
    list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || (a.start || "").localeCompare(b.start || "") || order[a.kind] - order[b.kind] || a.title.localeCompare(b.title));
  }
  return map;
}

/** Side-by-side columns for overlapping timed items (minutes since midnight). */
export function layoutColumns<T extends { s: number; e: number }>(items: T[]): (T & { col: number; cols: number })[] {
  const sorted = [...items].sort((a, b) => a.s - b.s || b.e - a.e);
  const out: (T & { col: number; cols: number })[] = [];
  let cluster: (T & { col: number; cols: number })[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => { for (const c of cluster) c.cols = colEnds.length; out.push(...cluster); cluster = []; colEnds = []; };
  for (const it of sorted) {
    if (it.s >= clusterEnd && cluster.length) flush();
    let col = colEnds.findIndex((e) => e <= it.s);
    if (col === -1) { col = colEnds.length; colEnds.push(it.e); } else colEnds[col] = it.e;
    cluster.push({ ...it, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) flush();
  return out;
}
