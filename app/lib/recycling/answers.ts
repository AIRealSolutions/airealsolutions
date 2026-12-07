// The wizard's answers, their defaults, per-step checks, and how they become Factory intake rows.

import { redirectMap, sanitizeSiteReview, type SiteReview } from "./site-review";

export type Answers = {
  // 1. Facility
  businessName: string;
  website: string;
  city: string;
  state: string;
  phone: string;
  contactEmail: string;
  facilityType: string;
  locations: string;
  hours: string;
  // 2. What you take
  materials: string[];
  services: string[];
  outputs: string[];
  currentBuyers: string;
  // 3. How you run today
  websiteStatus: string;
  accounting: string;
  crm: string;
  social: string[];
  customersPerDay: string;
  commercialAccounts: string;
  staff: string;
  headaches: string[];
  // 4. Goals
  goals: string[];
  timeline: string;
  notes: string;
  // 5. Plan
  upsells: string[];
  usageTier: string; // "" = none
  modelPreference: string;
  // 6. Look & feel
  brandName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  tone: string;
  // Filled by the Site Review agent (step 1)
  siteReview: SiteReview | null;
};

export const EMPTY_ANSWERS: Answers = {
  businessName: "",
  website: "",
  city: "",
  state: "NC",
  phone: "",
  contactEmail: "",
  facilityType: "scrap_metal",
  locations: "1",
  hours: "Mon–Fri 8–4, Sat 8–12",
  materials: ["copper_1", "copper_2", "insulated_wire", "brass", "cans", "aluminum_sheet", "stainless", "light_iron", "heavy_melt", "cars", "white_goods", "lead_batteries"],
  services: [],
  outputs: [],
  currentBuyers: "",
  websiteStatus: "basic",
  accounting: "quickbooks",
  crm: "spreadsheet",
  social: ["facebook"],
  customersPerDay: "",
  commercialAccounts: "",
  staff: "",
  headaches: [],
  goals: [],
  timeline: "30_days",
  notes: "",
  upsells: [],
  usageTier: "",
  modelPreference: "balanced",
  brandName: "",
  tagline: "",
  primaryColor: "#1f5f3f",
  accentColor: "#f2a900",
  tone: "friendly",
  siteReview: null,
};

export const STEPS = ["Facility", "Materials", "Today", "Goals", "Plan", "Look", "Review"] as const;

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v.trim());

/** Problems that block leaving a step. Empty list = OK. */
export function stepProblems(step: number, a: Answers): string[] {
  const p: string[] = [];
  if (step === 0) {
    if (a.businessName.trim().length < 2) p.push("Enter your business name.");
    if (!a.city.trim()) p.push("Enter your city.");
    if (a.contactEmail && !isEmail(a.contactEmail)) p.push("Check the contact email.");
  }
  if (step === 1 && a.materials.length === 0) p.push("Pick at least one material you take.");
  if (step === 3 && a.goals.length === 0) p.push("Pick at least one goal.");
  if (step === 5) {
    if (!isHex(a.primaryColor) || !isHex(a.accentColor)) p.push("Colors must look like #1f5f3f.");
  }
  return p;
}

export type IntakeRow = { section: "idea" | "discovery" | "users" | "workflow" | "data" | "scope"; field_key: string; answer: unknown };

const SECTION: Record<Exclude<keyof Answers, "siteReview">, IntakeRow["section"]> = {
  businessName: "idea", website: "idea", city: "idea", state: "idea", phone: "idea", contactEmail: "idea",
  facilityType: "idea", locations: "idea", hours: "idea",
  materials: "discovery", services: "discovery", outputs: "discovery", currentBuyers: "discovery",
  websiteStatus: "discovery", accounting: "discovery", crm: "discovery", social: "discovery",
  customersPerDay: "users", commercialAccounts: "users", staff: "users", headaches: "discovery",
  goals: "scope", timeline: "scope", notes: "scope",
  upsells: "workflow", usageTier: "workflow", modelPreference: "scope",
  brandName: "idea", tagline: "idea", primaryColor: "idea", accentColor: "idea", tone: "idea",
};

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());

/** Factory intake rows (factory_intake_answers). Empty answers are skipped; text is trimmed and capped. */
export function toIntakeRows(a: Answers): IntakeRow[] {
  const rows: IntakeRow[] = [];
  for (const key of Object.keys(SECTION) as (keyof typeof SECTION)[]) {
    const v = a[key];
    if (Array.isArray(v)) {
      if (v.length) rows.push({ section: SECTION[key], field_key: snake(key), answer: v.slice(0, 60).map((x) => String(x).slice(0, 80)) });
    } else if (typeof v === "string" && v.trim()) {
      rows.push({ section: SECTION[key], field_key: snake(key), answer: v.trim().slice(0, 2000) });
    }
  }
  const r = a.siteReview;
  if (r) {
    // What the current site says, so the Spec and Site agents keep it. Capped to fit the onboarding RPC's 8 KB per answer.
    rows.push({ section: "discovery", field_key: "existing_site", answer: {
      url: r.url, source: r.source, reviewed_at: r.reviewed_at, business: r.business, about: r.about.slice(0, 1200),
      other_materials: r.other_materials, other_services: r.other_services, rules: r.rules, issues: r.issues,
    } });
    const pages = r.pages.map((p) => ({ url: p.url, title: p.title, new_route: p.new_route, keep: p.keep.slice(0, 6).map((k) => k.slice(0, 200)) }));
    while (pages.length && JSON.stringify(pages).length > 7000) pages.pop();
    rows.push({ section: "discovery", field_key: "existing_site_pages", answer: pages });
    rows.push({ section: "workflow", field_key: "existing_site_redirects", answer: redirectMap(r) });
  }
  return rows;
}

/** Restore a saved draft, keeping only known keys with the right type. */
export function restoreAnswers(raw: unknown): Answers {
  const out: Answers = { ...EMPTY_ANSWERS };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(EMPTY_ANSWERS) as (keyof Answers)[]) {
    const def = EMPTY_ANSWERS[key];
    const v = r[key];
    if (Array.isArray(def) && Array.isArray(v)) (out as Record<string, unknown>)[key] = v.filter((x) => typeof x === "string");
    else if (typeof def === "string" && typeof v === "string") (out as Record<string, unknown>)[key] = v;
  }
  const sr = r.siteReview as Record<string, unknown> | null | undefined;
  out.siteReview = sr && typeof sr === "object" && typeof sr.url === "string"
    ? sanitizeSiteReview(sr, sr.url, sr.source === "ai" ? "ai" : "basic")
    : null;
  return out;
}
