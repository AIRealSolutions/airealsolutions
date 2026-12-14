"use client";
// Everything that runs on a schedule, in one place: the automatic jobs, posts waiting to go out,
// recurring tasks and reminders, the next week of reminders, and the standing weekly time blocks.
import { useEffect, useMemo, useState } from "react";
import styles from "../office.module.css";
import { BizTag, ErrorBox } from "../components";
import { useBusinesses } from "../useBusinesses";
import { useOfficeRole } from "../useOfficeRole";
import { officeRest, officeToday, prettyDateTime, RECURRENCES, REMINDER_SELECT, TASK_SELECT, type Reminder, type Task } from "../lib/client";

type Post = { id: string; provider: string; account_name: string | null; status: string; publish_at: string | null; error: string | null };
type Block = { id: string; business_id: string | null; weekday: number; start_time: string; end_time: string; label: string | null };
type Evidence = { planner: string | null; weekly: string | null; reminderPing: string | null; postSent: string | null };

const WEEKDAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const recurrenceLabel = (r: string) => RECURRENCES.find((x) => x.value === r)?.label ?? r;
const hm = (t: string) => t.slice(0, 5);
const soft = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
const latest = async (path: string, field: string) => {
  const rows = await soft(officeRest<Record<string, string | null>[]>(path));
  return rows?.[0]?.[field] ?? null;
};

export default function SchedulerBoard() {
  const role = useOfficeRole();
  const owner = role === "owner";
  const { businesses } = useBusinesses();
  const byId = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [ev, setEv] = useState<Evidence | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const weekOut = new Date(Date.now() + 7 * 86_400_000).toISOString();
    void Promise.all([
      officeRest<Post[]>("office_publications?status=in.(queued,processing,failed)&select=id,provider,account_name,status,publish_at,error&order=publish_at.asc.nullsfirst&limit=100"),
      officeRest<Task[]>(`office_tasks?status=eq.todo&recurrence=neq.none&select=${TASK_SELECT}&order=due_on.asc.nullslast&limit=200`),
      officeRest<Reminder[]>(`office_reminders?status=eq.pending&or=(recurrence.neq.none,remind_at.lte.${encodeURIComponent(weekOut)})&select=${REMINDER_SELECT}&order=remind_at.asc&limit=200`),
      officeRest<Block[]>("office_time_blocks?select=id,business_id,weekday,start_time,end_time,label&order=weekday.asc,start_time.asc"),
    ]).then(([p, t, r, b]) => { setPosts(p); setTasks(t); setReminders(r); setBlocks(b); }, (e) => setError(e instanceof Error ? e.message : String(e)));
    // Evidence that each automatic job is running: the newest thing it leaves behind.
    void Promise.all([
      latest("office_agent_runs?agent=eq.daily-planner&select=created_at&order=created_at.desc&limit=1", "created_at"),
      latest("office_agent_runs?agent=eq.plan-drafter&select=created_at&order=created_at.desc&limit=1", "created_at"),
      latest("office_reminders?notified_at=not.is.null&select=notified_at&order=notified_at.desc&limit=1", "notified_at"),
      latest("office_publications?published_at=not.is.null&select=published_at&order=published_at.desc&limit=1", "published_at"),
    ]).then(([planner, weekly, reminderPing, postSent]) => setEv({ planner, weekly, reminderPing, postSent }));
  }, []);

  const today = officeToday();
  const recurringReminders = (reminders ?? []).filter((r) => r.recurrence !== "none");
  const upcoming = (reminders ?? []).filter((r) => r.recurrence === "none");
  const seen = (iso: string | null | undefined) => (ev ? (iso ? `last seen ${prettyDateTime(iso)}` : "nothing recorded yet") : "checking…");

  const jobs = [
    { name: "Every 10 minutes", when: "Every 10 minutes, all day (Supabase pg_cron)", does: "Sends scheduled posts, pings phones for reminders that came due, alerts on failed posts, refreshes post results.",
      evidence: `Reminder ping ${seen(ev?.reminderPing)} · post sent ${seen(ev?.postSent)}` },
    { name: "Morning brief", when: "Weekdays, 11:15 UTC (6:15 a.m. Eastern in winter, 7:15 in summer)", does: "Pulls each repo's next steps, drafts today's plan and sends the morning email and phone push.",
      evidence: `Daily planner ${seen(ev?.planner)}`, href: "/office/today" },
    { name: "Weekly review", when: "Sundays, 23:05 UTC", does: "Sunday review of the week and draft of next week's plan.",
      evidence: `Plan drafter ${seen(ev?.weekly)}`, href: "/office/goals" },
  ];

  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={styles.pageHeader}>
        <span className="product-tag">Scheduler</span>
        <h1>Scheduler</h1>
        <p>Everything that happens on its own clock: the Office&apos;s automatic jobs, posts waiting to go out, recurring work and the next week of reminders.</p>
      </header>
      {error && <ErrorBox message={error} />}

      <h2 className={styles.sectionTitle}>Automatic jobs</h2>
      <div className={styles.card}>
        <table className={styles.table}>
          <thead><tr><th>Job</th><th>When</th><th>What it does</th><th>Is it running?</th></tr></thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.name}>
                <td><strong>{j.href ? <a href={j.href}>{j.name}</a> : j.name}</strong></td>
                <td>{j.when}</td>
                <td>{j.does}</td>
                <td><small>{j.evidence}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
        {owner && <p><small>Schedules live in Supabase pg_cron (every 10 minutes) and vercel.json (morning and weekly). Times shown are the server clock.</small></p>}
      </div>

      <div className={styles.twoCol}>
        <div className={styles.card}>
          <div className={styles.cardHead}><h2>Scheduled posts</h2><a className={styles.smallLink} href="/office/studio">Content Studio →</a></div>
          {posts == null ? <p className={styles.muted}>Loading…</p> : posts.length === 0 ? <p>No posts waiting to go out.</p> : (
            <ul className={styles.plainList}>
              {posts.map((p) => (
                <li key={p.id}>
                  <span><span className={styles.statusPill} style={p.status === "failed" ? { background: "#fde2e2", color: "#8a1c1c" } : undefined}>{p.status}</span> {p.provider}{p.account_name ? ` · ${p.account_name}` : ""}</span>
                  <small>{p.publish_at ? prettyDateTime(p.publish_at) : "as soon as possible"}{p.error ? ` · ${p.error}` : ""}</small>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.card}>
          <div className={styles.cardHead}><h2>Reminders, next 7 days</h2><a className={styles.smallLink} href="/office/reminders">Reminders →</a></div>
          {reminders == null ? <p className={styles.muted}>Loading…</p> : upcoming.length === 0 ? <p>No one-time reminders in the next week.</p> : (
            <ul className={styles.plainList}>
              {upcoming.map((r) => (
                <li key={r.id}><span><a href={`/office/schedule/reminder/${r.id}`}>{r.title}</a> {r.business_id && <BizTag business={byId.get(r.business_id)} />}</span><small>{prettyDateTime(r.remind_at)}</small></li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.card}>
          <div className={styles.cardHead}><h2>Recurring work</h2><a className={styles.smallLink} href="/office/tasks">Tasks →</a></div>
          {tasks == null || reminders == null ? <p className={styles.muted}>Loading…</p> : tasks.length + recurringReminders.length === 0 ? <p>No recurring tasks or reminders. Set “Repeats” on a task or reminder to add one.</p> : (
            <ul className={styles.plainList}>
              {tasks.map((t) => (
                <li key={t.id}>
                  <span><a href={`/office/schedule/task/${t.id}`}>{t.title}</a> {t.business_id && <BizTag business={byId.get(t.business_id)} />}</span>
                  <small>Task · {recurrenceLabel(t.recurrence)}{t.due_on ? ` · next ${t.due_on < today ? `overdue since ${t.due_on}` : t.due_on}` : ""}</small>
                </li>
              ))}
              {recurringReminders.map((r) => (
                <li key={r.id}>
                  <span><a href={`/office/schedule/reminder/${r.id}`}>{r.title}</a> {r.business_id && <BizTag business={byId.get(r.business_id)} />}</span>
                  <small>Reminder · {recurrenceLabel(r.recurrence)} · next {prettyDateTime(r.remind_at)}</small>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.card}>
          <div className={styles.cardHead}><h2>Weekly time blocks</h2><a className={styles.smallLink} href="/office/schedule">Edit in Calendar →</a></div>
          {blocks == null ? <p className={styles.muted}>Loading…</p> : blocks.length === 0 ? <p>No standing time blocks yet. Add them in Calendar to reserve hours for each business.</p> : (
            <ul className={styles.plainList}>
              {blocks.map((b) => (
                <li key={b.id}>
                  <span><a href={`/office/schedule/block/${b.id}`}>{WEEKDAYS[b.weekday]} {hm(b.start_time)}–{hm(b.end_time)} {b.label ?? ""}</a> {b.business_id && <BizTag business={byId.get(b.business_id)} />}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
