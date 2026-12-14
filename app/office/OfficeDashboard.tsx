"use client";
// The Office home: who's active, what's being built, what's on today, and a door into every department.
// Every number is read live from the database; a part that can't load shows "—" instead of a guess.
import { useEffect, useMemo, useState } from "react";
import styles from "./office.module.css";
import { BizTag } from "./components";
import { useBusinesses } from "./useBusinesses";
import { useOfficeRole } from "./useOfficeRole";
import { api } from "../factory/connections/session";
import { endOfOfficeDay, eventHref, reminderHref, taskHref, officeRest, officeToday, prettyDateTime, shiftDate, type Reminder, type Task, REMINDER_SELECT, TASK_SELECT } from "./lib/client";

type Account = { user_id: string; email: string; created_at: string; last_sign_in_at: string | null; credits: number; account_status: string };
type Project = { id: string; slug: string; name: string; stage: string; progress: number | null; project_type: string | null; updated_at: string };
type Build = { id: string; business_name: string; industry: string; status: string; current_step: number; last_active_at: string; project_slug: string | null };
type Member = { email: string; name: string | null; role: string; active: boolean; last_seen_at: string | null };
type CalEvent = { id: string; day: string; summary: string; allDay: boolean; start: string; end: string; htmlLink: string; location?: string | null };
type OfficeRun = { ok: boolean; cost_usd: number; created_at: string };
type FactoryRun = { status: string; created_at: string; credits_charged: number | null };
type Site = { id: string; name: string; website: string | null; status: string };
type Invoice = { kind: string; status: string; balance_cents: number; due_date: string | null };

type Data = {
  accounts: Account[] | null;
  projects: Project[] | null;
  builds: Build[] | null;
  members: Member[] | null;
  events: CalEvent[] | null;
  calNote: string | null;
  tasks: Task[] | null;
  reminders: Reminder[] | null;
  officeRuns: OfficeRun[] | null;
  factoryRuns: FactoryRun[] | null;
  queuedPosts: number | null;
  sites: Site[] | null;
  invoices: Invoice[] | null;
};

const DAY = 86_400_000;
const since = (iso: string | null, days: number) => !!iso && Date.now() - new Date(iso).getTime() < days * DAY;
const soft = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const n = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString());
const isoDow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
const STAGE_ORDER = ["discovery", "architecture", "prototype", "testing", "production"];

export default function OfficeDashboard() {
  const role = useOfficeRole();
  const owner = role === "owner";
  const { businesses } = useBusinesses();
  const byId = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);
  const today = officeToday();
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    void (async () => {
      const weekStart = shiftDate(today, 1 - isoDow(today));
      const weekAgo = new Date(Date.now() - 7 * DAY).toISOString();
      const eod = endOfOfficeDay(today);
      const [accounts, projects, builds, members, cal, tasks, reminders, officeRuns, factoryRuns, posts, sites, invoices] = await Promise.all([
        owner ? soft(officeRest<Account[]>("rpc/factory_admin_accounts", { method: "POST", body: "{}" })) : null,
        owner ? soft(officeRest<Project[]>("factory_projects?select=id,slug,name,stage,progress,project_type,updated_at&stage=neq.archived&order=updated_at.desc&limit=500")) : null,
        owner ? soft(officeRest<Build[]>("rpc/factory_admin_onboarding_builds", { method: "POST", body: JSON.stringify({ p_limit: 200 }) })) : null,
        owner ? soft(officeRest<Member[]>("office_members?select=email,name,role,active,last_seen_at&order=created_at.asc")) : null,
        soft(api<{ events: CalEvent[]; note: string | null }>(`/api/office/schedule?start=${weekStart}`)),
        soft(officeRest<Task[]>(`office_tasks?status=eq.todo&due_on=lte.${today}&select=${TASK_SELECT}&order=due_on.asc,priority.asc&limit=50`)),
        soft(officeRest<Reminder[]>(`office_reminders?status=eq.pending&remind_at=lte.${encodeURIComponent(eod)}&select=${REMINDER_SELECT}&order=remind_at.asc&limit=50`)),
        owner ? soft(officeRest<OfficeRun[]>(`office_agent_runs?created_at=gte.${encodeURIComponent(weekAgo)}&select=ok,cost_usd,created_at&limit=2000`)) : null,
        owner ? soft(officeRest<FactoryRun[]>(`factory_agent_runs?created_at=gte.${encodeURIComponent(weekAgo)}&select=status,created_at,credits_charged&limit=2000`)) : null,
        soft(officeRest<{ id: string }[]>("office_publications?status=eq.queued&select=id&limit=500")),
        soft(officeRest<Site[]>("office_businesses?select=id,name,website,status&order=sort_order.asc")),
        owner ? soft(officeRest<Invoice[]>("bill_invoices?select=kind,status,balance_cents,due_date&status=in.(sent,partial)&limit=500")) : null,
      ]);
      setD({
        accounts, projects, builds, members,
        events: cal ? cal.events.filter((e) => e.day === today) : null,
        calNote: cal?.note ?? (cal ? null : "Calendar unavailable."),
        tasks, reminders, officeRuns, factoryRuns,
        queuedPosts: posts ? posts.length : null,
        sites, invoices,
      });
    })();
  }, [today, owner]);

  if (!d) return <section className={`${styles.page} ${styles.pageWide}`}><p className={styles.muted}>Loading the dashboard…</p></section>;

  // ---- derived numbers ----
  const accounts = d.accounts ?? [];
  const active7 = accounts.filter((a) => since(a.last_sign_in_at, 7)).length;
  const active30 = accounts.filter((a) => since(a.last_sign_in_at, 30)).length;
  const new30 = accounts.filter((a) => since(a.created_at, 30)).length;
  const recentUsers = [...accounts].filter((a) => a.last_sign_in_at).sort((a, b) => (b.last_sign_in_at || "").localeCompare(a.last_sign_in_at || "")).slice(0, 6);
  const projects = d.projects ?? [];
  const movedThisWeek = projects.filter((p) => since(p.updated_at, 7));
  const byStage = STAGE_ORDER.map((s) => [s, projects.filter((p) => p.stage === s).length] as const);
  const openBuilds = (d.builds ?? []).filter((b) => b.status !== "completed" && since(b.last_active_at, 14));
  const team = (d.members ?? []).filter((m) => m.active);
  const runs = (d.officeRuns?.length ?? 0) + (d.factoryRuns?.length ?? 0);
  const failedRuns = (d.officeRuns ?? []).filter((r) => !r.ok).length + (d.factoryRuns ?? []).filter((r) => r.status === "failed").length;
  const aiCost = (d.officeRuns ?? []).reduce((s, r) => s + Number(r.cost_usd || 0), 0);
  const overdueTasks = (d.tasks ?? []).filter((t) => t.due_on && t.due_on < today);
  const liveSites = (d.sites ?? []).filter((s) => s.website && s.status !== "parked");
  const outstanding = (d.invoices ?? []).filter((i) => i.kind === "invoice").reduce((s, i) => s + Number(i.balance_cents || 0), 0);
  const overdueInvoices = (d.invoices ?? []).filter((i) => i.kind === "invoice" && i.due_date && i.due_date < today).length;

  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={styles.pageHeader}>
        <span className="product-tag">The Office · {new Date(`${today}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>
        <h1>Dashboard</h1>
        <p>Who&apos;s active, what&apos;s being built, what&apos;s on today, and a way into every part of the Office.</p>
      </header>

      {owner && (
        <div className={styles.tiles}>
          <a className={styles.tile} href="/office/factory-accounts">
            <small>Active users</small>
            <strong>{d.accounts ? n(active7) : "—"}</strong>
            <span>{d.accounts ? `signed in this week · ${active30} this month · ${accounts.length} accounts` : "Accounts unavailable"}</span>
          </a>
          <a className={styles.tile} href="/office/factory">
            <small>Active projects</small>
            <strong>{d.projects ? n(projects.length) : "—"}</strong>
            <span>{d.projects ? `${movedThisWeek.length} moved this week` : "Projects unavailable"}</span>
          </a>
          <a className={styles.tile} href="/office/onboarding-builds">
            <small>Onboarding now</small>
            <strong>{d.builds ? n(openBuilds.length) : "—"}</strong>
            <span>{d.accounts ? `builds active in 14 days · ${new30} new accounts this month` : "builds active in 14 days"}</span>
          </a>
          <a className={`${styles.tile} ${failedRuns ? styles.tileWarn : ""}`} href="/office/agents">
            <small>Agent work (7 days)</small>
            <strong>{d.officeRuns || d.factoryRuns ? n(runs) : "—"}</strong>
            <span>{failedRuns ? `${failedRuns} failed · ` : ""}${aiCost.toFixed(2)} Office AI cost</span>
          </a>
        </div>
      )}

      <div className={styles.twoCol} style={{ marginTop: 0 }}>
        {owner ? (
          <div className={styles.card}>
            <div className={styles.cardHead}>
              <h2>Active projects</h2>
              <a className={styles.smallLink} href="/office/factory">All projects →</a>
            </div>
            {d.projects ? (
              <>
                <p>{byStage.filter(([, c]) => c).map(([s, c]) => `${c} ${s}`).join(" · ") || "No active projects."}</p>
                <ul className={styles.plainList}>
                  {projects.slice(0, 7).map((p) => (
                    <li key={p.id}>
                      <a href={`/factory/projects/${encodeURIComponent(p.slug)}`}><strong>{p.name}</strong></a>
                      <small>{p.stage}{p.progress != null ? ` · ${p.progress}%` : ""} · updated {prettyDateTime(p.updated_at)}</small>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p>Projects could not be loaded.</p>}
          </div>
        ) : null}

        {owner ? (
          <div className={styles.card}>
            <div className={styles.cardHead}>
              <h2>Active users</h2>
              <a className={styles.smallLink} href="/office/factory-accounts">All accounts →</a>
            </div>
            {d.accounts ? (
              <>
                <p>{active7} signed in this week, {active30} this month, {new30} new this month.</p>
                <ul className={styles.plainList}>
                  {recentUsers.map((a) => (
                    <li key={a.user_id}>
                      <strong>{a.email}</strong>
                      <small>last sign-in {prettyDateTime(a.last_sign_in_at!)} · {Number(a.credits).toLocaleString()} credits{a.account_status !== "active" ? ` · ${a.account_status}` : ""}</small>
                    </li>
                  ))}
                </ul>
                {d.members && <p><small>Team: {team.length ? team.map((m) => `${m.name || m.email} (${m.role})`).join(", ") : "just you"} · <a className={styles.smallLink} href="/office/team">Team</a></small></p>}
              </>
            ) : <p>Accounts could not be loaded.</p>}
          </div>
        ) : null}

        <div className={styles.card}>
          <div className={styles.cardHead}>
            <h2>Today</h2>
            <a className={styles.smallLink} href="/office/today">Open today&apos;s plan →</a>
          </div>
          <strong>Calendar</strong>
          {d.events && d.events.length ? (
            <ul className={styles.plainList}>
              {d.events.map((e) => (
                <li key={e.id}><span>{e.allDay ? "All day" : `${e.start}–${e.end}`} · <a href={eventHref(e)}>{e.summary}</a></span></li>
              ))}
            </ul>
          ) : <p>{d.calNote || "Nothing on the calendar today."}</p>}
          <strong>Due today{overdueTasks.length ? ` · ${overdueTasks.length} overdue` : ""}</strong>
          {d.tasks && d.tasks.length ? (
            <ul className={styles.plainList}>
              {d.tasks.slice(0, 6).map((t) => (
                <li key={t.id}><span><a href={taskHref(t.id)}>{t.title}</a> {t.business_id && <BizTag business={byId.get(t.business_id)} />}</span><small>{t.due_on && t.due_on < today ? `overdue since ${t.due_on}` : "due today"}</small></li>
              ))}
            </ul>
          ) : <p>{d.tasks ? "No tasks due." : "Tasks unavailable."}</p>}
          {d.reminders && d.reminders.length > 0 && (
            <>
              <strong>Reminders</strong>
              <ul className={styles.plainList}>
                {d.reminders.slice(0, 5).map((r) => <li key={r.id}><span><a href={reminderHref(r.id)}>{r.title}</a></span><small>{prettyDateTime(r.remind_at)}</small></li>)}
              </ul>
            </>
          )}
        </div>

        {owner && (
          <div className={styles.card}>
            <div className={styles.cardHead}>
              <h2>Onboarding in progress</h2>
              <a className={styles.smallLink} href="/office/onboarding-builds">All builds →</a>
            </div>
            {d.builds ? (
              openBuilds.length ? (
                <ul className={styles.plainList}>
                  {openBuilds.slice(0, 6).map((b) => (
                    <li key={b.id}>
                      <strong>{b.business_name}</strong>
                      <small>{b.industry.replaceAll("_", " ")} · step {b.current_step + 1} of 8 · active {prettyDateTime(b.last_active_at)}</small>
                    </li>
                  ))}
                </ul>
              ) : <p>No onboarding builds active in the last two weeks.</p>
            ) : <p>Builds could not be loaded.</p>}
          </div>
        )}
      </div>

      <h2 className={styles.sectionTitle}>Departments</h2>
      <div className={styles.moduleGrid}>
        <Dept href="/office/schedule" tag="Calendar" title="Calendar" line={d.events ? `${d.events.length} event${d.events.length === 1 ? "" : "s"} today` : "Google Calendar and time blocks"} />
        <Dept href="/office/scheduler" tag="Scheduler" title="Scheduler" line={d.queuedPosts != null ? `${d.queuedPosts} post${d.queuedPosts === 1 ? "" : "s"} queued · automatic jobs, recurring work` : "Automatic jobs and recurring work"} />
        {owner && <Dept href="/office/sites" tag="Site management" title="Sites" line={d.sites ? `${liveSites.length} live sites · ${(d.sites ?? []).length} businesses` : "Websites, previews and deployments"} />}
        {owner && <Dept href="/office/agents" tag="Agentic Workforce" title="Agents" line={d.officeRuns || d.factoryRuns ? `${runs} runs this week${failedRuns ? ` · ${failedRuns} failed` : ""}` : "Agent runs, premium agents, assistant"} warn={failedRuns > 0} />}
        {owner && <Dept href="/office/billing" tag="Accounting" title="Accounting" line={d.invoices ? `${money(outstanding)} outstanding${overdueInvoices ? ` · ${overdueInvoices} overdue` : ""}` : "Books, billing, expenses, credits"} warn={overdueInvoices > 0} />}
        {!owner && <Dept href="/office/assistant" tag="Agentic Workforce" title="Schedule assistant" line="Drafts messages for approval" />}
        <Dept href="/office/settings" tag="Settings" title="Settings" line={owner ? "Preferences, businesses, team, connections" : "Preferences and businesses"} />
      </div>
    </section>
  );
}

function Dept({ href, tag, title, line, warn }: { href: string; tag: string; title: string; line: string; warn?: boolean }) {
  return (
    <a className={styles.moduleCard} href={href} style={warn ? { borderColor: "#f3b4b4" } : undefined}>
      <span className="product-tag">{tag}</span>
      <strong>{title}</strong>
      <p>{line}</p>
    </a>
  );
}
