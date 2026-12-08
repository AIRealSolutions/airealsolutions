// The Office's sections, in side-nav order, grouped the way the work is done (OFFICE_GROUPS).
// `phase` matches docs/back-office-plan.md §6.
// `ready` sections have their own page; the rest render the "coming in phase N" page at /office/[module].
export type Role = "owner" | "assistant" | "cpa";

/** Side-nav groups, in order, with their headings ("" = no heading). */
export const OFFICE_GROUPS = [
  { key: "Dashboard", label: "" },
  { key: "Calendar", label: "Calendar" },
  { key: "Scheduler", label: "Scheduler" },
  { key: "Sites", label: "Site management" },
  { key: "Workforce", label: "Agentic Workforce" },
  { key: "Accounting", label: "Accounting" },
  { key: "Business", label: "Business" },
  { key: "Settings", label: "Settings" },
] as const;
export type OfficeGroup = (typeof OFFICE_GROUPS)[number]["key"];

export type OfficeModule = {
  slug: string;
  label: string;
  group: OfficeGroup;
  phase: number;
  ready: boolean;
  summary: string;
  bullets: string[];
  /** Who sees it (phase 8). Every section sets this; one without it is owner-only. */
  roles?: Role[];
};

const WORK: Role[] = ["owner", "assistant"];
const MONEY: Role[] = ["owner", "cpa"];
const OWNER: Role[] = ["owner"];
const EVERYONE: Role[] = ["owner", "assistant", "cpa"];

export const OFFICE_MODULES: OfficeModule[] = [
  // ---- Dashboard ----
  { slug: "", label: "Dashboard", group: "Dashboard", phase: 0, ready: true, roles: WORK,
    summary: "Active users and projects, today, and every part of the Office at a glance.", bullets: [] },

  // ---- Calendar ----
  { slug: "today", label: "Today", group: "Calendar", phase: 1, ready: true, roles: WORK,
    summary: "Your daily goal-setting agenda.",
    bullets: ["Morning brief", "3 big goals for the day", "Time-blocked agenda around your calendar", "Quick capture and evening check-in"] },
  { slug: "schedule", label: "Calendar", group: "Calendar", phase: 2, ready: true, roles: WORK,
    summary: "Week view: Google Calendar plus time blocks for each business.",
    bullets: ["Recurring duties library", "Sunday weekly review"] },
  { slug: "reminders", label: "Reminders", group: "Calendar", phase: 1, ready: true, roles: WORK,
    summary: "One-time and recurring reminders, many created on their own.",
    bullets: ["In-app and email first, text and phone push later", "Created from due dates, invoices, bills and tax deadlines", "Snooze, done, or turn into a task"] },

  // ---- Scheduler ----
  { slug: "scheduler", label: "Scheduler", group: "Scheduler", phase: 0, ready: true, roles: WORK,
    summary: "Everything that runs on a schedule: automatic jobs, scheduled posts, recurring tasks and reminders, and weekly time blocks.",
    bullets: [] },

  // ---- Site management ----
  { slug: "sites", label: "Sites", group: "Sites", phase: 0, ready: true, roles: OWNER,
    summary: "Every website: your businesses' sites and the Factory's customer previews, with live checks, repositories, deployments and domains.",
    bullets: [] },
  { slug: "factory", label: "Factory projects", group: "Sites", phase: 0, ready: true, roles: OWNER,
    summary: "Everything being built in the Software Factory.", bullets: [] },
  { slug: "onboarding-builds", label: "Onboarding builds", group: "Sites", phase: 0, ready: true, roles: OWNER,
    summary: "Every registered onboarding build, its progress and the project it became.", bullets: [] },

  // ---- Agentic Workforce ----
  { slug: "agents", label: "Agents Desk", group: "Workforce", phase: 8, ready: true, roles: OWNER,
    summary: "Every AI agent's work, cost and what's waiting on you.",
    bullets: ["Nothing goes out without your approval"] },
  { slug: "premium-agents", label: "Premium agents", group: "Workforce", phase: 0, ready: true, roles: OWNER,
    summary: "Add specialist AI agents to any project as a monthly premium service; pause, resume or cancel them.", bullets: [] },
  { slug: "assistant", label: "Schedule assistant", group: "Workforce", phase: 9, ready: true, roles: WORK,
    summary: "Chat with your schedule assistant. It keeps background.md and memory.md and drafts messages for your approval.",
    bullets: [] },

  // ---- Accounting ----
  { slug: "accounting", label: "Books", group: "Accounting", phase: 4, ready: true, roles: MONEY,
    summary: "Full double-entry books for AI Real Solutions LLC.",
    bullets: ["Chart of accounts and journal", "Bank feeds and reconciliation", "P&L, balance sheet, cash flow, AR/AP aging", "Each venture and client tracked as its own line", "Month-end close and CPA export"] },
  { slug: "billing", label: "Invoicing & Billing", group: "Accounting", phase: 3, ready: true, roles: MONEY,
    summary: "Quotes, invoices, subscriptions and payments.",
    bullets: ["Branded invoice PDFs", "Stripe card and ACH pay links", "Recurring billing and overdue reminders"] },
  { slug: "expenses", label: "Expenses & Bills", group: "Accounting", phase: 4, ready: true, roles: MONEY,
    summary: "What the LLC owes and spends.",
    bullets: ["Bills with due-date reminders", "Receipt capture read by AI", "Recurring software and hosting costs"] },
  { slug: "factory-accounts", label: "Factory credits", group: "Accounting", phase: 0, ready: true, roles: OWNER,
    summary: "Factory customer accounts, promotions and credits.", bullets: [] },

  // ---- Business ----
  { slug: "crm", label: "CRM", group: "Business", phase: 5, ready: true, roles: WORK,
    summary: "Clients and prospects for AI Real Solutions and its ventures.",
    bullets: ["Pipelines: Lead → Discovery → Proposal → Factory project → Live", "Gmail timeline", "Won deal → invoice, subscription or Factory project"] },
  { slug: "prospects", label: "Prospect onboarding", group: "Business", phase: 5, ready: true, roles: WORK,
    summary: "Snap a photo of a business: AI fills the prospect form, location finds the address, a website scan finds gaps, and the right products go onto a CRM deal.",
    bullets: [] },
  { slug: "tasks", label: "Tasks", group: "Business", phase: 1, ready: true, roles: WORK,
    summary: "Every task for every business, filtered and prioritized.",
    bullets: ["Due dates, estimates, priority", "Recurring tasks", "Created by you, AI capture, CRM or the Content Studio"] },
  { slug: "goals", label: "Goals", group: "Business", phase: 1, ready: true, roles: WORK,
    summary: "A goal tree for each business: year → quarter → month → week → day.",
    bullets: ["Every task traces up to a bigger goal", "Goals with numbers update themselves from billing and accounting", "Scorecard: on track, at risk, behind"] },
  { slug: "incubator", label: "Incubator", group: "Business", phase: 5, ready: true, roles: WORK,
    summary: "Every product the LLC owns, on its way to being licensed or sold.",
    bullets: [] },
  { slug: "studio", label: "Content Studio", group: "Business", phase: 6, ready: true, roles: WORK,
    summary: "Social media, reels and YouTube for every brand.",
    bullets: ["Content calendar", "AI scripts, captions and shot lists", "Brand kit for each business", "Reel maker", "Post to YouTube, Facebook and Instagram"] },
  { slug: "feed", label: "Feed", group: "Business", phase: 2, ready: true, roles: WORK,
    summary: "News and activity for each business, ranked by AI.",
    bullets: ["RSS, news searches, NC General Assembly bills, RFPs", "Internal events: invoice paid, lead in, project stage change", "One click turns an item into a task, reminder or post"] },
  { slug: "notes", label: "Notebook", group: "Business", phase: 1, ready: true, roles: WORK,
    summary: "A place to organize your thoughts.",
    bullets: ["Notes for each business", "AI summarize, turn into tasks, or send to the Factory"] },
  { slug: "library", label: "Library", group: "Business", phase: 6, ready: true, roles: WORK,
    summary: "Logos, photos, flyers, decks and video.",
    bullets: ["Tagged by business and campaign", "AI-made flyers and one-pagers"] },

  // ---- Settings ----
  { slug: "settings", label: "Preferences", group: "Settings", phase: 8, ready: true, roles: EVERYONE,
    summary: "Phone notifications, text messages, the AI budget and installing the Office as an app.", bullets: [] },
  { slug: "businesses", label: "Businesses", group: "Settings", phase: 0, ready: true, roles: WORK,
    summary: "AI Real Solutions LLC, its ventures and its clients.",
    bullets: [] },
  { slug: "team", label: "Team", group: "Settings", phase: 8, ready: true, roles: OWNER,
    summary: "An assistant or a CPA, each seeing only their part of the Office.", bullets: [] },
  { slug: "factory-connections", label: "Connections", group: "Settings", phase: 0, ready: true, roles: OWNER,
    summary: "Google, GitHub, Vercel and Supabase accounts.", bullets: [] },
];

export function moduleRoles(m: OfficeModule): Role[] {
  return m.roles ?? ["owner"];
}
/** The module a path belongs to ("" is the Dashboard). */
export function moduleForPath(pathname: string) {
  const slug = pathname.replace(/^\/office\/?/, "").split("/")[0] || "";
  return OFFICE_MODULES.find((m) => m.slug === slug);
}

export const upcomingModules = () => OFFICE_MODULES.filter((m) => !m.ready);
export const findModule = (slug: string) => OFFICE_MODULES.find((m) => m.slug === slug);
