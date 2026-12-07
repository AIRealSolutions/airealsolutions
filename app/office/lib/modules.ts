// The Office's sections, in side-nav order. `phase` matches docs/back-office-plan.md §6.
// `ready` sections have their own page; the rest render the "coming in phase N" page at /office/[module].
export type OfficeModule = {
  slug: string;
  label: string;
  group: "Plan" | "Run" | "Money" | "Factory" | "Grow" | "Admin";
  phase: number;
  ready: boolean;
  summary: string;
  bullets: string[];
  /** Who sees it (phase 8). Defaults by group: Money → owner + CPA, Factory and Admin → owner, the rest → owner + assistant. */
  roles?: Role[];
};

export type Role = "owner" | "assistant" | "cpa";

export const OFFICE_MODULES: OfficeModule[] = [
  { slug: "", label: "Today", group: "Plan", phase: 1, ready: true,
    summary: "Your daily goal-setting agenda.",
    bullets: ["Morning brief", "3 big goals for the day", "Time-blocked agenda around your calendar", "Quick capture and evening check-in"] },
  { slug: "assistant", label: "Assistant", group: "Plan", phase: 9, ready: true,
    summary: "Chat with your schedule assistant. It keeps background.md and memory.md and drafts messages for your approval.",
    bullets: [] },
  { slug: "businesses", label: "Businesses", group: "Plan", phase: 0, ready: true,
    summary: "AI Real Solutions LLC, its ventures and its clients.",
    bullets: [] },
  { slug: "incubator", label: "Incubator", group: "Plan", phase: 5, ready: true,
    summary: "Every product the LLC owns, on its way to being licensed or sold.",
    bullets: [] },
  { slug: "goals", label: "Goals", group: "Plan", phase: 1, ready: true,
    summary: "A goal tree for each business: year → quarter → month → week → day.",
    bullets: ["Every task traces up to a bigger goal", "Goals with numbers update themselves from billing and accounting", "Scorecard: on track, at risk, behind"] },
  { slug: "tasks", label: "Tasks", group: "Plan", phase: 1, ready: true,
    summary: "Every task for every business, filtered and prioritized.",
    bullets: ["Due dates, estimates, priority", "Recurring tasks", "Created by you, AI capture, CRM or the Content Studio"] },
  { slug: "reminders", label: "Reminders", group: "Plan", phase: 1, ready: true,
    summary: "One-time and recurring reminders, many created on their own.",
    bullets: ["In-app and email first, text and phone push later", "Created from due dates, invoices, bills and tax deadlines", "Snooze, done, or turn into a task"] },
  { slug: "feed", label: "Feed", group: "Run", phase: 2, ready: true,
    summary: "News and activity for each business, ranked by AI.",
    bullets: ["RSS, news searches, NC General Assembly bills, RFPs", "Internal events: invoice paid, lead in, project stage change", "One click turns an item into a task, reminder or post"] },
  { slug: "schedule", label: "Schedule", group: "Run", phase: 2, ready: true,
    summary: "Week view: Google Calendar plus time blocks for each business.",
    bullets: ["Recurring duties library", "Sunday weekly review"] },
  { slug: "crm", label: "CRM", group: "Run", phase: 5, ready: true,
    summary: "Clients and prospects for AI Real Solutions and its ventures.",
    bullets: ["Pipelines: Lead → Discovery → Proposal → Factory project → Live", "Gmail timeline", "Won deal → invoice, subscription or Factory project"] },
  { slug: "billing", label: "Invoicing & Billing", group: "Money", phase: 3, ready: true,
    summary: "Quotes, invoices, subscriptions and payments.",
    bullets: ["Branded invoice PDFs", "Stripe card and ACH pay links", "Recurring billing and overdue reminders"] },
  { slug: "expenses", label: "Expenses & Bills", group: "Money", phase: 4, ready: true,
    summary: "What the LLC owes and spends.",
    bullets: ["Bills with due-date reminders", "Receipt capture read by AI", "Recurring software and hosting costs"] },
  { slug: "accounting", label: "Accounting", group: "Money", phase: 4, ready: true,
    summary: "Full double-entry books for AI Real Solutions LLC.",
    bullets: ["Chart of accounts and journal", "Bank feeds and reconciliation", "P&L, balance sheet, cash flow, AR/AP aging", "Each venture and client tracked as its own line", "Month-end close and CPA export"] },
  { slug: "factory", label: "Projects", group: "Factory", phase: 0, ready: true,
    summary: "Everything being built in the Software Factory.", bullets: [] },
  { slug: "factory-accounts", label: "Accounts & credits", group: "Factory", phase: 0, ready: true,
    summary: "Factory customer accounts, promotions and credits.", bullets: [] },
  { slug: "onboarding-builds", label: "Onboarding builds", group: "Factory", phase: 0, ready: true,
    summary: "Every registered onboarding build, its progress and the project it became.", bullets: [] },
  { slug: "premium-agents", label: "Premium agents", group: "Factory", phase: 0, ready: true,
    summary: "Add specialist AI agents to any project as a monthly premium service; pause, resume or cancel them.", bullets: [] },
  { slug: "factory-connections", label: "Connections", group: "Factory", phase: 0, ready: true,
    summary: "Google, GitHub, Vercel and Supabase accounts.", bullets: [] },
  { slug: "studio", label: "Content Studio", group: "Grow", phase: 6, ready: true,
    summary: "Social media, reels and YouTube for every brand.",
    bullets: ["Content calendar", "AI scripts, captions and shot lists", "Brand kit for each business", "Reel maker", "Post to YouTube, Facebook and Instagram"] },
  { slug: "library", label: "Library", group: "Grow", phase: 6, ready: true,
    summary: "Logos, photos, flyers, decks and video.",
    bullets: ["Tagged by business and campaign", "AI-made flyers and one-pagers"] },
  { slug: "notes", label: "Notebook", group: "Grow", phase: 1, ready: true,
    summary: "A place to organize your thoughts.",
    bullets: ["Notes for each business", "AI summarize, turn into tasks, or send to the Factory"] },
  { slug: "agents", label: "Agents Desk", group: "Admin", phase: 8, ready: true,
    summary: "Every AI agent's work, cost and what's waiting on you.",
    bullets: ["Nothing goes out without your approval"] },
  { slug: "team", label: "Team", group: "Admin", phase: 8, ready: true,
    summary: "An assistant or a CPA, each seeing only their part of the Office.", bullets: [] },
  { slug: "settings", label: "Settings", group: "Admin", phase: 8, ready: true, roles: ["owner", "assistant", "cpa"],
    summary: "Phone notifications, text messages, the AI budget and installing the Office as an app.", bullets: [] },
];

export function moduleRoles(m: OfficeModule): Role[] {
  if (m.roles) return m.roles;
  if (m.group === "Money") return ["owner", "cpa"];
  if (m.group === "Factory" || m.group === "Admin") return ["owner"];
  return ["owner", "assistant"];
}
/** The module a path belongs to ("" is Today). */
export function moduleForPath(pathname: string) {
  const slug = pathname.replace(/^\/office\/?/, "").split("/")[0] || "";
  return OFFICE_MODULES.find((m) => m.slug === slug);
}

export const upcomingModules = () => OFFICE_MODULES.filter((m) => !m.ready);
export const findModule = (slug: string) => OFFICE_MODULES.find((m) => m.slug === slug);
