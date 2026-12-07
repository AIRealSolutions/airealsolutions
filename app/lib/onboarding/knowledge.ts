// Knowledge base: what the Discovery agent found in a business's website, social profiles, other accounts and pasted
// text. It pre-fills onboarding, routes the business to the right industry onboarding, and becomes the knowledge the
// AI receptionist and other agents answer from. Shared by the server route and the browser. No secrets here.

import type { IndustryDef, Option } from "./catalog-data";
import { INDUSTRY_CODES, getIndustry } from "./industries";

export type SourceKind = "website" | "facebook" | "instagram" | "linkedin" | "google_business" | "youtube" | "tiktok" | "x" | "yelp" | "listing_profile" | "other" | "pasted";

export type KnowledgeSource = { kind: SourceKind; url: string; status: "read" | "linked" | "failed"; note: string };

export type KnowledgeBase = {
  reviewed_at: string;
  method: "ai" | "basic";
  sources: KnowledgeSource[];
  industry: { code: string; confidence: "high" | "medium" | "low"; why: string };
  business: { name: string; phone: string; email: string; street: string; city: string; state: string; zip: string; hours: string; founded: string };
  about: string;
  services: string[];
  team: { name: string; role: string }[];
  credentials: string[]; // licenses, certifications, designations, awards
  service_area: string[];
  faqs: { q: string; a: string }[];
  testimonials: { quote: string; who: string }[];
  policies: string[]; // cancellation, payment, warranty, privacy statements in their own words
  brand_voice: string;
  social: { network: string; url: string }[];
  tools_detected: string[]; // booking, CRM, payments or listing tools seen in links
  pages: { url: string; title: string; keep: string[] }[];
  issues: string[]; // gaps worth fixing
};

const LIM = { list: 24, faqs: 15, team: 20, pages: 10, keep: 8, sources: 12, testimonials: 8 };
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const strs = (v: unknown, n = LIM.list, max = 300) =>
  (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean) : []).filter((x, i, all) => all.indexOf(x) === i).slice(0, n);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export const SOCIAL_NETWORKS = ["facebook", "instagram", "linkedin", "google_business", "youtube", "tiktok", "x", "yelp", "nextdoor"];
const SOURCE_KINDS: SourceKind[] = ["website", "facebook", "instagram", "linkedin", "google_business", "youtube", "tiktok", "x", "yelp", "listing_profile", "other", "pasted"];

/** What kind of account a URL is. */
export function sourceKind(url: string): SourceKind {
  let h = "";
  try {
    h = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "other";
  }
  if (/(^|\.)facebook\.com$|(^|\.)fb\.com$/.test(h)) return "facebook";
  if (/(^|\.)instagram\.com$/.test(h)) return "instagram";
  if (/(^|\.)linkedin\.com$/.test(h)) return "linkedin";
  if (/^g\.page$|^maps\.app\.goo\.gl$|^business\.google\.com$|^(maps\.)?google\.com$/.test(h)) return "google_business";
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(h)) return "youtube";
  if (/(^|\.)tiktok\.com$/.test(h)) return "tiktok";
  if (/(^|\.)(x|twitter)\.com$/.test(h)) return "x";
  if (/(^|\.)yelp\.com$/.test(h)) return "yelp";
  if (/(^|\.)(zillow|realtor|redfin|homes|houzz|angi|homeadvisor|thumbtack|healthgrades|zocdoc|vitals|brokercheck\.finra|adviserinfo\.sec|bbb|nextdoor)\.(com|org|gov)$/.test(h)) return "listing_profile";
  return "website";
}

export function sanitizeKnowledge(raw: unknown, method: KnowledgeBase["method"], sources: KnowledgeSource[]): KnowledgeBase {
  const r = obj(raw);
  const b = obj(r.business);
  const i = obj(r.industry);
  const code = str(i.code, 40);
  const conf = str(i.confidence, 10);
  const email = str(b.email, 120);
  return {
    reviewed_at: str(r.reviewed_at, 40) || new Date().toISOString(),
    method,
    sources: sources
      .filter((s) => SOURCE_KINDS.includes(s.kind))
      .slice(0, LIM.sources)
      .map((s) => ({ kind: s.kind, url: str(s.url, 400), status: (["read", "linked", "failed"] as const).includes(s.status) ? s.status : "linked", note: str(s.note, 200) })),
    industry: {
      code: INDUSTRY_CODES.includes(code) ? code : "general",
      confidence: conf === "high" || conf === "medium" ? conf : "low",
      why: str(i.why, 300),
    },
    business: {
      name: str(b.name, 120), phone: str(b.phone, 40), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
      street: str(b.street, 160), city: str(b.city, 80), state: str(b.state, 2).toUpperCase().replace(/[^A-Z]/g, ""), zip: str(b.zip, 10),
      hours: str(b.hours, 200), founded: str(b.founded, 40),
    },
    about: str(r.about, 1500),
    services: strs(r.services, LIM.list, 120),
    team: arr(r.team).map(obj).map((t) => ({ name: str(t.name, 80), role: str(t.role, 80) })).filter((t) => t.name).slice(0, LIM.team),
    credentials: strs(r.credentials, LIM.list, 160),
    service_area: strs(r.service_area, LIM.list, 80),
    faqs: arr(r.faqs).map(obj).map((f) => ({ q: str(f.q, 200), a: str(f.a, 600) })).filter((f) => f.q && f.a).slice(0, LIM.faqs),
    testimonials: arr(r.testimonials).map(obj).map((t) => ({ quote: str(t.quote, 400), who: str(t.who, 80) })).filter((t) => t.quote).slice(0, LIM.testimonials),
    policies: strs(r.policies, LIM.list, 300),
    brand_voice: str(r.brand_voice, 200),
    social: arr(r.social).map(obj).map((s) => ({ network: str(s.network, 30).toLowerCase(), url: str(s.url, 300) }))
      .filter((s, idx, all) => SOCIAL_NETWORKS.includes(s.network) && /^https:\/\//i.test(s.url) && all.findIndex((x) => x.network === s.network) === idx)
      .slice(0, 10),
    tools_detected: strs(r.tools_detected, 12, 60),
    pages: arr(r.pages).map(obj).map((p) => ({ url: str(p.url, 400), title: str(p.title, 120), keep: strs(p.keep, LIM.keep, 300) }))
      .filter((p) => /^https?:\/\//i.test(p.url)).slice(0, LIM.pages),
    issues: strs(r.issues, 10, 300),
  };
}

/** How many useful items the knowledge base holds (shown to the owner). */
export function knowledgeCount(k: KnowledgeBase): number {
  return k.services.length + k.team.length + k.credentials.length + k.service_area.length + k.faqs.length + k.testimonials.length +
    k.policies.length + k.social.length + (k.about ? 1 : 0) + Object.values(k.business).filter(Boolean).length;
}

/** All the text the knowledge base holds, lowercased, for matching options. */
export function knowledgeText(k: KnowledgeBase): string {
  return [k.about, ...k.services, ...k.credentials, ...k.faqs.map((f) => `${f.q} ${f.a}`), ...k.pages.flatMap((p) => [p.title, ...p.keep])].join("\n").toLowerCase();
}

/** Options whose keywords (or label) appear in the text. */
export function matchOptions(options: Option[] | undefined, text: string): string[] {
  if (!options || !text) return [];
  return options
    .filter((op) => {
      if (op.kw) {
        try {
          return new RegExp(op.kw, "i").test(text);
        } catch {
          return false;
        }
      }
      return op.label.length > 4 && text.includes(op.label.toLowerCase());
    })
    .map((op) => op.value);
}

/** Answers to industry questions the knowledge base supports (only questions marked fromKnowledge). */
export function industryAnswersFromKnowledge(def: IndustryDef, k: KnowledgeBase): Record<string, string | string[]> {
  const text = knowledgeText(k);
  const out: Record<string, string | string[]> = {};
  for (const q of def.questions) {
    if (!q.fromKnowledge) continue;
    const hits = matchOptions(q.options, text);
    if (!hits.length) continue;
    out[q.key] = q.type === "chips" ? hits : hits[0];
  }
  return out;
}

/** Rule-based industry guess from text (fallback when the AI is unavailable). */
export function guessIndustry(text: string): KnowledgeBase["industry"] {
  const t = text.toLowerCase();
  const scores = INDUSTRY_CODES.filter((c) => c !== "general").map((code) => {
    const def = getIndustry(code);
    const hits = def.signals.filter((s) => t.includes(s));
    return { code, hits };
  }).sort((a, b) => b.hits.length - a.hits.length);
  const top = scores[0];
  if (!top || top.hits.length === 0) return { code: "general", confidence: "low", why: "No clear industry signals found." };
  const second = scores[1]?.hits.length ?? 0;
  const confidence = top.hits.length >= 3 && top.hits.length >= second * 2 ? "high" : top.hits.length >= 2 ? "medium" : "low";
  return { code: top.code, confidence, why: `Mentions ${top.hits.slice(0, 4).map((h) => `"${h}"`).join(", ")}.` };
}
