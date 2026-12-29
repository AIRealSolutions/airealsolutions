"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "../office.module.css";
import cal from "./calendar.module.css";
import { BizTag, BusinessSelect, ErrorBox } from "../components";
import { useBusinesses } from "../useBusinesses";
import { api } from "../../factory/connections/session";
import {
  officeDelete, officeInsert, officePatch, officeRest, officeToday, prettyDateTime, shiftDate,
  RECURRENCES, REMINDER_SELECT, TASK_SELECT, type Business, type Recurrence, type Reminder, type Task,
} from "../lib/client";
import {
  BIZ_COLORS, DOW, KINDS, addMonths, buildItems, fmt, firstOfMonth, fromMin, isoDow, layoutColumns, monday,
  officeInstant, rangeFor, span, stepFor, timeOf, titleFor, toMin, twelve,
  type Block, type CalEvent, type Item, type Kind, type View,
} from "./calendar";

type ProgressResult = { business: string; repo: string | null; path: string | null; status: string; summary?: string; added?: { id: string; title: string; due_on: string }[]; error?: string };
type Draft = { kind: Kind; title: string; date: string; start: string; end: string; business: string; recurrence: Recurrence };

const HOUR = 48; // px per hour in the time grid
const VIEWS: { view: View; label: string; key: string }[] = [
  { view: "day", label: "Day", key: "d" }, { view: "week", label: "Week", key: "w" },
  { view: "month", label: "Month", key: "m" }, { view: "agenda", label: "Agenda", key: "a" },
];
const PREFS = "office.calendar.prefs.v1";
const ALL_KINDS: Record<Kind, boolean> = { event: true, reminder: true, task: true, block: true };

export default function ScheduleBoard() {
  const { businesses, error: bizError } = useBusinesses();
  const [today, setToday] = useState(officeToday());
  const [nowMin, setNowMin] = useState(() => toMin(timeOf(new Date())));
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(today);
  const [show, setShow] = useState<Record<Kind, boolean>>(ALL_KINDS);
  const [bizFilter, setBizFilter] = useState("");

  const [events, setEvents] = useState<CalEvent[]>([]);
  const [calNote, setCalNote] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [repeating, setRepeating] = useState<{ tasks: Task[]; reminders: Reminder[] }>({ tasks: [], reminders: [] });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [progress, setProgress] = useState<ProgressResult[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  // Remember the view and filters between visits.
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) || "{}");
      if (VIEWS.some((v) => v.view === p.view)) setView(p.view);
      else if (window.matchMedia("(max-width: 700px)").matches) setView("day"); // a week is too narrow to read on a phone
      if (p.show) setShow({ ...ALL_KINDS, ...p.show });
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(PREFS, JSON.stringify({ view, show })); } catch { /* ignore */ } }, [view, show]);

  // Keep "today" and the now-line current.
  useEffect(() => {
    const id = setInterval(() => { setToday(officeToday()); setNowMin(toMin(timeOf(new Date()))); }, 60_000);
    return () => clearInterval(id);
  }, []);

  const range = useMemo(() => rangeFor(view, anchor), [view, anchor]);
  const byId = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);
  const colorOf = useCallback((id: string | null) => {
    if (!id) return null;
    const i = businesses.findIndex((b) => b.id === id);
    return i < 0 ? null : BIZ_COLORS[i % BIZ_COLORS.length];
  }, [businesses]);

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    const { start, end } = range;
    try {
      const [c, b, t, r, rt, rr] = await Promise.all([
        api<{ events: CalEvent[]; note: string | null }>(`/api/office/schedule?start=${start}&end=${end}`).catch((e) => ({ events: [], note: e instanceof Error ? e.message : "Calendar unavailable." })),
        officeRest<Block[]>("office_time_blocks?select=id,business_id,weekday,start_time,end_time,label&order=weekday.asc,start_time.asc"),
        officeRest<Task[]>(`office_tasks?status=eq.todo&due_on=gte.${start}&due_on=lt.${end}&select=${TASK_SELECT}&order=priority.asc`),
        officeRest<Reminder[]>(`office_reminders?status=eq.pending&remind_at=gte.${encodeURIComponent(officeInstant(start))}&remind_at=lt.${encodeURIComponent(officeInstant(end))}&select=${REMINDER_SELECT}`),
        officeRest<Task[]>(`office_tasks?status=eq.todo&recurrence=neq.none&select=${TASK_SELECT}&order=title.asc`),
        officeRest<Reminder[]>(`office_reminders?status=eq.pending&recurrence=neq.none&select=${REMINDER_SELECT}&order=remind_at.asc`),
      ]);
      setEvents(c.events);
      setCalNote(c.note);
      setBlocks(b);
      setTasks(t);
      setReminders(r);
      setRepeating({ tasks: rt, reminders: rr });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the calendar.");
    } finally {
      setLoading(false);
    }
  }, [range]);
  useEffect(() => { void load(); }, [load]);

  const allItems = useMemo(() => buildItems(range, {
    events, blocks, tasks, reminders, repeatTasks: repeating.tasks, repeatReminders: repeating.reminders,
  }, (id) => (id ? byId.get(id)?.name ?? null : null)), [range, events, blocks, tasks, reminders, repeating, byId]);

  const visible = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const [day, list] of allItems) {
      m.set(day, list.filter((it) => show[it.kind] && (!bizFilter || it.business_id === bizFilter || (it.kind === "event" && bizFilter === "__events"))));
    }
    return m;
  }, [allItems, show, bizFilter]);

  const counts = useMemo(() => {
    const c: Record<Kind, number> = { event: 0, reminder: 0, task: 0, block: 0 };
    for (const list of allItems.values()) for (const it of list) c[it.kind]++;
    return c;
  }, [allItems]);

  /** Move an item to a new day (and, for timed items, a new start). Saves at once and rolls back on failure. */
  const moveItem = useCallback(async (it: Item, day: string, start: string | null) => {
    if (!it.movable) return;
    setError("");
    try {
      if (it.kind === "task") {
        if (day === it.day) return;
        const upd = (list: Task[]) => list.map((t) => (t.id === it.id ? { ...t, due_on: day } : t));
        setTasks(upd);
        setRepeating((r) => ({ ...r, tasks: upd(r.tasks) }));
        await officePatch("office_tasks", `id=eq.${it.id}`, { due_on: day });
      } else if (it.kind === "reminder") {
        const t = start ?? it.start ?? "09:00";
        if (day === it.day && t === it.start) return;
        const remind_at = officeInstant(day, t);
        const upd = (list: Reminder[]) => list.map((r) => (r.id === it.id ? { ...r, remind_at } : r));
        setReminders(upd);
        setRepeating((r) => ({ ...r, reminders: upd(r.reminders) }));
        await officePatch("office_reminders", `id=eq.${it.id}`, { remind_at });
      } else if (it.kind === "event") {
        let body: object;
        let change: Partial<CalEvent>;
        if (it.allDay) {
          const first = shiftDate(day, -(it.offset || 0));
          const days = it.days || 1;
          if (first === shiftDate(it.day, -(it.offset || 0))) return;
          body = { id: it.id, allDay: true, date: first, days };
          change = { day: first, endDay: shiftDate(first, days - 1) };
        } else {
          const s0 = toMin(start ?? it.start!);
          const e0 = s0 + (toMin(it.end!) - toMin(it.start!));
          if (day === it.day && fromMin(s0) === it.start) return;
          const endDate = e0 >= 1440 ? shiftDate(day, 1) : day;
          const end = fromMin(e0 % 1440);
          body = { id: it.id, date: day, start: fromMin(s0), end, endDate };
          change = { day, endDay: endDate, start: fromMin(s0), end };
        }
        let notify = false;
        if (it.guests) {
          notify = window.confirm(`“${it.title}” has ${it.guests} guest${it.guests === 1 ? "" : "s"}. Email them the new time?\n\nOK: move and email guests.\nCancel: move without emailing.`);
        }
        setEvents((list) => list.map((e) => (e.id === it.id ? { ...e, ...change } : e)));
        await api("/api/office/schedule", { method: "PATCH", body: JSON.stringify({ ...body, notify }) });
      }
    } catch (e) {
      setError(e instanceof Error ? `Could not move “${it.title}”: ${e.message}` : "Could not move that item.");
      await load();
    }
  }, [load]);

  const go = useCallback((dir: 1 | -1) => setAnchor((a) => stepFor(view, a, dir)), [view]);
  const toolbar = useRef<HTMLDivElement>(null);
  const [jump, setJump] = useState(0); // bumps so the grid scrolls back to now even when today is already open
  const goToday = useCallback(() => {
    setAnchor(officeToday());
    setView("day");
    setJump((n) => n + 1);
    if (window.matchMedia("(max-width: 980px)").matches) toolbar.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  const openDay = (day: string) => { setAnchor(day); setView("day"); };
  const newItem = useCallback((date: string, start = "09:00", end = "10:00") => {
    let kind: Kind = calNote ? "reminder" : "event";
    try { const k = localStorage.getItem("office.calendar.kind") as Kind | null; if (k && KINDS.some((x) => x.kind === k) && !(k === "event" && calNote)) kind = k; } catch { /* ignore */ }
    setDraft({ kind, title: "", date, start, end, business: bizFilter && bizFilter !== "__events" ? bizFilter : "", recurrence: "none" });
  }, [calNote, bizFilter]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (draft || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable=true]")) return;
      const v = VIEWS.find((x) => x.key === e.key);
      if (v) setView(v.view);
      else if (e.key === "t") goToday();
      else if (e.key === "ArrowLeft" || e.key === "j") go(-1);
      else if (e.key === "ArrowRight" || e.key === "k") go(1);
      else if (e.key === "n" || e.key === "c") newItem(range.days.includes(today) ? today : range.days[0]);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft, go, goToday, newItem, range, today]);

  const pullSteps = async () => {
    setPulling(true);
    setError("");
    try {
      const r = await api<{ results: ProgressResult[] }>("/api/office/progress-sync", { method: "POST", body: "{}" });
      setProgress(r.results);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The Progress Agent failed.");
    } finally {
      setPulling(false);
    }
  };

  const todayItems = (allItems.get(today) || []).filter((it) => show[it.kind] && it.kind !== "block" && (it.allDay || (it.end ? toMin(it.end) : toMin(it.start!) + 1) > nowMin));
  const isThisPeriod = range.days.includes(today) && (view !== "month" || firstOfMonth(anchor) === firstOfMonth(today));

  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={`${styles.pageHeader} ${styles.headerRow}`}>
        <div>
          <span className="product-tag">Run</span>
          <h1>Calendar</h1>
          <p>Google Calendar, time blocks, reminders and tasks due in one place. Click or drag on an empty slot to add something, drag an item to move it, and click any item to open it with its agent, checklist and focus timer.</p>
        </div>
        <div className={styles.headerActions}>
          <button className="button" onClick={pullSteps} disabled={pulling} title="Read progress.md in each business's GitHub repo and add its next steps as tasks">{pulling ? "Reading repos…" : "Pull next steps"}</button>
        </div>
      </header>
      <ErrorBox message={bizError || error} />
      {calNote && <div className={styles.note}>Google Calendar not shown: {calNote} <a className={styles.smallLink} href="/factory/connections">Connections →</a></div>}
      {progress && <ProgressCard progress={progress} onClose={() => setProgress(null)} />}

      <div className={cal.toolbar} ref={toolbar}>
        <button className={cal.navBtn} onClick={goToday} title="Show today (T)">Today</button>
        <button className={cal.navBtn} onClick={() => go(-1)} aria-label="Previous" title="Previous (←)">‹</button>
        <button className={cal.navBtn} onClick={() => go(1)} aria-label="Next" title="Next (→)">›</button>
        <h2>{titleFor(view, anchor, range.days)}</h2>
        {loading && <span className={cal.loadingDot}>Loading…</span>}
        <span className={cal.spacer} />
        <div className={cal.seg} role="group" aria-label="View">
          {VIEWS.map((v) => <button key={v.view} aria-pressed={view === v.view} onClick={() => setView(v.view)} title={`${v.label} (${v.key.toUpperCase()})`}>{v.label}</button>)}
        </div>
        <button className={`${cal.navBtn} ${cal.primary}`} onClick={() => newItem(range.days.includes(today) ? today : range.days[0])} title="New (N)">+ New</button>
      </div>

      <div className={cal.shell}>
        <aside className={cal.side}>
          <MiniMonth anchor={anchor} today={today} range={range} busy={(day) => (visible.get(day) || []).some((i) => i.kind !== "block")} onPick={setAnchor} />
          <div className={cal.panel}>
            <h3>Show</h3>
            <div className={cal.filters}>
              {KINDS.map((k) => (
                <label key={k.kind} className={cal.filter}>
                  <input type="checkbox" checked={show[k.kind]} onChange={(e) => setShow((s) => ({ ...s, [k.kind]: e.target.checked }))} />
                  <span className={cal.swatch} style={{ background: k.color }} />
                  {k.label}
                  <span className={cal.count}>{counts[k.kind]}</span>
                </label>
              ))}
            </div>
          </div>
          <div className={cal.panel}>
            <h3>Business</h3>
            <select value={bizFilter} onChange={(e) => setBizFilter(e.target.value)} aria-label="Filter by business">
              <option value="">All businesses</option>
              <option value="__events">Google Calendar only</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          {isThisPeriod && (
            <div className={cal.panel}>
              <h3>Still today</h3>
              {todayItems.length === 0 ? <p className={styles.muted} style={{ margin: 0, fontSize: ".85rem" }}>Nothing else today.</p> : (
                <ul className={cal.upNext}>
                  {todayItems.slice(0, 6).map((it) => (
                    <li key={it.key} className={cal[`k_${it.kind}`]}>
                      <a href={it.href}><time>{span(it.start, it.end)}</time><span><i className={cal.bizDot} style={{ background: "var(--k)" }} />{it.title}</span></a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className={`${cal.panel} ${cal.keys}`}>
            <h3>Shortcuts</h3>
            <kbd>T</kbd> today · <kbd>←</kbd><kbd>→</kbd> move · <kbd>N</kbd> new<br />
            <kbd>D</kbd> day · <kbd>W</kbd> week · <kbd>M</kbd> month · <kbd>A</kbd> agenda
          </div>
        </aside>

        <div>
          {(view === "day" || view === "week") && (
            <TimeGrid days={range.days} items={visible} today={today} nowMin={nowMin} colorOf={colorOf} rangeKey={`${view}${range.start}${jump}`} loading={loading} onOpenDay={openDay} onCreate={newItem} onMove={moveItem} />
          )}
          {view === "month" && <MonthGrid days={range.days} month={anchor.slice(0, 7)} items={visible} today={today} colorOf={colorOf} onOpenDay={openDay} onCreate={newItem} onMove={moveItem} />}
          {view === "agenda" && <Agenda days={range.days} items={visible} today={today} colorOf={colorOf} byId={byId} onOpenDay={openDay} />}
        </div>
      </div>

      <div className={styles.twoCol} style={{ marginTop: 24 }}>
        <TimeBlocks businesses={businesses} blocks={blocks} onChanged={load} onError={setError} />
        <article className={styles.card}>
          <h2>Repeating duties</h2>
          <p className={styles.muted}>Tasks and reminders that come back on their own; their future repeats appear on the calendar marked ↻. Add them on Tasks or Reminders with “Repeats”.</p>
          {repeating.tasks.length + repeating.reminders.length === 0 && <p className={styles.muted}>None yet.</p>}
          <ul className={styles.plainList}>
            {repeating.tasks.map((t) => (
              <li key={t.id}><strong><a href={`/office/schedule/task/${t.id}`}>{t.title}</a></strong><span className={styles.taskMeta}><small className={styles.muted}>Task · {RECURRENCES.find((r) => r.value === t.recurrence)?.label}{t.due_on ? ` · next ${t.due_on}` : ""}</small><BizTag business={t.business_id ? byId.get(t.business_id) : undefined} /></span></li>
            ))}
            {repeating.reminders.map((r) => (
              <li key={r.id}><strong><a href={`/office/schedule/reminder/${r.id}`}>{r.title}</a></strong><span className={styles.taskMeta}><small className={styles.muted}>Reminder · {RECURRENCES.find((x) => x.value === r.recurrence)?.label} · next {prettyDateTime(r.remind_at)}</small><BizTag business={r.business_id ? byId.get(r.business_id) : undefined} /></span></li>
            ))}
          </ul>
        </article>
      </div>

      {draft && (
        <QuickAdd
          draft={draft} setDraft={setDraft} businesses={businesses} calendarReady={!calNote}
          onClose={() => setDraft(null)}
          onSaved={async () => { setDraft(null); await load(); }}
        />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ mini month */

function MiniMonth({ anchor, today, range, busy, onPick }: {
  anchor: string; today: string; range: { start: string; end: string }; busy: (day: string) => boolean; onPick: (day: string) => void;
}) {
  const [month, setMonth] = useState(firstOfMonth(anchor));
  useEffect(() => { setMonth(firstOfMonth(anchor)); }, [anchor]);
  const start = monday(month);
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(start, i));
  return (
    <div className={cal.panel}>
      <div className={cal.miniHead}>
        <button onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">‹</button>
        <span>{fmt(month, { month: "long", year: "numeric" })}</span>
        <button onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">›</button>
      </div>
      <div className={cal.mini}>
        {DOW.map((d) => <span key={d} className={cal.miniDow}>{d[0]}</span>)}
        {days.map((day) => {
          const cls = [cal.miniDay];
          if (day.slice(0, 7) !== month.slice(0, 7)) cls.push(cal.miniOut);
          if (day >= range.start && day < range.end) cls.push(cal.miniInRange);
          if (day === today) cls.push(cal.miniToday);
          if (day >= range.start && day < range.end && busy(day)) cls.push(cal.miniDot);
          return <button key={day} className={cls.join(" ")} onClick={() => onPick(day)} aria-label={fmt(day, { weekday: "long", month: "long", day: "numeric" })}>{Number(day.slice(8))}</button>;
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ day / week grid */

/** Native drag-and-drop for chips (all-day row and month cells). */
function useChipDrag(onMove: (it: Item, day: string, start: string | null) => void, accepts: (it: Item) => boolean = () => true) {
  const dragged = useRef<Item | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const source = (it: Item) => (it.movable ? {
    draggable: true,
    onDragStart: (e: React.DragEvent) => { dragged.current = it; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", it.title); },
    onDragEnd: () => { dragged.current = null; setOver(null); },
  } : { draggable: false });
  const target = (day: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragged.current || !accepts(dragged.current)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== day) setOver(day);
    },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === day ? null : o)); },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const it = dragged.current;
      dragged.current = null;
      setOver(null);
      if (it && accepts(it)) onMove(it, day, null);
    },
  });
  return { source, target, over };
}

function Chip({ it, colorOf, showTime = false, drag }: { it: Item; colorOf: (id: string | null) => string | null; showTime?: boolean; drag?: object }) {
  const c = colorOf(it.business_id);
  return (
    <a href={it.href} {...(drag || { draggable: false })} className={`${cal.chip} ${cal[`k_${it.kind}`]} ${it.movable && drag ? cal.grab : ""}`} style={it.projected ? { opacity: 0.65 } : undefined}
      title={`${it.title}${it.start ? ` · ${span(it.start, it.end)}` : ""}${it.location ? ` · ${it.location}` : ""}${it.projected ? " · repeats" : it.movable && drag ? " · drag to move" : ""}`}>
      {c && <i className={cal.bizDot} style={{ background: c }} />}
      {showTime && it.start && <span className={cal.chipTime}>{twelve(it.start)}</span>}
      {it.kind === "reminder" ? "⏰ " : it.kind === "task" ? "☐ " : ""}{it.title}{it.repeat ? " ↻" : ""}
    </a>
  );
}

type Moving = { it: Item; dur: number; s0: number; x0: number; y0: number; idx0: number; s: number; idx: number; moved: boolean };

function TimeGrid({ days, items, today, nowMin, colorOf, rangeKey, loading, onOpenDay, onCreate, onMove }: {
  days: string[]; items: Map<string, Item[]>; today: string; nowMin: number; colorOf: (id: string | null) => string | null;
  rangeKey: string; loading: boolean; onOpenDay: (d: string) => void; onCreate: (date: string, start: string, end: string) => void;
  onMove: (it: Item, day: string, start: string | null) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState<Moving | null>(null);
  const suppressClick = useRef(false);
  const chips = useChipDrag(onMove, (it) => it.allDay);

  // Esc cancels a move in progress.
  useEffect(() => {
    if (!moving) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { suppressClick.current = true; setMoving(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moving]);

  const colAt = (clientX: number) => {
    const r = body.current!.getBoundingClientRect();
    const w = (r.width - 56) / days.length;
    return Math.max(0, Math.min(days.length - 1, Math.floor((clientX - r.left - 56) / w)));
  };
  const startMove = (it: Item, s: number, e: number) => (ev: React.PointerEvent<HTMLAnchorElement>) => {
    if (!it.movable || ev.button !== 0 || ev.pointerType === "touch") return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const idx = days.indexOf(it.day);
    setMoving({ it, dur: e - s, s0: s, x0: ev.clientX, y0: ev.clientY, idx0: idx, s, idx, moved: false });
  };
  const dragMove = (ev: React.PointerEvent<HTMLAnchorElement>) => {
    if (!moving) return;
    const dy = ev.clientY - moving.y0, dx = ev.clientX - moving.x0;
    const moved = moving.moved || Math.abs(dy) > 4 || Math.abs(dx) > 4;
    const s = Math.max(0, Math.min(1440 - moving.dur, moving.s0 + Math.round((dy / HOUR) * 4) * 15));
    const idx = days.length > 1 ? colAt(ev.clientX) : moving.idx0;
    if (s !== moving.s || idx !== moving.idx || moved !== moving.moved) setMoving({ ...moving, s, idx, moved });
  };
  const endMove = () => {
    if (!moving) return;
    const m = moving;
    setMoving(null);
    if (!m.moved) return;
    suppressClick.current = true;
    if (m.s !== m.s0 || m.idx !== m.idx0) onMove(m.it, days[m.idx], fromMin(m.s));
  };
  const swallowClick = (ev: React.MouseEvent) => { if (suppressClick.current) { ev.preventDefault(); suppressClick.current = false; } };
  const [drag, setDrag] = useState<{ day: string; a: number; b: number; moved: boolean } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const scrolledFor = useRef("");

  // Scroll to the first thing worth seeing once per range (or press of Today): earliest timed item, now, or 7am.
  useEffect(() => {
    if (loading || !scroller.current || scrolledFor.current === rangeKey) return;
    scrolledFor.current = rangeKey;
    let first = 7 * 60;
    for (const d of days) for (const it of items.get(d) || []) if (!it.allDay && it.start && it.kind !== "block") first = Math.min(first, toMin(it.start));
    // Overnight, open on the day ahead rather than on empty hours.
    if (days.includes(today) && nowMin >= 360) first = Math.min(first, Math.max(nowMin - 90, 0));
    scroller.current.scrollTop = Math.max(0, (first / 60) * HOUR - 12);
  }, [loading, rangeKey, days, items, today, nowMin]);

  const minuteAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1440, Math.round(((e.clientY - r.top) / HOUR) * 4) * 15));
  };
  const down = (day: string) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("a")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const m = Math.min(minuteAt(e), 1425);
    setDrag({ day, a: m, b: m + 15, moved: false });
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const m = minuteAt(e);
    if (Math.abs(m - drag.a) >= 15) setDrag({ ...drag, b: m, moved: true });
  };
  const up = () => {
    if (!drag) return;
    let s = Math.min(drag.a, drag.b), en = Math.max(drag.a, drag.b);
    if (!drag.moved) { s = Math.floor(drag.a / 30) * 30; en = Math.min(s + 60, 1440); }
    if (en - s < 15) en = Math.min(s + 30, 1440);
    setDrag(null);
    onCreate(drag.day, fromMin(s), fromMin(Math.min(en, 1439)));
  };

  const allDayMax = expanded ? 99 : 3;
  const hasAllDay = days.some((d) => (items.get(d) || []).some((i) => i.allDay));
  const style = { "--cols": days.length, "--hour": `${HOUR}px` } as React.CSSProperties;

  return (
    <div className={cal.grid} style={style}>
      <div className={cal.gridHead}>
        <div />
        {days.map((day) => (
          <div key={day} className={`${cal.dayHead} ${day === today ? cal.dayHeadToday : day < today ? cal.dayHeadPast : ""}`} onClick={() => onOpenDay(day)} title="Open this day">
            <small>{fmt(day, { weekday: "short" })}</small>
            <span>{Number(day.slice(8))}</span>
          </div>
        ))}
      </div>
      {hasAllDay && (
        <div className={cal.allDayRow}>
          <div className={cal.allDayLabel}>all-day</div>
          {days.map((day) => {
            const list = (items.get(day) || []).filter((i) => i.allDay);
            return (
              <div key={day} className={`${cal.allDayCell} ${chips.over === day ? cal.dropOver : ""}`} {...chips.target(day)}>
                {list.slice(0, allDayMax).map((it) => <Chip key={it.key} it={it} colorOf={colorOf} drag={chips.source(it)} />)}
                {list.length > allDayMax && <button className={cal.chipMore} onClick={() => setExpanded(true)}>+{list.length - allDayMax} more</button>}
                {expanded && list.length > 3 && <button className={cal.chipMore} onClick={() => setExpanded(false)}>Show less</button>}
              </div>
            );
          })}
        </div>
      )}
      <div className={cal.scroller} ref={scroller}>
        <div className={cal.gridBody} style={{ height: HOUR * 24 }} ref={body}>
          <div className={cal.gutter}>
            {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
              <span key={h} className={cal.hourLabel} style={{ top: h * HOUR }}>{twelve(`${h}:00`)}</span>
            ))}
          </div>
          {days.map((day) => {
            const list = items.get(day) || [];
            const blocks = list.filter((i) => i.kind === "block" && i.start && i.end);
            const timed = layoutColumns(list.filter((i) => !i.allDay && i.kind !== "block" && i.start).map((it) => {
              const s = toMin(it.start!);
              return { it, s, e: Math.max(it.end ? toMin(it.end) : s + 30, s + 20) };
            }));
            const dow = isoDow(day);
            return (
              <div key={day} className={`${cal.col} ${day === today ? cal.colToday : dow > 5 ? cal.colWeekend : ""}`}
                onPointerDown={down(day)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
                {blocks.map((b) => {
                  const s = toMin(b.start!), en = toMin(b.end!);
                  const c = colorOf(b.business_id);
                  return (
                    <div key={b.key} className={cal.blockBg} style={{ top: (s / 60) * HOUR, height: ((en - s) / 60) * HOUR, ...(c ? { "--bc": c } : {}) } as React.CSSProperties}>
                      <a href={b.href} title={`Time block · ${span(b.start, b.end)}`}>{b.title}</a>
                    </div>
                  );
                })}
                {timed.map(({ it, s, e, col, cols }) => {
                  const h = ((e - s) / 60) * HOUR;
                  const short = h < 34;
                  const c = colorOf(it.business_id);
                  const w = 100 / cols;
                  const isMoving = moving?.moved && moving.it.key === it.key;
                  return (
                    <a key={it.key} href={it.href} draggable={false}
                      className={`${cal.evt} ${cal[`k_${it.kind}`]} ${it.movable ? cal.grab : ""} ${isMoving ? cal.movingSrc : ""}`}
                      style={{ top: (s / 60) * HOUR + 1, height: h - 2, left: `calc(${col * w}% + 2px)`, width: `calc(${w}% - 4px)`, opacity: it.projected ? 0.65 : undefined }}
                      onPointerDown={startMove(it, s, e)} onPointerMove={dragMove} onPointerUp={endMove} onPointerCancel={() => setMoving(null)} onClick={swallowClick}
                      title={`${it.title} · ${span(it.start, it.end)}${it.location ? ` · ${it.location}` : ""}${it.projected ? " · repeats" : it.movable ? " · drag to move" : ""}`}>
                      {short ? (
                        <span className={cal.evtShort}><time>{twelve(it.start!)}</time><strong>{c && <i className={cal.bizDot} style={{ background: c }} />}{it.kind === "reminder" ? "⏰ " : ""}{it.title}{it.repeat ? " ↻" : ""}</strong></span>
                      ) : (
                        <>
                          <strong>{c && <i className={cal.bizDot} style={{ background: c }} />}{it.kind === "reminder" ? "⏰ " : ""}{it.title}{it.repeat ? " ↻" : ""}</strong>
                          <time>{span(it.start, it.end)}</time>
                          {it.location && h > 60 && <em>{it.location}</em>}
                        </>
                      )}
                    </a>
                  );
                })}
                {moving?.moved && days[moving.idx] === day && (
                  <div className={`${cal.evt} ${cal.ghost} ${cal[`k_${moving.it.kind}`]}`}
                    style={{ top: (moving.s / 60) * HOUR + 1, height: Math.max((moving.dur / 60) * HOUR - 2, 18), left: 2, right: 2 }}>
                    <strong>{moving.it.kind === "reminder" ? "⏰ " : ""}{moving.it.title}</strong>
                    <time>{moving.it.end ? `${twelve(fromMin(moving.s))}–${twelve(fromMin(moving.s + moving.dur))}` : twelve(fromMin(moving.s))}</time>
                  </div>
                )}
                {day === today && <div className={cal.nowLine} style={{ top: (nowMin / 60) * HOUR }} />}
                {drag && drag.day === day && drag.moved && (
                  <div className={cal.draft} style={{ top: (Math.min(drag.a, drag.b) / 60) * HOUR, height: (Math.abs(drag.b - drag.a) / 60) * HOUR }}>
                    {twelve(fromMin(Math.min(drag.a, drag.b)))}–{twelve(fromMin(Math.max(drag.a, drag.b)))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ month */

function MonthGrid({ days, month, items, today, colorOf, onOpenDay, onCreate, onMove }: {
  days: string[]; month: string; items: Map<string, Item[]>; today: string; colorOf: (id: string | null) => string | null;
  onOpenDay: (d: string) => void; onCreate: (date: string) => void; onMove: (it: Item, day: string, start: string | null) => void;
}) {
  const chips = useChipDrag(onMove);
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  return (
    <div className={cal.month}>
      <div className={cal.monthHead}>{DOW.map((d) => <div key={d}>{d}</div>)}</div>
      {weeks.map((week) => (
        <div key={week[0]} className={cal.monthRow}>
          {week.map((day) => {
            const list = (items.get(day) || []).filter((i) => i.kind !== "block");
            const cls = [cal.cell];
            if (day.slice(0, 7) !== month) cls.push(cal.cellOut);
            if (day === today) cls.push(cal.cellToday);
            if (chips.over === day) cls.push(cal.dropOver);
            return (
              <div key={day} className={cls.join(" ")} {...chips.target(day)} onClick={(e) => { if (e.target === e.currentTarget) onCreate(day); }} title="Click an empty spot to add">
                <button className={cal.cellNum} onClick={() => onOpenDay(day)} aria-label={`Open ${fmt(day, { month: "long", day: "numeric" })}`}>{Number(day.slice(8))}</button>
                {list.slice(0, 3).map((it) => <Chip key={it.key} it={it} colorOf={colorOf} showTime drag={chips.source(it)} />)}
                {list.length > 3 && <button className={cal.chipMore} onClick={() => onOpenDay(day)}>+{list.length - 3} more</button>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ agenda */

function Agenda({ days, items, today, colorOf, byId, onOpenDay }: {
  days: string[]; items: Map<string, Item[]>; today: string; colorOf: (id: string | null) => string | null;
  byId: Map<string, Business>; onOpenDay: (d: string) => void;
}) {
  return (
    <div className={cal.agenda}>
      {days.map((day) => {
        const list = (items.get(day) || []).filter((i) => i.kind !== "block");
        return (
          <div key={day} className={`${cal.agendaDay} ${day === today ? cal.agendaToday : ""}`}>
            <div className={cal.agendaDate} onClick={() => onOpenDay(day)} title="Open this day">
              <strong>{Number(day.slice(8))}</strong>
              <small>{fmt(day, { weekday: "short", month: "short" })}{day === today ? " · today" : ""}</small>
            </div>
            {list.length === 0 ? <span className={cal.agendaEmpty}>Open</span> : (
              <ul className={cal.agendaList}>
                {list.map((it) => {
                  const biz = it.business_id ? byId.get(it.business_id)?.name : null;
                  const c = colorOf(it.business_id);
                  return (
                    <li key={it.key} className={cal[`k_${it.kind}`]} style={it.projected ? { opacity: 0.7 } : undefined}>
                      <a href={it.href}>
                        <time>{it.kind === "task" ? "Due" : span(it.start, it.end)}</time>
                        <i />
                        <span>
                          {it.kind === "reminder" ? "⏰ " : it.kind === "task" ? "☐ " : ""}{it.title}{it.repeat ? " ↻" : ""}
                          {biz && <small>{c && <i className={cal.bizDot} style={{ background: c }} />}{biz}</small>}
                          {it.location && <small>· {it.location}</small>}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ quick add */

function QuickAdd({ draft, setDraft, businesses, calendarReady, onClose, onSaved }: {
  draft: Draft; setDraft: (d: Draft) => void; businesses: Business[]; calendarReady: boolean; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const k = draft.kind;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const title = draft.title.trim();
    if (k !== "block" && !title) return setErr("Give it a title.");
    if ((k === "event" || k === "block") && draft.end <= draft.start) return setErr("End must be after start.");
    setSaving(true);
    try {
      if (k === "event") {
        await api("/api/office/schedule", { method: "POST", body: JSON.stringify({ summary: title, date: draft.date, start: draft.start, end: draft.end }) });
      } else if (k === "reminder") {
        await officeInsert("office_reminders", { title, remind_at: officeInstant(draft.date, draft.start), recurrence: draft.recurrence, business_id: draft.business || null });
      } else if (k === "task") {
        const est = toMin(draft.end) - toMin(draft.start);
        await officeInsert("office_tasks", { title, due_on: draft.date, business_id: draft.business || null, priority: 2, recurrence: draft.recurrence, ...(est > 0 && est <= 1440 ? { estimate_min: est } : {}) });
      } else {
        await officeInsert("office_time_blocks", { weekday: isoDow(draft.date), start_time: draft.start, end_time: draft.end, business_id: draft.business || null, label: title || null });
      }
      try { localStorage.setItem("office.calendar.kind", k); } catch { /* ignore */ }
      await onSaved();
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Could not save.");
      setSaving(false);
    }
  }

  const placeholder = k === "event" ? "Showing at 123 Main St" : k === "reminder" ? "Call the lender back" : k === "task" ? "Write the listing description" : "Deep work (optional)";
  return (
    <dialog ref={ref} className={cal.dialog} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <form onSubmit={save} onKeyDown={(e) => {
        // Only an explicit Save (button or Ctrl/Cmd+Enter) adds the entry; a stray Enter in any field never does.
        if (e.key !== "Enter" || (e.target as HTMLElement).tagName === "BUTTON") return;
        e.preventDefault();
        if ((e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) e.currentTarget.requestSubmit();
      }}>
        <h3>Add to {fmt(draft.date, { weekday: "long", month: "short", day: "numeric" })}</h3>
        <div className={cal.kinds} role="group" aria-label="Type">
          {KINDS.map((x) => (
            <button type="button" key={x.kind} className={cal[`k_${x.kind}`]} aria-pressed={k === x.kind} disabled={x.kind === "event" && !calendarReady}
              title={x.kind === "event" && !calendarReady ? "Connect Google on Connections first" : undefined}
              onClick={() => set({ kind: x.kind })}>
              {x.kind === "event" ? "Event" : x.kind === "reminder" ? "Reminder" : x.kind === "task" ? "Task" : "Time block"}
            </button>
          ))}
        </div>
        {/* A wrapping text box, not a one-line input: Enter (or a phone's return/Go key) no longer saves a
            half-typed entry, and long titles stay fully visible. Save with the button or Ctrl/Cmd+Enter. */}
        <textarea className={cal.titleInput} autoFocus rows={2} value={draft.title}
          onChange={(e) => set({ title: e.target.value.replace(/\r?\n/g, " ") })} placeholder={placeholder} aria-label="Title" />
        <div className={k === "reminder" ? cal.row2 : cal.row3}>
          <label>Date<input type="date" value={draft.date} onChange={(e) => e.target.value && set({ date: e.target.value })} required /></label>
          <label>{k === "reminder" ? "At" : k === "task" ? "Work from" : "From"}<input type="time" value={draft.start} onChange={(e) => set({ start: e.target.value })} required /></label>
          {k !== "reminder" && <label>To<input type="time" value={draft.end} onChange={(e) => set({ end: e.target.value })} required /></label>}
        </div>
        {k !== "event" && (
          <div className={cal.row2}>
            <BusinessSelect businesses={businesses} value={draft.business} onChange={(v) => set({ business: v })} noneLabel={k === "block" ? "Any (general)" : "No business"} />
            {(k === "reminder" || k === "task") && (
              <label>Repeats
                <select value={draft.recurrence} onChange={(e) => set({ recurrence: e.target.value as Recurrence })}>
                  {RECURRENCES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
        {err && <div className={cal.dialogErr} role="alert">{err}</div>}
        <div className={cal.dialogFoot}>
          <span className={cal.dialogHint}>
            {k === "event" ? "Adds to your Google Calendar." : k === "block" ? `Repeats every ${DOW[isoDow(draft.date) - 1]}.` : k === "task" ? "Due that day; the time sets its estimate." : "Sent to you at that time."}
          </span>
          <button type="button" className="button button-secondary" onClick={() => ref.current?.close()}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </dialog>
  );
}

/* ------------------------------------------------------------------ progress + time blocks */

function ProgressCard({ progress, onClose }: { progress: ProgressResult[]; onClose: () => void }) {
  return (
    <article className={styles.card}>
      <div className={styles.headerRow}><h2>Progress Agent</h2><button type="button" className={styles.linkButton} onClick={onClose}>Dismiss</button></div>
      {progress.length === 0 && <p className={styles.muted}>No business has a GitHub repository set. Add one on Incubator → a business → Repo sync.</p>}
      <ul className={styles.plainList}>
        {progress.map((p) => (
          <li key={p.business}>
            <strong>{p.business}</strong>{" "}
            <small className={styles.muted}>
              {p.repo}{p.path ? `/${p.path}` : ""} · {
                p.status === "added" ? `${p.added?.length} step${p.added?.length === 1 ? "" : "s"} added`
                : p.status === "unchanged" ? "progress.md unchanged since last read"
                : p.status === "no-file" ? "no progress.md in the repo"
                : p.status === "nothing-new" ? "no new next steps"
                : `error: ${p.error}`}
            </small>
            {p.added && p.added.length > 0 && <ul>{p.added.map((t) => <li key={t.id}>{t.title} <small className={styles.muted}>· {t.due_on}</small></li>)}</ul>}
          </li>
        ))}
      </ul>
    </article>
  );
}

function TimeBlocks({ businesses, blocks, onChanged, onError }: {
  businesses: Business[]; blocks: Block[]; onChanged: () => Promise<void>; onError: (m: string) => void;
}) {
  const [days, setDays] = useState<number[]>([1, 3]);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("12:00");
  const [business, setBusiness] = useState("");
  const [label, setLabel] = useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!days.length) return onError("Pick at least one day.");
    if (end <= start) return onError("End must be after start.");
    try {
      for (const d of days) await officeInsert("office_time_blocks", { weekday: d, start_time: start, end_time: end, business_id: business || null, label: label.trim() || null });
      setLabel("");
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not add the block.");
    }
  }
  return (
    <article className={styles.card}>
      <h2>Time blocks</h2>
      <p className={styles.muted}>Standing hours for each business, shown as shaded bands on the Day and Week views. The daily planner puts that business’s work inside its block.</p>
      <ul className={styles.plainList}>
        {blocks.map((b) => (
          <li key={b.id} className={styles.reminderRow}>
            <div>
              <strong><a href={`/office/schedule/block/${b.id}`}>{DOW[b.weekday - 1]} {twelve(b.start_time.slice(0, 5))}–{twelve(b.end_time.slice(0, 5))}</a></strong>
              <span className={styles.taskMeta}><BizTag business={businesses.find((x) => x.id === b.business_id)} />{b.label && <small className={styles.muted}>{b.label}</small>}</span>
            </div>
            <button type="button" className={styles.linkButton} onClick={async () => { await officeDelete("office_time_blocks", b.id); await onChanged(); }}>Remove</button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className={styles.blockForm}>
        <fieldset className={styles.dayPicker}>
          <legend>Days</legend>
          {DOW.map((d, i) => (
            <label key={d}><input type="checkbox" checked={days.includes(i + 1)} onChange={(e) => setDays((v) => (e.target.checked ? [...v, i + 1] : v.filter((x) => x !== i + 1)))} />{d}</label>
          ))}
        </fieldset>
        <div className={styles.formGrid}>
          <label className={styles.field}>From<input type="time" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
          <label className={styles.field}>To<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} required /></label>
          <BusinessSelect businesses={businesses} value={business} onChange={setBusiness} noneLabel="Any (general)" />
          <label className={styles.field}>Label<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Deep work" /></label>
        </div>
        <div className={styles.rowEnd}><button className="button button-primary" type="submit">Add block</button></div>
      </form>
    </article>
  );
}
