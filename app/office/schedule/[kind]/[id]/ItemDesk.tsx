"use client";
// A schedule item opened up into a workspace: edit its details, tick off a checklist, run a focus timer,
// hand it to the AI agent (with one-click jobs suited to the item), and jump to the sites that help finish it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "../../../office.module.css";
import { BizTag, BusinessSelect, ErrorBox, PriorityDot } from "../../../components";
import { useBusinesses } from "../../../useBusinesses";
import { Approvals } from "../../../assistant/AssistantBoard";
import { findLinks, LinkedText, Sources, type FoundLink } from "../../../LinkedText";
import { findSql, PLATFORM_DB, RichText, SqlBlock, SqlLibrary, SqlRef, type DbTarget } from "../../../SqlTools";
import { api } from "../../../../factory/connections/session";
import {
  officeDelete, officePatch, officeRest, officeRpc, officeToday, prettyDate, prettyDateTime, shiftDate,
  OFFICE_TZ, RECURRENCES, SUPABASE_URL, REMINDER_SELECT, TASK_SELECT, type Business, type Recurrence, type Reminder, type Task,
} from "../../../lib/client";

export type ItemKind = "task" | "reminder" | "block" | "event";
type Block = { id: string; business_id: string | null; weekday: number; start_time: string; end_time: string; label: string | null };
type CalEvent = { summary: string; day: string; start: string; end: string; location: string; htmlLink: string; allDay: boolean };
type ChatItem =
  | { kind: "user"; id: string; text: string; at: string }
  | { kind: "assistant"; id: string; text: string; at: string; sources?: FoundLink[] }
  | { kind: "tool"; id: string; label: string; detail: string; ok: boolean; url?: string };
type Link = { label: string; href: string; hint?: string; save?: boolean };
type MiniTask = { id: string; title: string; status: string; due_on: string | null; priority: 1 | 2 | 3 };

const UUID = /^[0-9a-f-]{36}$/i;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const KIND_LABEL: Record<ItemKind, string> = { task: "Task", reminder: "Reminder", block: "Time block", event: "Calendar event" };
const twelve = (t: string) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/** "YYYY-MM-DDTHH:MM" on the Office clock → ISO instant. */
function officeLocalToIso(local: string): string {
  const off = new Intl.DateTimeFormat("en-US", { timeZone: OFFICE_TZ, timeZoneName: "longOffset" })
    .formatToParts(new Date(`${local.slice(0, 10)}T12:00:00Z`)).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "-05:00";
  return new Date(`${local}:00${off || "+00:00"}`).toISOString();
}
/** ISO instant → "YYYY-MM-DDTHH:MM" on the Office clock (for datetime-local inputs). */
function isoToOfficeLocal(iso: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: OFFICE_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

// ---- checklist lives in the notes as markdown "- [ ] item" lines ---------------------------------------------

const CHECK = /^\s*[-*] \[( |x|X)\] (.+)$/;
type CheckItem = { line: number; done: boolean; text: string };
const parseChecklist = (notes: string): CheckItem[] =>
  notes.split("\n").flatMap((l, i) => { const m = l.match(CHECK); return m ? [{ line: i, done: m[1] !== " ", text: m[2] }] : []; });

// ---- links that help finish the item ---------------------------------------------------------------------------

const has = (text: string, words: RegExp) => words.test(text.toLowerCase());
const q = encodeURIComponent;

function smartLinks(title: string, notes: string, location: string, business: Business | undefined, kind: ItemKind, day: string | null): { group: string; links: Link[] }[] {
  const text = `${title} ${notes} ${business?.name || ""} ${business?.category || ""}`;
  const groups: { group: string; links: Link[] }[] = [];
  const place = location || "";

  const realEstate = has(text, /\b(hud|bid|fha|reo|listing|showing|buyer|seller|closing|offer|house|home|property|mls|appraisal|inspection|escrow|lightkeeper|realty|findanchome|earnest|due diligence)\b/);
  const hud = has(text, /\b(hud|fha|reo|bid|case ?#|case number|usahudhomes|asset manager)\b/);
  const legislature = has(text, /\b(bill|hb ?\d|sb ?\d|house bill|senate bill|general assembly|ncga|legislat|committee|ncissues|statute|session law)\b/);
  const cemetery = has(text, /\b(cemetery|plot|burial|interment|columbarium|grave|memorial)\b/);
  const marketing = has(text, /\b(post|video|reel|content|social|facebook|instagram|youtube|tiktok|blog|newsletter|marketing|ad)\b/);
  const money = has(text, /\b(invoice|receipt|expense|tax|bookkeep|bank|payment|pay|bill pay|1099|quickbooks|budget)\b/);
  const people = has(text, /\b(call|email|follow ?up|text|meet|meeting|client|lead|prospect|contact|reply)\b/);

  if (hud) groups.push({ group: "HUD homes", links: [
    { label: "HUD Home Store (NC listings & bids)", href: "https://www.hudhomestore.gov/searchresult?citystate=NC", hint: "Search listings, bid results, period deadlines" },
    { label: "USAHUDhomes.com", href: "https://www.usahudhomes.com/", hint: "Your referral partner site" },
    { label: "HUD REO buyer resources", href: "https://www.hud.gov/topics/homes_for_sale", hint: "Program rules, $100-down, Good Neighbor Next Door" },
    { label: "FHA loan limits (NC)", href: "https://entp.hud.gov/idapp/html/hicostlook.cfm", hint: "Look up the county limit" },
  ] });
  if (realEstate) groups.push({ group: "Real estate", links: [
    { label: "FindANCHome.com", href: "https://findanchome.com/", hint: "Your Southeastern NC search site" },
    { label: place ? `Zillow: ${place}` : "Zillow (Southeastern NC)", href: `https://www.zillow.com/homes/${q(place || "Wilmington, NC")}_rb/` },
    { label: "NC Real Estate Commission", href: "https://www.ncrec.gov/", hint: "Forms, license, rules" },
    { label: "NC Realtors standard forms", href: "https://www.ncrealtors.org/standard-forms/" },
    { label: "County tax & GIS lookup", href: `https://www.google.com/search?q=${q(`${place || "Brunswick County NC"} GIS parcel tax record`)}`, hint: "Owner, parcel, tax value" },
  ] });
  if (legislature) groups.push({ group: "NC General Assembly", links: [
    { label: "ncleg.gov bill lookup", href: `https://www.ncleg.gov/Search/BillText/2025?searchText=${q(title)}`, hint: "Bill text, history, votes" },
    { label: "Committee calendars", href: "https://www.ncleg.gov/LegislativeCalendar", hint: "What's scheduled this week" },
    { label: "NCIssues.com", href: "https://ncissues.com/", hint: "Your watchdog site" },
  ] });
  if (cemetery) groups.push({ group: "Cemetery work", links: [
    { label: "Find a Grave search", href: `https://www.findagrave.com/cemetery-browse?q=${q(place || title)}` },
    { label: "NC Cemetery Commission", href: "https://www.nccemeterycommission.com/" },
  ] });
  if (marketing) groups.push({ group: "Content", links: [
    { label: "Content Studio", href: "/office/studio", hint: "Draft, schedule and publish" },
    { label: "Library", href: "/office/library" },
  ] });
  if (money) groups.push({ group: "Money", links: [
    { label: "Accounting", href: "/office/accounting" },
    { label: "Expenses", href: "/office/expenses" },
  ] });

  const general: Link[] = [
    { label: `Google: “${title.slice(0, 40)}”`, href: `https://www.google.com/search?q=${q(title)}` },
    { label: "Search Gmail for this", href: `https://mail.google.com/mail/u/0/#search/${q(title.split(/\s+/).slice(0, 5).join(" "))}`, hint: "Related threads" },
  ];
  if (place) general.push({ label: `Directions: ${place.slice(0, 40)}`, href: `https://www.google.com/maps/dir/?api=1&destination=${q(place)}` });
  if (day) general.push({ label: "Google Calendar, that day", href: `https://calendar.google.com/calendar/r/day/${day.replace(/-/g, "/")}` });
  if (business?.website) general.push({ label: `${business.name} website`, href: business.website.startsWith("http") ? business.website : `https://${business.website}` });
  groups.unshift({ group: "Quick links", links: general });

  const office: Link[] = [
    { label: "Notebook", href: "/office/notes" },
    { label: "Assistant (all chats & settings)", href: "/office/assistant" },
  ];
  if (people) office.unshift({ label: "CRM: contacts & deals", href: "/office/crm" });
  if (kind === "task") office.push({ label: "All tasks", href: "/office/tasks" });
  if (kind === "reminder") office.push({ label: "All reminders", href: "/office/reminders" });
  if (business) office.push({ label: `${business.name} in the Incubator`, href: "/office/incubator" });
  groups.push({ group: "In the Office", links: office });
  return groups;
}

// ---- build & deploy: GitHub, Supabase and Vercel, always shown ---------------------------------------------------

type Infra = { repo: string | null; supabaseRef: string | null; vercelProject: string | null; vercelUrl: string | null; lastDeploy: string | null; lastDeployState: string | null };
const OFFICE_REPO = "AIRealSolutions/airealsolutions";
const OFFICE_SUPABASE_REF = SUPABASE_URL.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] || "xqdsmbyealtammgmpsqe";
const repoOf = (v: string | null | undefined) => {
  const m = (v || "").trim().match(/^(?:https?:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i);
  return m ? m[1] : null;
};
const https = (u: string | null) => (!u ? null : u.startsWith("http") ? u : `https://${u}`);

/** The business's repository, database and Vercel project, from its own settings and its Factory project. */
function useInfra(business: Business | undefined): Infra | null {
  const [infra, setInfra] = useState<Infra | null>(null);
  useEffect(() => {
    if (!business) { setInfra(null); return; }
    let live = true;
    (async () => {
      const biz = (await officeRest<{ repo?: string | null }[]>(`office_businesses?id=eq.${business.id}&select=repo&limit=1`).catch(() => []))[0];
      type Row = { github_repo: string | null; supabase_ref: string | null; vercel_project_name: string | null; vercel_url: string | null; last_deployment_url: string | null; last_deployment_state: string | null };
      const [fpi, fp] = business.factory_project_id ? await Promise.all([
        officeRest<Row[]>(`factory_project_infrastructure?project_id=eq.${business.factory_project_id}&select=github_repo,supabase_ref,vercel_project_name,vercel_url,last_deployment_url,last_deployment_state`).catch(() => [] as Row[]),
        officeRest<{ repository_url: string | null }[]>(`factory_projects?id=eq.${business.factory_project_id}&select=repository_url`).catch(() => []),
      ]) : [[] as Row[], [] as { repository_url: string | null }[]];
      const i = fpi[0];
      if (live) setInfra({
        repo: repoOf(biz?.repo) || repoOf(i?.github_repo) || repoOf(fp[0]?.repository_url),
        supabaseRef: i?.supabase_ref || null, vercelProject: i?.vercel_project_name || null,
        vercelUrl: https(i?.vercel_url || null), lastDeploy: https(i?.last_deployment_url || null), lastDeployState: i?.last_deployment_state || null,
      });
    })();
    return () => { live = false; };
  }, [business]);
  return infra;
}

function devLinks(title: string, notes: string, business: Business | undefined, infra: Infra | null): { group: string; links: Link[] }[] {
  const own = infra?.repo || null;
  const repo = own || OFFICE_REPO;
  const repoName = own ? repo : `${repo} (Office platform)`;
  const issueBody = `${notes ? `${notes.slice(0, 1500)}\n\n` : ""}From the Office schedule${business ? ` · ${business.name}` : ""}.`;
  const words = title.replace(/[^\w\s-]/g, " ").split(/\s+/).filter((w) => w.length > 3).slice(0, 4).join(" ");
  const github: Link[] = [
    { label: `Repo: ${repoName}`, href: `https://github.com/${repo}`, hint: own ? `${business?.name}'s code` : business ? `No repo set for ${business.name} — add one on Incubator → Repo sync` : undefined },
    { label: "New issue for this item", href: `https://github.com/${repo}/issues/new?${new URLSearchParams({ title: title.slice(0, 200), body: issueBody })}`, hint: "Pre-filled with the title and notes" },
    { label: "Issues", href: `https://github.com/${repo}/issues` },
    { label: "Pull requests", href: `https://github.com/${repo}/pulls` },
    { label: "Recent commits", href: `https://github.com/${repo}/commits` },
    { label: "Actions (builds & checks)", href: `https://github.com/${repo}/actions` },
  ];
  if (words) github.push({ label: `Search the code for “${words}”`, href: `https://github.com/search?${new URLSearchParams({ q: `repo:${repo} ${words}`, type: "code" })}` });
  if (own) github.push({ label: "Office platform repo", href: `https://github.com/${OFFICE_REPO}` });

  const sb = (ref: string, path: string) => `https://supabase.com/dashboard/project/${ref}${path}`;
  const supabase: Link[] = [];
  if (infra?.supabaseRef) supabase.push(
    { label: `${business?.name} database: tables`, href: sb(infra.supabaseRef, "/editor") },
    { label: `${business?.name} database: SQL editor`, href: sb(infra.supabaseRef, "/sql/new") },
    { label: `${business?.name} database: logs`, href: sb(infra.supabaseRef, "/logs/explorer") },
  );
  supabase.push(
    { label: "Office database: tables", href: sb(OFFICE_SUPABASE_REF, "/editor"), hint: "Tasks, reminders, notes, CRM" },
    { label: "Office database: SQL editor", href: sb(OFFICE_SUPABASE_REF, "/sql/new") },
    { label: "Office: users & sign-in", href: sb(OFFICE_SUPABASE_REF, "/auth/users") },
    { label: "Office: logs", href: sb(OFFICE_SUPABASE_REF, "/logs/explorer") },
    { label: "Office: scheduled jobs (pg_cron)", href: sb(OFFICE_SUPABASE_REF, "/integrations/cron/jobs") },
    { label: "All Supabase projects", href: "https://supabase.com/dashboard/projects" },
  );

  const vercel: Link[] = [];
  if (infra?.vercelUrl) vercel.push({ label: `Live: ${shortHost(infra.vercelUrl)}`, href: infra.vercelUrl });
  if (infra?.lastDeploy) vercel.push({ label: "Latest deployment", href: infra.lastDeploy, hint: infra.lastDeployState ? `State: ${infra.lastDeployState.toLowerCase()}` : undefined });
  vercel.push(
    { label: infra?.vercelProject ? `Vercel dashboard (project ${infra.vercelProject})` : "Vercel dashboard", href: "https://vercel.com/dashboard", hint: "Deployments, logs, env vars, domains" },
    { label: "Office: Sites & deployments", href: "/office/sites" },
  );
  return [{ group: "GitHub", links: github }, { group: "Supabase", links: supabase }, { group: "Vercel", links: vercel }];
}

// ---- one-click jobs for the agent -----------------------------------------------------------------------------

const ACTIONS: Record<ItemKind, { label: string; prompt: string }[]> = {
  task: [
    { label: "✦ Work on it", prompt: "Work on this task: do everything that can be done from here, save the deliverable to the Notebook with save_draft, note progress on the task, and tell me what is left for me." },
    { label: "Research it", prompt: "Research what I need to know to finish this task. Read real sources with web_search and web_fetch and save a short research brief (key facts, numbers, deadlines, source links) to the Notebook. Mark anything unconfirmed [to confirm]." },
    { label: "Write the deliverable", prompt: "Write the main deliverable this task calls for (listing description, letter, proposal, outline, script, summary - whatever fits) and save it with save_draft linked to this task." },
    { label: "Break into steps", prompt: "Break this task into concrete next steps with time estimates and due dates before the task's due date, using break_down_task. Tell me which step to do first." },
    { label: "Make a checklist", prompt: "Add a checklist to this task's notes with update_task add_note: put each step on its own line starting with \"- [ ] \" (5-10 short, concrete steps)." },
    { label: "Find time for it", prompt: "Check my schedule and find the best open slot before this task is due that fits its estimate. Put a work block on my calendar (no attendees) and tell me when." },
    { label: "Draft the email", prompt: "Draft the email this task needs. Search my inbox for the right person and thread first. Queue it for my approval." },
    { label: "Find related emails", prompt: "Search my inbox for emails related to this task and summarize what matters: who, what they asked, any dates or numbers, and what I still owe them." },
  ],
  event: [
    { label: "✦ Prep me", prompt: "Prepare me for this event: search my inbox for related emails, research the people, company, property or place involved, then save a one-page prep sheet (purpose, key facts, questions to ask, what to bring) to the Notebook." },
    { label: "Confirm by email", prompt: "Draft a short email confirming this event (time and place) to the other person. Find their address in my inbox. Queue it for approval." },
    { label: "Block travel & prep", prompt: "Look at my schedule around this event. If it has a location, estimate the drive from my usual area and block travel and 15 minutes of prep before it, if there's room. Tell me what you added." },
    { label: "Follow-up after", prompt: "Create a follow-up task for the next work day after this event (\"Follow up: <event>\") and a reminder 30 minutes before the event starts." },
    { label: "Meeting notes page", prompt: "Save a meeting-notes page for this event in the Notebook: attendees, agenda, decisions, action items (as \"- [ ] \" lines), and next meeting." },
    { label: "Reschedule options", prompt: "I may need to move this event. Find three good alternative slots in the next week that respect my settings, and draft (for approval) a polite reschedule email offering them." },
  ],
  reminder: [
    { label: "✦ Handle it", prompt: "Handle what this reminder is about as far as you can from here (research, drafts for approval, tasks), then tell me what is left for me." },
    { label: "Turn into a task", prompt: "Turn this reminder into a proper task with a due date, estimate and priority, and break it into steps if it is more than 30 minutes of work." },
    { label: "Draft the message", prompt: "If this reminder is about contacting someone, find them in my inbox and draft the email or text for my approval." },
    { label: "Research it", prompt: "Research what this reminder is about and save a short brief with sources to the Notebook." },
  ],
  block: [
    { label: "✦ Plan this block", prompt: "Look at my open tasks for this block's business and my schedule, and propose exactly what to do in the next occurrence of this block, in order, with times that fit inside it." },
    { label: "Fill it with tasks", prompt: "Set due dates on my highest-priority open tasks for this business so they land on the next occurrence of this block, without overfilling it. Tell me what you scheduled." },
    { label: "What's the focus?", prompt: "Based on this business's weekly focus, goals and open tasks, tell me the one outcome I should aim for in this block this week, and add it as a high-priority task if it isn't one already." },
    { label: "Is this block right?", prompt: "Review whether this standing block is the right length and day given my calendar, settings and the amount of open work for this business. Suggest changes; don't apply them until I say so." },
  ],
};

// ---- page ------------------------------------------------------------------------------------------------------

export default function ItemDesk({ kind, id }: { kind: ItemKind; id: string }) {
  const { businesses, error: bizError } = useBusinesses();
  const byId = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);
  const [task, setTask] = useState<Task | null>(null);
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [block, setBlock] = useState<Block | null>(null);
  const [event, setEvent] = useState<CalEvent | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [missing, setMissing] = useState(false);
  const [actionsVersion, setActionsVersion] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [agentLinks, setAgentLinks] = useState<FoundLink[]>([]);

  const load = useCallback(async () => {
    setError("");
    try {
      if (kind === "event") {
        const p = new URLSearchParams(window.location.search);
        setEvent({ summary: p.get("s") || "Calendar event", day: p.get("d") || officeToday(), start: p.get("st") || "", end: p.get("en") || "", location: p.get("loc") || "", htmlLink: p.get("link") || "", allDay: !p.get("st") });
        return;
      }
      if (!UUID.test(id)) { setMissing(true); return; }
      if (kind === "task") { const r = await officeRest<Task[]>(`office_tasks?id=eq.${id}&select=${TASK_SELECT}&limit=1`); setTask(r[0] || null); setMissing(!r[0]); }
      if (kind === "reminder") { const r = await officeRest<Reminder[]>(`office_reminders?id=eq.${id}&select=${REMINDER_SELECT}&limit=1`); setReminder(r[0] || null); setMissing(!r[0]); }
      if (kind === "block") { const r = await officeRest<Block[]>(`office_time_blocks?id=eq.${id}&select=id,business_id,weekday,start_time,end_time,label&limit=1`); setBlock(r[0] || null); setMissing(!r[0]); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this item.");
    }
  }, [kind, id]);
  useEffect(() => { void load(); }, [load, reloadKey]);
  const reload = () => setReloadKey((k) => k + 1);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setError(""); setMsg("");
    try { await fn(); if (done) setMsg(done); reload(); } catch (e) { setError(e instanceof Error ? e.message : "That did not work."); }
  };

  // A common view of whichever item this is.
  const nextBlockDay = (b: Block) => { const t = officeToday(); const dow = new Date(`${t}T12:00:00Z`).getUTCDay() || 7; return shiftDate(t, (b.weekday - dow + 7) % 7); };
  const view = task ? { title: task.title, notes: task.notes || "", business_id: task.business_id, day: task.due_on, location: "", when: task.due_on ? `Due ${prettyDate(task.due_on)}` : "No due date" }
    : reminder ? { title: reminder.title, notes: reminder.notes || "", business_id: reminder.business_id, day: isoToOfficeLocal(reminder.remind_at).slice(0, 10), location: "", when: prettyDateTime(reminder.remind_at) }
    : block ? { title: block.label || (block.business_id ? byId.get(block.business_id)?.name : null) || "Time block", notes: "", business_id: block.business_id, day: nextBlockDay(block), location: "", when: `Every ${DAYS[block.weekday - 1]} · ${twelve(block.start_time.slice(0, 5))}–${twelve(block.end_time.slice(0, 5))}` }
    : event ? { title: event.summary, notes: "", business_id: null, day: event.day, location: event.location, when: `${longDay(event.day)}${event.allDay ? " · all day" : ` · ${twelve(event.start)}–${twelve(event.end)}`}` }
    : null;
  const business = view?.business_id ? byId.get(view.business_id) : undefined;
  const infra = useInfra(business);
  // Where SQL for this item can go: the platform database, and the business's own database when it has one.
  const dbTargets = useMemo<DbTarget[]>(() => [
    PLATFORM_DB,
    ...(infra?.supabaseRef && infra.supabaseRef !== PLATFORM_DB.ref && business ? [{ label: `${business.name} database`, ref: infra.supabaseRef, keys: [business.slug, business.name, infra.supabaseRef] }] : []),
  ], [infra?.supabaseRef, business]);
  const notesSql = useMemo(() => findSql(view?.notes || ""), [view?.notes]);
  const notesSqlRefs = useMemo(() => [...new Set([...(view?.notes || "").matchAll(/\bdocs\/([\w.-]+\.sql)\b/g)].map((m) => m[1]))], [view?.notes]);
  const notesLinks = useMemo(() => findLinks(view?.notes || ""), [view?.notes]);

  const context = !view ? "" : kind === "task" ? `This is about my task "${view.title}" (task ${id}). Start by reading it with get_task.`
    : kind === "reminder" ? `This is about my reminder "${view.title}" for ${view.when}${business ? `, business ${business.slug}` : ""} (reminder ${id}).${view.notes ? ` Its notes: ${view.notes.slice(0, 1500)}` : ""}`
    : kind === "block" && block ? `This is about my standing time block every ${DAYS[block.weekday - 1]} ${block.start_time.slice(0, 5)}-${block.end_time.slice(0, 5)}${block.label ? ` "${block.label}"` : ""}${business ? ` for business ${business.slug}` : " (general, any business)"} (block ${id}). Its next occurrence is ${view.day}.`
    : `This is about my calendar event "${view.title}" on ${view.day}${event?.allDay ? " (all day)" : ` from ${event?.start} to ${event?.end}`}${view.location ? ` at ${view.location}` : ""} (event ${id}).`;

  if (missing) {
    return (
      <section className={`${styles.page} ${styles.pageWide}`}>
        <BackLink />
        <div className={styles.card}><h2>That item is gone</h2><p className={styles.muted}>It may have been completed, deleted, or moved.</p></div>
      </section>
    );
  }

  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <BackLink />
      <header className={`${styles.pageHeader} ${styles.headerRow}`}>
        <div>
          <span className="product-tag">{kind === "event" && id === "agenda" ? "Agenda item" : KIND_LABEL[kind]}</span>
          <h1 className={styles.itemTitle}>{task && <PriorityDot p={task.priority} />} {view?.title || "Loading…"}</h1>
          <p className={styles.itemMeta}>
            <span>{view?.when}</span>
            <BizTag business={business} />
            {task && task.status !== "todo" && <span className={styles.statusPill}>{task.status}</span>}
            {reminder && reminder.status !== "pending" && <span className={styles.statusPill}>{reminder.status}</span>}
            {(task?.recurrence ?? reminder?.recurrence ?? "none") !== "none" && <small className={styles.muted}>↻ {RECURRENCES.find((r) => r.value === (task?.recurrence ?? reminder?.recurrence))?.label}</small>}
          </p>
        </div>
        <div className={styles.headerActions}>
          {task && task.status === "todo" && <button className="button button-primary" onClick={() => run(() => officeRpc("office_complete_task", { p_task: task.id }), task.recurrence !== "none" ? "Done. The next one is scheduled." : "Marked done.")}>✓ Mark done</button>}
          {task && task.status !== "todo" && <button className="button button-secondary" onClick={() => run(() => officePatch("office_tasks", `id=eq.${task.id}`, { status: "todo", completed_at: null }), "Reopened.")}>Reopen</button>}
          {reminder && reminder.status === "pending" && <button className="button button-primary" onClick={() => run(() => officeRpc("office_complete_reminder", { p_reminder: reminder.id }), "Done.")}>✓ Done</button>}
          {event?.htmlLink && <a className="button button-secondary" href={event.htmlLink} target="_blank" rel="noopener noreferrer">Open in Google Calendar</a>}
        </div>
      </header>
      <ErrorBox message={bizError || error} />
      {msg && <div className={styles.note} role="status">{msg}</div>}

      <div className={styles.itemLayout}>
        <div className={styles.stack}>
          {task && <TaskDetails task={task} businesses={businesses} onSave={(c) => run(() => officePatch("office_tasks", `id=eq.${task.id}`, c), "Saved.")} onDrop={() => run(() => officePatch("office_tasks", `id=eq.${task.id}`, { status: "dropped" }), "Dropped.")} />}
          {reminder && <ReminderDetails reminder={reminder} businesses={businesses} onSave={(c) => run(() => officePatch("office_reminders", `id=eq.${reminder.id}`, c), "Saved.")} onDismiss={() => run(() => officePatch("office_reminders", `id=eq.${reminder.id}`, { status: "dismissed" }), "Dismissed.")} />}
          {block && <BlockDetails block={block} businesses={businesses} onSave={(c) => run(() => officePatch("office_time_blocks", `id=eq.${block.id}`, c), "Saved.")} onDelete={() => run(async () => { await officeDelete("office_time_blocks", block.id); window.location.href = "/office/schedule"; })} />}
          {event && <EventDetails event={event} />}

          {(task || reminder) && (
            <Checklist
              notes={view?.notes || ""}
              onSave={(notes) => run(() => officePatch(task ? "office_tasks" : "office_reminders", `id=eq.${id}`, { notes }))}
            />
          )}
          {task && <StepsAndDrafts task={task} />}
          {view && <AgentPanel itemKey={`${kind}.${id}`} kind={kind} context={context} targets={dbTargets} onLinks={setAgentLinks} onDone={() => { setActionsVersion((v) => v + 1); reload(); }} />}
          {(notesSql.length > 0 || notesSqlRefs.length > 0) && (
            <div className={styles.card}>
              <h2>SQL for this item</h2>
              <p className={styles.muted}>From the notes. Check the database, then Copy or Open in SQL editor.</p>
              {notesSql.map((q, i) => <SqlBlock key={i} sql={q} title={`SQL ${i + 1}`} targets={dbTargets} />)}
              {notesSqlRefs.map((f) => <div key={f}><SqlRef file={f} targets={dbTargets} /></div>)}
            </div>
          )}
          {view && <SqlLibrary targets={dbTargets} suggest={`${view.title} ${business?.slug || ""}`} />}
        </div>

        <aside className={styles.stack}>
          <FocusTimer canLog={Boolean(task || reminder)} onLog={(mins) => run(() => officePatch(task ? "office_tasks" : "office_reminders", `id=eq.${id}`, { notes: `${(view?.notes || "").trimEnd()}\n${`Focused ${mins}m on ${officeToday()}`}`.trim() }), `Logged ${mins} minutes.`)} />
          {view && (
            <LinksCard
              groups={[
                ...(agentLinks.length ? [{ group: "Suggested by the agent", links: agentLinks.map((l) => ({ label: l.title, href: l.url, hint: l.url.startsWith("http") ? shortHost(l.url) : undefined, save: Boolean(task || reminder) && !view.notes.includes(l.url) })) }] : []),
                ...(notesLinks.length ? [{ group: "Saved in your notes", links: notesLinks.map((l) => ({ label: l.title, href: l.url })) }] : []),
                ...smartLinks(view.title, view.notes, view.location, business, kind, view.day),
                ...devLinks(view.title, view.notes, business, infra),
              ]}
              onSave={(l) => run(() => officePatch(task ? "office_tasks" : "office_reminders", `id=eq.${id}`, { notes: `${view.notes.trimEnd()}${view.notes.trim() ? "\n" : ""}Link: [${l.label.replace(/[[\]]/g, "")}](${l.href})` }), "Link saved to the notes.")}
            />
          )}
          {view && business && <RelatedTasks business={business} exclude={kind === "task" ? id : ""} />}
          <Approvals version={actionsVersion} />
        </aside>
      </div>
    </section>
  );
}

/** Back to wherever the item was opened from (Today, Calendar, Tasks…), or the Calendar. */
function BackLink() {
  return (
    <a className={styles.smallLink} href="/office/schedule" onClick={(e) => { if (window.history.length > 1 && document.referrer.includes("/office")) { e.preventDefault(); window.history.back(); } }}>← Back</a>
  );
}

// ---- details -----------------------------------------------------------------------------------------------

function TaskDetails({ task, businesses, onSave, onDrop }: { task: Task; businesses: Business[]; onSave: (c: Partial<Task>) => void; onDrop: () => void }) {
  const [f, setF] = useState(task);
  useEffect(() => setF(task), [task]);
  const dirty = JSON.stringify(f) !== JSON.stringify(task);
  return (
    <form className={styles.card} onSubmit={(e) => { e.preventDefault(); onSave({ title: f.title.trim() || task.title, notes: f.notes || null, due_on: f.due_on || null, priority: f.priority, estimate_min: f.estimate_min || null, recurrence: f.recurrence, business_id: f.business_id || null }); }}>
      <div className={styles.cardHead}><h2>Details</h2><small className={styles.muted}>Source: {task.source}{task.completed_at ? ` · done ${prettyDateTime(task.completed_at)}` : ""}</small></div>
      <label className={styles.field}>Title<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <div className={styles.formGrid}>
        <label className={styles.field}>Due<input type="date" value={f.due_on || ""} onChange={(e) => setF({ ...f, due_on: e.target.value || null })} /></label>
        <label className={styles.field}>Priority
          <select value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) as 1 | 2 | 3 })}>
            <option value={1}>High</option><option value={2}>Normal</option><option value={3}>Low</option>
          </select>
        </label>
        <label className={styles.field}>Estimate (min)<input type="number" min={0} step={5} value={f.estimate_min ?? ""} onChange={(e) => setF({ ...f, estimate_min: e.target.value ? Number(e.target.value) : null })} /></label>
        <label className={styles.field}>Repeats
          <select value={f.recurrence} onChange={(e) => setF({ ...f, recurrence: e.target.value as Recurrence })}>{RECURRENCES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
        </label>
        <BusinessSelect businesses={businesses} value={f.business_id || ""} onChange={(v) => setF({ ...f, business_id: v || null })} />
      </div>
      <label className={styles.field}>Notes<textarea rows={6} value={f.notes || ""} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Details, links, progress. Lines starting with “- [ ] ” show up as a checklist." /></label>
      <div className={styles.rowEnd}>
        {task.status === "todo" && <button type="button" className={styles.linkButton} onClick={onDrop}>Drop task</button>}
        <button className="button button-primary" type="submit" disabled={!dirty}>Save</button>
      </div>
    </form>
  );
}

function ReminderDetails({ reminder, businesses, onSave, onDismiss }: { reminder: Reminder; businesses: Business[]; onSave: (c: object) => void; onDismiss: () => void }) {
  const [title, setTitle] = useState(reminder.title);
  const [notes, setNotes] = useState(reminder.notes || "");
  const [at, setAt] = useState(isoToOfficeLocal(reminder.remind_at));
  const [rec, setRec] = useState<Recurrence>(reminder.recurrence);
  const [biz, setBiz] = useState(reminder.business_id || "");
  useEffect(() => { setTitle(reminder.title); setNotes(reminder.notes || ""); setAt(isoToOfficeLocal(reminder.remind_at)); setRec(reminder.recurrence); setBiz(reminder.business_id || ""); }, [reminder]);
  const snooze = (ms: number) => onSave({ remind_at: new Date(Math.max(Date.now(), new Date(reminder.remind_at).getTime()) + ms).toISOString(), last_sent_at: null });
  const tomorrow9 = () => onSave({ remind_at: officeLocalToIso(`${shiftDate(officeToday(), 1)}T09:00`), last_sent_at: null });
  return (
    <form className={styles.card} onSubmit={(e) => { e.preventDefault(); onSave({ title: title.trim() || reminder.title, notes: notes || null, remind_at: officeLocalToIso(at), recurrence: rec, business_id: biz || null, last_sent_at: null }); }}>
      <h2>Details</h2>
      <label className={styles.field}>Title<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className={styles.formGrid}>
        <label className={styles.field}>When<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} required /></label>
        <label className={styles.field}>Repeats<select value={rec} onChange={(e) => setRec(e.target.value as Recurrence)}>{RECURRENCES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
        <BusinessSelect businesses={businesses} value={biz} onChange={setBiz} />
      </div>
      <label className={styles.field}>Notes<textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className={styles.rowEnd}>
        {reminder.status === "pending" && (
          <>
            <button type="button" className="button button-secondary" onClick={() => snooze(3600_000)}>Snooze 1h</button>
            <button type="button" className="button button-secondary" onClick={tomorrow9}>Tomorrow 9 AM</button>
            <button type="button" className={styles.linkButton} onClick={onDismiss}>Dismiss</button>
          </>
        )}
        <button className="button button-primary" type="submit">Save</button>
      </div>
    </form>
  );
}

function BlockDetails({ block, businesses, onSave, onDelete }: { block: Block; businesses: Business[]; onSave: (c: object) => void; onDelete: () => void }) {
  const [day, setDay] = useState(block.weekday);
  const [start, setStart] = useState(block.start_time.slice(0, 5));
  const [end, setEnd] = useState(block.end_time.slice(0, 5));
  const [label, setLabel] = useState(block.label || "");
  const [biz, setBiz] = useState(block.business_id || "");
  return (
    <form className={styles.card} onSubmit={(e) => { e.preventDefault(); if (end > start) onSave({ weekday: day, start_time: start, end_time: end, label: label.trim() || null, business_id: biz || null }); }}>
      <h2>Details</h2>
      <p className={styles.muted}>A standing weekly block. The daily planner puts this business&apos;s work inside it.</p>
      <div className={styles.formGrid}>
        <label className={styles.field}>Day<select value={day} onChange={(e) => setDay(Number(e.target.value))}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
        <label className={styles.field}>From<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label className={styles.field}>To<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <BusinessSelect businesses={businesses} value={biz} onChange={setBiz} noneLabel="Any (general)" />
        <label className={styles.field}>Label<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Deep work" /></label>
      </div>
      {end <= start && <small className={styles.overdue}>End must be after start.</small>}
      <div className={styles.rowEnd}>
        <button type="button" className={styles.linkButton} onClick={() => { if (confirm("Remove this time block?")) onDelete(); }}>Remove block</button>
        <button className="button button-primary" type="submit">Save</button>
      </div>
    </form>
  );
}

function EventDetails({ event }: { event: CalEvent }) {
  return (
    <div className={styles.card}>
      <h2>Details</h2>
      <dl className={styles.itemFacts}>
        <dt>When</dt><dd>{longDay(event.day)}{event.allDay ? " (all day)" : `, ${twelve(event.start)} – ${twelve(event.end)}`}</dd>
        {event.location && <><dt>Where</dt><dd><a className={styles.smallLink} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`} target="_blank" rel="noopener noreferrer">{event.location}</a></dd></>}
      </dl>
      <p className={styles.muted}>Change the time, guests or description in Google Calendar. The agent below can prep you, draft emails, and add follow-ups.</p>
    </div>
  );
}

// ---- checklist -----------------------------------------------------------------------------------------------

function Checklist({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const items = parseChecklist(notes);
  const [draft, setDraft] = useState("");
  const lines = notes ? notes.split("\n") : [];
  const toggle = (it: CheckItem) => { const l = [...lines]; l[it.line] = l[it.line].replace(/\[( |x|X)\]/, it.done ? "[ ]" : "[x]"); onSave(l.join("\n")); };
  const remove = (it: CheckItem) => onSave(lines.filter((_, i) => i !== it.line).join("\n"));
  const add = (e: React.FormEvent) => { e.preventDefault(); const t = draft.trim(); if (!t) return; onSave(`${notes.trimEnd()}${notes.trim() ? "\n" : ""}- [ ] ${t}`); setDraft(""); };
  const done = items.filter((i) => i.done).length;
  return (
    <div className={styles.card}>
      <div className={styles.cardHead}><h2>Checklist</h2>{items.length > 0 && <small className={styles.muted}>{done}/{items.length} done</small>}</div>
      {items.length > 0 && <div className={styles.progressBar}><i style={{ width: `${(done / items.length) * 100}%` }} /></div>}
      {!items.length && <p className={styles.muted}>No steps yet. Add them here, or ask the agent to “Make a checklist”.</p>}
      <ul className={styles.checklist}>
        {items.map((it) => (
          <li key={it.line} className={it.done ? styles.taskDone : ""}>
            <label><input type="checkbox" checked={it.done} onChange={() => toggle(it)} /> <span><LinkedText text={it.text} /></span></label>
            <button type="button" className={styles.iconButton} aria-label={`Remove ${it.text}`} onClick={() => remove(it)}>✕</button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className={styles.chatForm}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a step…" aria-label="New checklist step" />
        <button className="button button-secondary" type="submit" disabled={!draft.trim()}>Add</button>
      </form>
    </div>
  );
}

// ---- steps the agent split off, and drafts it saved -------------------------------------------------------------

function StepsAndDrafts({ task }: { task: Task }) {
  const [steps, setSteps] = useState<MiniTask[]>([]);
  const [drafts, setDrafts] = useState<{ id: string; title: string; updated_at: string }[]>([]);
  useEffect(() => {
    officeRest<MiniTask[]>(`office_tasks?notes=like.${encodeURIComponent(`Step of: ${task.title}*`)}&select=id,title,status,due_on,priority&order=due_on.asc.nullslast&limit=30`).then(setSteps, () => setSteps([]));
    const titles = [...new Set((task.notes || "").split("\n").map((l) => l.match(/^Draft in Notebook: (.+)$/)?.[1]?.trim()).filter((t): t is string => Boolean(t)))].slice(0, 10);
    Promise.all(titles.map((t) => officeRest<{ id: string; title: string; updated_at: string }[]>(`office_notes?title=eq.${encodeURIComponent(t)}&select=id,title,updated_at&order=updated_at.desc&limit=1`).then((r) => r[0], () => undefined)))
      .then((r) => setDrafts(r.filter((x): x is { id: string; title: string; updated_at: string } => Boolean(x))));
  }, [task]);
  if (!steps.length && !drafts.length) return null;
  return (
    <div className={styles.card}>
      {steps.length > 0 && (
        <>
          <h2>Steps</h2>
          <ul className={styles.plainList}>
            {steps.map((s) => (
              <li key={s.id}><a className={styles.itemLink} href={`/office/schedule/task/${s.id}`}><PriorityDot p={s.priority} /> {s.status === "done" ? <s>{s.title}</s> : s.title}</a><small className={styles.muted}>{s.status === "todo" ? prettyDate(s.due_on) : s.status}</small></li>
            ))}
          </ul>
        </>
      )}
      {drafts.length > 0 && (
        <>
          <h2>Drafts in the Notebook</h2>
          <ul className={styles.plainList}>
            {drafts.map((d) => <li key={d.id}><a className={styles.itemLink} href={`/office/notes?note=${d.id}`}>📝 {d.title}</a><small className={styles.muted}>{prettyDateTime(d.updated_at)}</small></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

function RelatedTasks({ business, exclude }: { business: Business; exclude: string }) {
  const [rows, setRows] = useState<MiniTask[] | null>(null);
  useEffect(() => {
    officeRest<MiniTask[]>(`office_tasks?status=eq.todo&business_id=eq.${business.id}&select=id,title,status,due_on,priority&order=priority.asc,due_on.asc.nullslast&limit=8`).then(setRows, () => setRows([]));
  }, [business.id]);
  const list = (rows || []).filter((r) => r.id !== exclude).slice(0, 6);
  return (
    <div className={styles.card}>
      <div className={styles.cardHead}><h2>Open for {business.name}</h2><a className={styles.smallLink} href="/office/tasks">All →</a></div>
      {business.weekly_focus && <p className={styles.muted}>Focus this week: {business.weekly_focus}</p>}
      {rows == null ? <p className={styles.muted}>Loading…</p> : !list.length ? <p className={styles.muted}>Nothing else open.</p> : (
        <ul className={styles.plainList}>
          {list.map((t) => <li key={t.id}><a className={styles.itemLink} href={`/office/schedule/task/${t.id}`}><PriorityDot p={t.priority} /> {t.title}</a><small className={styles.muted}>{prettyDate(t.due_on)}</small></li>)}
        </ul>
      )}
    </div>
  );
}

// ---- links ---------------------------------------------------------------------------------------------------

const shortHost = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

function LinksCard({ groups, onSave }: { groups: { group: string; links: Link[] }[]; onSave: (l: Link) => void }) {
  return (
    <div className={styles.card}>
      <h2>Tools &amp; links</h2>
      {groups.map((g) => (
        <div key={g.group} className={styles.linkGroup}>
          <small className={styles.linkGroupName}>{g.group}</small>
          <ul>
            {g.links.map((l) => {
              const external = l.href.startsWith("http");
              return (
                <li key={l.href + l.label}>
                  <a href={l.href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{l.label}{external ? " ↗" : ""}</a>
                  {l.hint && <small className={styles.muted}>{l.hint}</small>}
                  {l.save && <button type="button" className={styles.linkButton} style={{ justifySelf: "start", fontSize: ".78rem" }} onClick={() => onSave(l)}>📌 Save to notes</button>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ---- focus timer ---------------------------------------------------------------------------------------------

function FocusTimer({ canLog, onLog }: { canLog: boolean; onLog: (mins: number) => void }) {
  const [length, setLength] = useState(25);
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const endAt = useRef(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        setRunning(false);
        setFinished(true);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Focus session done", { body: `${length} minutes. Nice work.` });
      }
    }, 500);
    return () => clearInterval(t);
  }, [running, length]);
  const start = () => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    endAt.current = Date.now() + left * 1000;
    setFinished(false);
    setRunning(true);
  };
  const pick = (m: number) => { setLength(m); setLeft(m * 60); setRunning(false); setFinished(false); };
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  const worked = Math.round((length * 60 - left) / 60);
  return (
    <div className={styles.card}>
      <h2>Focus timer</h2>
      <div className={styles.timerFace} aria-live="polite">{mm}</div>
      <div className={styles.segmented}>
        {[15, 25, 50, 90].map((m) => <button key={m} type="button" className={length === m ? styles.seg_focus : ""} onClick={() => pick(m)} disabled={running}>{m}m</button>)}
      </div>
      <div className={styles.rowEnd}>
        {running ? <button type="button" className="button button-secondary" onClick={() => setRunning(false)}>Pause</button>
          : <button type="button" className="button button-primary" onClick={start} disabled={left === 0}>{left === length * 60 ? "Start" : "Resume"}</button>}
        <button type="button" className={styles.linkButton} onClick={() => pick(length)}>Reset</button>
      </div>
      {finished && <p className={styles.note}>Time&apos;s up. Take a 5-minute break.</p>}
      {canLog && worked > 0 && !running && <button type="button" className={styles.linkButton} onClick={() => { onLog(worked); pick(length); }}>Log {worked}m on this item</button>}
    </div>
  );
}

// ---- agent -----------------------------------------------------------------------------------------------------

function AgentPanel({ itemKey, kind, context, targets, onDone, onLinks }: { itemKey: string; kind: ItemKind; context: string; targets: DbTarget[]; onDone: () => void; onLinks: (links: FoundLink[]) => void }) {
  const storeKey = `office.itemThread.${itemKey}`;
  const [threadId, setThreadId] = useState("");
  const [items, setItems] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [aiReady, setAiReady] = useState(true);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => { try { const t = localStorage.getItem(storeKey); if (t && UUID.test(t)) setThreadId(t); } catch { /* private mode */ } }, [storeKey]);
  const load = useCallback(async (tid: string) => {
    try {
      const d = await api<{ aiConfigured: boolean; items: ChatItem[] }>(`/api/office/assistant/chat${tid ? `?thread_id=${tid}` : ""}`);
      setAiReady(d.aiConfigured);
      setItems(tid ? d.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the agent.");
    }
  }, []);
  useEffect(() => { void load(threadId); }, [load, threadId]);
  useEffect(() => { const el = logRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [items, pending]);
  // Every place the agent pointed to (links in its answers, pages it cited or read), newest first, for the links card.
  useEffect(() => {
    const seen = new Map<string, string>();
    for (const it of [...items].reverse()) {
      const found = it.kind === "assistant" ? [...findLinks(it.text), ...(it.sources || [])] : it.kind === "tool" && it.url ? [{ url: it.url, title: shortHost(it.url) }] : [];
      for (const l of found) if (!seen.has(l.url)) seen.set(l.url, l.title);
    }
    onLinks([...seen].slice(0, 20).map(([url, title]) => ({ url, title })));
  }, [items, onLinks]);

  async function send(text: string) {
    const ask = text.trim();
    if (!ask || busy) return;
    setBusy(true); setError(""); setNote(""); setPending(ask); setDraft("");
    // The first message of an item's chat carries the item itself; later turns already have it in the thread.
    const message = threadId ? ask : `${context}\n\n${ask}`;
    try {
      const d = await api<{ thread_id: string; note: string | null }>("/api/office/assistant/chat", { method: "POST", body: JSON.stringify({ thread_id: threadId || undefined, message }) });
      if (d.note) setNote(d.note);
      try { localStorage.setItem(storeKey, d.thread_id); } catch { /* private mode */ }
      if (d.thread_id !== threadId) setThreadId(d.thread_id); else await load(d.thread_id);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The agent could not answer.");
      setDraft(ask);
      if (threadId) await load(threadId);
    } finally {
      setPending(""); setBusy(false);
    }
  }
  const fresh = () => { try { localStorage.removeItem(storeKey); } catch { /* */ } setThreadId(""); setItems([]); };
  const strip = (t: string) => (context && t.startsWith(context) ? t.slice(context.length).trim() : t);

  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <h2>✦ Agent</h2>
        {threadId && <button type="button" className={styles.linkButton} onClick={fresh} disabled={busy}>New conversation</button>}
      </div>
      <p className={styles.muted}>Your assistant, focused on this {KIND_LABEL[kind].toLowerCase()}. It can research the web, read your inbox, write drafts to the Notebook, add tasks and reminders, and block calendar time. Emails, texts and invitations wait for your approval.</p>
      {!aiReady && <div className={styles.note}>AI is not set up on this server yet (ANTHROPIC_API_KEY).</div>}
      <div className={styles.agentActions}>
        {ACTIONS[kind].map((a) => <button key={a.label} type="button" className="button button-secondary" onClick={() => send(a.prompt)} disabled={busy} title={a.prompt}>{a.label}</button>)}
      </div>
      <ErrorBox message={error} />
      {(items.length > 0 || pending) && (
        <div ref={logRef} className={styles.chatLog} aria-live="polite">
          {items.map((it) => it.kind === "tool"
            ? <div key={it.id} className={`${styles.chatTool} ${it.ok ? "" : styles.chatToolFailed}`}>{it.ok ? "✓" : "✕"} {it.label}{it.url ? <> · <a href={it.url} target="_blank" rel="noopener noreferrer nofollow">{it.detail} ↗</a></> : it.detail ? ` · ${it.detail}` : ""}</div>
            : <div key={it.id} className={it.kind === "user" ? styles.chatUser : styles.chatBot}>{it.kind === "user" ? strip(it.text) : <><RichText text={it.text} targets={targets} /><Sources sources={it.sources || []} /></>}</div>)}
          {pending && <div className={styles.chatUser}>{pending}</div>}
          {busy && <div className={styles.chatTool}>Working… (research can take a minute)</div>}
          {note && <div className={styles.note}>{note}</div>}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void send(draft); }} className={styles.chatForm}>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }} rows={2} placeholder="Ask anything about this item…  (Enter to send)" disabled={busy} />
        <button className="button button-primary" type="submit" disabled={busy || !draft.trim()}>{busy ? "Working…" : "Send"}</button>
      </form>
    </div>
  );
}
