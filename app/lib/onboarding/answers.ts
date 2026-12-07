// The onboarding answers, their defaults, per-step checks, how the knowledge base and the AI agent fill them, and how
// they become Factory intake rows. Browser-safe (also used by the agent API to validate updates).

import type { IndustryDef } from "./catalog-data";
import { getIndustry, INDUSTRY_CODES, isIndustry, type Path, PATHS } from "./industries";
import { industryAnswersFromKnowledge, sanitizeKnowledge, type KnowledgeBase } from "./knowledge";
import { goalsFor, MODEL_PREFERENCES, NOTICE_HOURS, PORTAL_CHANNELS, RESCHEDULE_RULES, SYSTEMS, systemsFor, TIMELINES, TONES, type SystemCode } from "./systems";

export type SystemAnswer = { tool: string; improve: string[] };
export type IndustryValue = string | string[];

export type Answers = {
  industry: string; // factory_verticals.code
  path: Path;
  // 1. Discover
  website: string;
  socialLinks: string; // one per line
  otherLinks: string; // listing profiles, review sites, booking pages… one per line
  pastedKnowledge: string; // FAQs, a bio, a brochure, policies
  // 2. Business
  businessName: string;
  contactName: string;
  phone: string;
  contactEmail: string;
  city: string;
  state: string;
  serviceArea: string;
  hours: string;
  teamSize: string;
  // 3. Industry
  industryAnswers: Record<string, IndustryValue>;
  special: string; // "build something special": what they want, in their words
  // 4. Systems
  systems: Record<SystemCode, SystemAnswer>;
  bookingTypes: string[];
  goals: string[];
  timeline: string;
  notes: string;
  // 5. Customer portal
  portalRequests: string[];
  portalFeatures: string[];
  portalChannels: string[];
  rescheduleRule: string;
  noticeHours: string;
  portalExtra: string;
  // 6. Plan
  addons: string[]; // addon + industry package codes
  usageTier: string; // "" = pay as you go
  modelPreference: string;
  // 7. Look
  brandName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  tone: string;
  // From the Discovery agent
  knowledge: KnowledgeBase | null;
};

export const STEPS = ["Discover", "Business", "Industry", "Systems", "Portal", "Plan", "Look", "Review"] as const;
export const STEP_INDEX = Object.fromEntries(STEPS.map((s, i) => [s.toLowerCase(), i])) as Record<string, number>;

const emptySystems = (): Record<SystemCode, SystemAnswer> =>
  Object.fromEntries(SYSTEMS.map((s) => [s.code, { tool: "", improve: [] }])) as unknown as Record<SystemCode, SystemAnswer>;

/** Fresh answers for an industry: its portal defaults and colors. */
export function emptyAnswers(industry = "general", path: Path = "general"): Answers {
  const def = getIndustry(industry);
  return {
    industry: def.code,
    path,
    website: "", socialLinks: "", otherLinks: "", pastedKnowledge: "",
    businessName: "", contactName: "", phone: "", contactEmail: "", city: "", state: "NC", serviceArea: "", hours: "", teamSize: "",
    industryAnswers: {},
    special: "",
    systems: emptySystems(),
    bookingTypes: def.scheduling.types.slice(0, 2).map((t) => t.value),
    goals: [],
    timeline: "30_days",
    notes: "",
    portalRequests: [...def.portal.defaultRequests],
    portalFeatures: [...def.portal.defaultFeatures],
    portalChannels: ["messages", "email", "sms"],
    rescheduleRule: "self_serve",
    noticeHours: "24",
    portalExtra: "",
    addons: [],
    usageTier: "",
    modelPreference: "balanced",
    brandName: "", tagline: "",
    primaryColor: def.color,
    accentColor: def.accent,
    tone: def.code === "health_care" ? "warm" : def.code === "financial_advising" ? "professional" : "friendly",
    knowledge: null,
  };
}

/**
 * Move to another industry. Everything the owner typed about the business stays; industry answers, portal choices and
 * add-ons that don't exist in the new industry are dropped; colors follow the industry unless the owner changed them.
 */
export function switchIndustry(a: Answers, code: string, path: Path = a.path): Answers {
  if (!isIndustry(code)) return a;
  const from = getIndustry(a.industry);
  const to = getIndustry(code);
  const fresh = emptyAnswers(code, path);
  const keepPortal = (chosen: string[], options: { value: string }[], defaults: string[]) => {
    const kept = chosen.filter((x) => options.some((o) => o.value === x));
    return kept.length ? [...new Set([...kept, ...defaults])] : defaults;
  };
  const answers: Answers = {
    ...a,
    industry: to.code,
    path,
    industryAnswers: {},
    bookingTypes: fresh.bookingTypes,
    portalRequests: keepPortal(a.portalRequests, to.portal.requestTypes, to.portal.defaultRequests),
    portalFeatures: keepPortal(a.portalFeatures, to.portal.features, to.portal.defaultFeatures),
    addons: a.addons.filter((c) => !from.industryAddons.some((p) => p.code === c)),
    primaryColor: a.primaryColor === from.color ? to.color : a.primaryColor,
    accentColor: a.accentColor === from.accent ? to.accent : a.accentColor,
  };
  if (a.knowledge) answers.industryAnswers = industryAnswersFromKnowledge(to, a.knowledge);
  return answers;
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v.trim());

/** Problems that block leaving a step. Empty list = OK. */
export function stepProblems(step: number, a: Answers): string[] {
  const p: string[] = [];
  if (step === 1) {
    if (a.businessName.trim().length < 2) p.push(getIndustry(a.industry).track === "personal" ? "Enter a name for this (your name or your family's)." : "Enter your business name.");
    if (!a.city.trim() && !a.serviceArea.trim()) p.push("Enter your city or service area.");
    if (a.contactEmail && !isEmail(a.contactEmail)) p.push("Check the contact email.");
  }
  if (step === 2 && a.path === "special" && a.special.trim().length < 10) p.push("Describe what you want to build (a sentence or two is fine).");
  if (step === 3 && a.goals.length === 0) p.push("Pick at least one goal.");
  if (step === 4) {
    if (a.portalRequests.length === 0) p.push("Pick at least one thing customers can request in the portal.");
    if (a.portalChannels.length === 0) p.push("Pick at least one way to communicate.");
  }
  if (step === 6 && (!isHex(a.primaryColor) || !isHex(a.accentColor))) p.push("Colors must look like #1d4ed8.");
  return p;
}

export type Change = { field: string; label: string; value: string };

/**
 * Fill answers from the knowledge base. Never overwrites something the owner typed: text fields are filled only when
 * empty, lists are merged. Returns the new answers and what changed, for the owner to see.
 */
export function applyKnowledge(a: Answers, k: KnowledgeBase): { answers: Answers; changes: Change[] } {
  const next: Answers = { ...a, knowledge: k, industryAnswers: { ...a.industryAnswers } };
  const changes: Change[] = [];
  const fill = (key: "businessName" | "phone" | "contactEmail" | "city" | "hours", value: string, label: string) => {
    if (!value || a[key].trim()) return;
    next[key] = value;
    changes.push({ field: key, label, value });
  };
  fill("businessName", k.business.name, "Business name");
  fill("phone", k.business.phone, "Phone");
  fill("contactEmail", k.business.email, "Email");
  fill("city", k.business.city, "City");
  fill("hours", k.business.hours, "Hours");
  if (k.business.state && (a.state === "NC" || !a.state) && k.business.state !== a.state) {
    next.state = k.business.state;
    changes.push({ field: "state", label: "State", value: k.business.state });
  }
  if (!a.serviceArea.trim() && k.service_area.length) {
    next.serviceArea = k.service_area.slice(0, 8).join(", ");
    changes.push({ field: "serviceArea", label: "Service area", value: next.serviceArea });
  }
  if (!a.teamSize.trim() && k.team.length) {
    next.teamSize = `${k.team.length} listed on the website`;
    changes.push({ field: "teamSize", label: "Team", value: k.team.map((t) => t.name).slice(0, 5).join(", ") });
  }
  const website = k.sources.find((s) => s.kind === "website" && s.status === "read");
  if (!a.website.trim() && website) next.website = website.url;
  const socials = k.social.map((s) => s.url).filter((u) => !a.socialLinks.includes(u));
  if (socials.length) {
    next.socialLinks = [a.socialLinks.trim(), ...socials].filter(Boolean).join("\n");
    changes.push({ field: "socialLinks", label: "Social accounts", value: k.social.map((s) => s.network).join(", ") });
  }
  const def = getIndustry(next.industry);
  const found = industryAnswersFromKnowledge(def, k);
  for (const [key, val] of Object.entries(found)) {
    const cur = a.industryAnswers[key];
    if (Array.isArray(val)) {
      const merged = [...new Set([...(Array.isArray(cur) ? cur : []), ...val])];
      if (merged.length !== (Array.isArray(cur) ? cur.length : 0)) {
        next.industryAnswers[key] = merged;
        const q = def.questions.find((x) => x.key === key);
        changes.push({ field: `industry.${key}`, label: q?.label ?? key, value: val.map((v) => q?.options?.find((o) => o.value === v)?.label ?? v).join(", ") });
      }
    } else if (!cur) {
      next.industryAnswers[key] = val;
      const q = def.questions.find((x) => x.key === key);
      changes.push({ field: `industry.${key}`, label: q?.label ?? key, value: q?.options?.find((o) => o.value === val)?.label ?? val });
    }
  }
  return { answers: next, changes };
}

// ---- updates from the onboarding agent -------------------------------------------------------------------------

export type AgentUpdate = { field: string; value?: string; values?: string[] };

const TEXT_FIELDS = ["businessName", "contactName", "phone", "contactEmail", "city", "state", "serviceArea", "hours", "teamSize", "special", "notes", "portalExtra", "brandName", "tagline", "website"] as const;
type TextField = (typeof TEXT_FIELDS)[number];
const LIST_FIELDS: Record<string, (def: IndustryDef) => { value: string }[]> = {
  goals: (d) => goalsFor(d),
  bookingTypes: (d) => d.scheduling.types,
  portalRequests: (d) => d.portal.requestTypes,
  portalFeatures: (d) => d.portal.features,
  portalChannels: () => PORTAL_CHANNELS,
  addons: (d) => d.industryAddons.map((p) => ({ value: p.code })),
};
const CHOICE_FIELDS: Record<string, { value: string }[]> = {
  timeline: TIMELINES, rescheduleRule: RESCHEDULE_RULES, noticeHours: NOTICE_HOURS, modelPreference: MODEL_PREFERENCES, tone: TONES,
};

/** Fields the agent may set, described for its tool schema. */
export function agentFieldGuide(def: IndustryDef, basicAddonCodes: string[]): string {
  const opts = (xs: { value: string }[]) => xs.map((x) => x.value).join(" | ");
  const lines = [
    `Text fields (use "value"): ${TEXT_FIELDS.join(", ")}`,
    `industry (value): switch the onboarding to another industry: ${INDUSTRY_CODES.join(" | ")}`,
    ...Object.entries(CHOICE_FIELDS).map(([k, v]) => `${k} (value): ${opts(v)}`),
    ...Object.entries(LIST_FIELDS).map(([k, f]) => `${k} (values, replaces the list): ${k === "addons" ? [...basicAddonCodes, ...f(def).map((x) => x.value)].join(" | ") : opts(f(def))}`),
    ...systemsFor(def).map((s) => `systems.${s.code}.tool (value): ${opts(s.tools)}; systems.${s.code}.improve (values): ${opts(s.improve)}`),
    ...def.questions.map((q) => `industry.${q.key} (${q.type === "chips" ? "values" : "value"})${q.options ? `: ${opts(q.options)}` : ": free text"} — ${q.label}`),
  ];
  return lines.join("\n");
}

/** Apply agent updates after validating every field and option. Unknown fields or options are skipped. */
export function applyUpdates(a: Answers, updates: AgentUpdate[], basicAddonCodes: string[]): { answers: Answers; applied: AgentUpdate[] } {
  let next: Answers = { ...a, industryAnswers: { ...a.industryAnswers }, systems: { ...a.systems } };
  const applied: AgentUpdate[] = [];
  const clean = (v: unknown, max = 500) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  for (const u of updates.slice(0, 40)) {
    if (!u || typeof u.field !== "string") continue;
    const def = getIndustry(next.industry);
    const field = u.field.trim();
    const value = clean(u.value);
    const values = Array.isArray(u.values) ? [...new Set(u.values.map((x) => clean(x, 60)).filter(Boolean))] : null;
    if (field === "industry") {
      if (isIndustry(value) && value !== next.industry) {
        next = switchIndustry(next, value, next.path === "agent" ? "agent" : value === "general" ? "general" : "industry");
        applied.push({ field, value });
      }
      continue;
    }
    if ((TEXT_FIELDS as readonly string[]).includes(field)) {
      if (!value) continue;
      if (field === "contactEmail" && !isEmail(value)) continue;
      next[field as TextField] = field === "state" ? value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) : value;
      applied.push({ field, value });
      continue;
    }
    if (CHOICE_FIELDS[field]) {
      if (CHOICE_FIELDS[field].some((o) => o.value === value)) {
        (next as unknown as Record<string, unknown>)[field] = value;
        applied.push({ field, value });
      }
      continue;
    }
    if (LIST_FIELDS[field] && values) {
      const allowed = new Set([...LIST_FIELDS[field](def).map((o) => o.value), ...(field === "addons" ? basicAddonCodes : [])]);
      const ok = values.filter((v) => allowed.has(v));
      (next as unknown as Record<string, unknown>)[field] = ok;
      applied.push({ field, values: ok });
      continue;
    }
    const sys = field.match(/^systems\.(\w+)\.(tool|improve)$/);
    if (sys) {
      const sd = SYSTEMS.find((s) => s.code === sys[1]);
      if (!sd) continue;
      const cur = next.systems[sd.code];
      if (sys[2] === "tool" && sd.tools.some((t) => t.value === value)) {
        next.systems[sd.code] = { ...cur, tool: value };
        applied.push({ field, value });
      } else if (sys[2] === "improve" && values) {
        const ok = values.filter((v) => sd.improve.some((t) => t.value === v));
        next.systems[sd.code] = { ...cur, improve: ok };
        applied.push({ field, values: ok });
      }
      continue;
    }
    const iq = field.match(/^industry\.(\w+)$/);
    if (iq) {
      const q = def.questions.find((x) => x.key === iq[1]);
      if (!q) continue;
      if (q.type === "chips" && values) {
        const ok = values.filter((v) => q.options?.some((o) => o.value === v));
        next.industryAnswers[q.key] = ok;
        applied.push({ field, values: ok });
      } else if (q.type === "choice" && q.options?.some((o) => o.value === value)) {
        next.industryAnswers[q.key] = value;
        applied.push({ field, value });
      } else if ((q.type === "text" || q.type === "textarea") && value) {
        next.industryAnswers[q.key] = value;
        applied.push({ field, value });
      }
    }
  }
  return { answers: next, applied };
}

// ---- Factory intake ---------------------------------------------------------------------------------------------

export type IntakeRow = { section: "idea" | "discovery" | "users" | "workflow" | "data" | "scope"; field_key: string; answer: unknown };

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()).replace(/[^a-z0-9_]/g, "_").slice(0, 60);

/** Factory intake rows (factory_intake_answers, at most 120, each under 8 KB). Empty answers are skipped. */
export function toIntakeRows(a: Answers): IntakeRow[] {
  const rows: IntakeRow[] = [];
  const add = (section: IntakeRow["section"], key: string, v: unknown) => {
    if (Array.isArray(v)) {
      if (v.length) rows.push({ section, field_key: snake(key), answer: v.slice(0, 60).map((x) => String(x).slice(0, 120)) });
    } else if (typeof v === "string") {
      if (v.trim()) rows.push({ section, field_key: snake(key), answer: v.trim().slice(0, 2000) });
    } else if (v && typeof v === "object") {
      rows.push({ section, field_key: snake(key), answer: v });
    }
  };
  add("idea", "industry", a.industry);
  add("idea", "onboarding_path", a.path);
  for (const k of ["businessName", "contactName", "phone", "contactEmail", "city", "state", "serviceArea", "hours", "teamSize", "website", "brandName", "tagline", "primaryColor", "accentColor", "tone"] as const) add("idea", k, a[k]);
  add("discovery", "social_links", a.socialLinks.split(/\s+/).filter(Boolean));
  add("discovery", "other_links", a.otherLinks.split(/\s+/).filter(Boolean));
  for (const [k, v] of Object.entries(a.industryAnswers)) add("discovery", `industry_${k}`, v);
  add("scope", "special_request", a.special);
  for (const s of SYSTEMS) {
    const v = a.systems[s.code];
    if (v.tool || v.improve.length) add("workflow", `system_${s.code}`, { tool: v.tool, improve: v.improve });
  }
  add("workflow", "booking_types", a.bookingTypes);
  add("scope", "goals", a.goals);
  add("scope", "timeline", a.timeline);
  add("scope", "notes", a.notes);
  add("users", "portal_requests", a.portalRequests);
  add("users", "portal_features", a.portalFeatures);
  add("users", "portal_channels", a.portalChannels);
  add("users", "portal_reschedule_rule", a.rescheduleRule);
  add("users", "portal_notice_hours", a.noticeHours);
  add("users", "portal_extra", a.portalExtra);
  add("workflow", "addons", a.addons);
  add("workflow", "usage_tier", a.usageTier);
  add("discovery", "pasted_knowledge", a.pastedKnowledge.slice(0, 2000));
  const k = a.knowledge;
  if (k) {
    // The knowledge base, split so each row stays under the onboarding RPC's 8 KB per answer.
    add("discovery", "kb_profile", { method: k.method, reviewed_at: k.reviewed_at, industry: k.industry, business: k.business, about: k.about.slice(0, 1200), brand_voice: k.brand_voice, sources: k.sources });
    add("discovery", "kb_services", k.services);
    add("discovery", "kb_team", k.team.length ? k.team : null);
    add("discovery", "kb_credentials", k.credentials);
    add("discovery", "kb_service_area", k.service_area);
    const faqs = [...k.faqs];
    while (faqs.length && JSON.stringify(faqs).length > 7000) faqs.pop();
    if (faqs.length) add("discovery", "kb_faqs", faqs);
    if (k.testimonials.length) add("discovery", "kb_testimonials", k.testimonials);
    add("discovery", "kb_policies", k.policies);
    add("discovery", "kb_social", k.social.map((s) => `${s.network}: ${s.url}`));
    add("discovery", "kb_tools_detected", k.tools_detected);
    add("discovery", "kb_issues", k.issues);
    const pages = k.pages.map((p) => ({ url: p.url, title: p.title, keep: p.keep.slice(0, 6).map((x) => x.slice(0, 200)) }));
    while (pages.length && JSON.stringify(pages).length > 7000) pages.pop();
    if (pages.length) add("discovery", "kb_pages", pages);
  }
  return rows.filter((r) => r.answer !== null).slice(0, 110);
}

/** Restore a saved draft, keeping only known keys with the right type. */
export function restoreAnswers(raw: unknown): Answers {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const industry = isIndustry(r.industry) ? (r.industry as string) : "general";
  const path = PATHS.includes(r.path as Path) ? (r.path as Path) : "general";
  const out = emptyAnswers(industry, path);
  for (const key of Object.keys(out) as (keyof Answers)[]) {
    const def = out[key];
    const v = r[key];
    if (key === "knowledge" || key === "systems" || key === "industryAnswers") continue;
    if (Array.isArray(def) && Array.isArray(v)) (out as unknown as Record<string, unknown>)[key] = v.filter((x) => typeof x === "string");
    else if (typeof def === "string" && typeof v === "string") (out as unknown as Record<string, unknown>)[key] = v;
  }
  const sys = (r.systems && typeof r.systems === "object" ? r.systems : {}) as Record<string, { tool?: unknown; improve?: unknown }>;
  for (const s of SYSTEMS) {
    const v = sys[s.code];
    if (v) out.systems[s.code] = { tool: typeof v.tool === "string" ? v.tool : "", improve: Array.isArray(v.improve) ? v.improve.filter((x): x is string => typeof x === "string") : [] };
  }
  const ia = (r.industryAnswers && typeof r.industryAnswers === "object" ? r.industryAnswers : {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(ia)) {
    if (typeof v === "string") out.industryAnswers[k] = v;
    else if (Array.isArray(v)) out.industryAnswers[k] = v.filter((x): x is string => typeof x === "string");
  }
  const kb = r.knowledge as Record<string, unknown> | null | undefined;
  out.knowledge = kb && typeof kb === "object" ? sanitizeKnowledge(kb, kb.method === "ai" ? "ai" : "basic", Array.isArray(kb.sources) ? (kb.sources as KnowledgeBase["sources"]) : []) : null;
  return out;
}
