// Client-facing package line-up shown on the My Factory "Plan & Billing" tab.
// Display only: checkout still runs on factory_plans in Supabase. When those rows are migrated to
// these codes, the dashboard highlights the client's current tier automatically (matched on `code`).

export type Tier = {
  code: string;
  audience: "personal" | "business";
  name: string;
  price: string; // shown as-is, e.g. "$49" or "From $499"
  per: string; // "/mo", "/mo + credits"
  tools: number | null; // null = unlimited
  users: number | null; // null = unlimited / custom
  credits: string; // included usage, as shown to the client
  pitch: string;
  includes: string[];
  featured?: boolean;
};

export const OVERAGE_NOTE = "Extra usage is $8 per 1,000 credits. Pay annually and get 2 months free.";

export const TIERS: Tier[] = [
  {
    code: "personal_basic", audience: "personal", name: "Basic", price: "$49", per: "/mo",
    tools: 5, users: 1, credits: "10,000 credits / mo",
    pitch: "Your own CRM plus up to five personal tools.",
    includes: ["Personal CRM included", "Usage cap so you are never surprised"],
  },
  {
    code: "personal_household", audience: "personal", name: "Household", price: "$149", per: "/mo",
    tools: 10, users: 5, credits: "30,000 shared credits / mo",
    pitch: "Up to ten tools shared across the family.",
    includes: ["Everything in Basic", "A usage limit for each person"],
    featured: true,
  },
  {
    code: "personal_max", audience: "personal", name: "Personal Max", price: "$499", per: "/mo",
    tools: null, users: 5, credits: "60,000 credits / mo",
    pitch: "Unlimited tools with a monthly usage limit.",
    includes: ["Up to 25 tools live at once", "Priority builds"],
  },
  {
    code: "single_app", audience: "business", name: "Single App", price: "From $49", per: "/mo",
    tools: 1, users: 2, credits: "5,000 credits / mo",
    pitch: "One app built for your industry. Price depends on the industry template.",
    includes: ["Built from an industry template", "Hosting and updates", "Add premium agents any time"],
  },
  {
    code: "team", audience: "business", name: "Team", price: "$199", per: "/mo",
    tools: 5, users: 10, credits: "75,000 credits / mo",
    pitch: "A small AI department: up to five tools for the whole team.",
    includes: ["Shared credit pool", "Extra usage billed at cost-plus"],
    featured: true,
  },
  {
    code: "enterprise", audience: "business", name: "Enterprise", price: "From $499", per: "/mo + credits",
    tools: null, users: null, credits: "Committed credit pool",
    pitch: "Unlimited tools with managed usage. Unused credits roll over for one month.",
    includes: ["Per-user budgets and auto top-up", "Dedicated Factory manager"],
  },
];
