// Site Review: what the review agent found on a facility's current website, how it fills the wizard, and how the old
// site's content is carried into the new one. Shared by the server route and the browser. No secrets here.

import { EMPTY_ANSWERS, type Answers } from "./answers";
import { FACILITY_TYPES, MATERIALS, SERVICES, SOCIAL_CHANNELS } from "./recycling";

export type ReviewPage = {
  url: string;
  title: string;
  summary: string;
  keep: string[]; // facts and statements from this page that must survive in the new site
  new_route: string; // where that content lives in the new site (old URL redirects here)
};

export type SiteReview = {
  url: string;
  reviewed_at: string;
  source: "ai" | "basic";
  business: { name: string; phone: string; email: string; street: string; city: string; state: string; zip: string; hours: string; founded: string };
  facility_type: string;
  materials: string[]; // MATERIALS keys
  other_materials: string[]; // things they take that are not in our list
  services: string[]; // SERVICES values
  other_services: string[];
  rules: { conditions: string[]; never: string[] };
  prices_posted: boolean;
  social: { network: string; url: string }[];
  about: string;
  pages: ReviewPage[];
  issues: string[]; // problems with the current site worth fixing
};

const LIM = { pages: 12, keep: 10, list: 24, social: 8, issues: 10 };
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const strs = (v: unknown, n = LIM.list, max = 300) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean) : []).filter((x, i, all) => all.indexOf(x) === i).slice(0, n);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export const NEW_ROUTES = ["/", "/prices", "/what-we-take", "/containers", "/contact", "/about"] as const;

/** Pick the new-site page an old page's content belongs on (and redirects to). */
export function routeFor(url: string, title = ""): string {
  let path = "/";
  try {
    path = new URL(url).pathname.toLowerCase();
  } catch {
    /* keep "/" */
  }
  if (path === "/" || path === "" || /\/(index|home)(\.\w+)?$/.test(path)) return "/";
  // The address says more than the title (titles often repeat the business name, e.g. "... Scrap & Metal").
  const title0 = title.toLowerCase().split(/\s[|–—-]\s/)[0];
  for (const t of [path, title0]) {
    if (/price|rate|pay/.test(t)) return "/prices";
    if (/contain|roll-?off|dumpster|service/.test(t)) return "/containers";
    if (/recycl|accept|material|what-we|metal|buy|take/.test(t)) return "/what-we-take";
    if (/contact|location|direction|hour|find-us/.test(t)) return "/contact";
    if (/about|history|story|team/.test(t)) return "/about";
  }
  return "/about";
}

export function sanitizeSiteReview(raw: unknown, url: string, source: SiteReview["source"]): SiteReview {
  const r = obj(raw);
  const b = obj(r.business);
  const keys = new Set(MATERIALS.map((m) => m.key));
  const services = new Set(SERVICES.map((s) => s.value));
  const networks = new Set(SOCIAL_CHANNELS.map((s) => s.value));
  const pages: ReviewPage[] = [];
  for (const p of Array.isArray(r.pages) ? r.pages : []) {
    const po = obj(p);
    const purl = str(po.url, 500);
    if (!/^https?:\/\//i.test(purl) || pages.some((x) => x.url === purl)) continue;
    const title = str(po.title, 120);
    pages.push({ url: purl, title, summary: str(po.summary, 400), keep: strs(po.keep, LIM.keep, 400), new_route: (NEW_ROUTES as readonly string[]).includes(str(po.new_route)) ? str(po.new_route) : routeFor(purl, title) });
    if (pages.length >= LIM.pages) break;
  }
  const social: SiteReview["social"] = [];
  for (const s of Array.isArray(r.social) ? r.social : []) {
    const so = obj(s);
    const network = str(so.network, 30).toLowerCase();
    const surl = str(so.url, 300);
    if (networks.has(network) && /^https:\/\//i.test(surl) && !social.some((x) => x.network === network)) social.push({ network, url: surl });
    if (social.length >= LIM.social) break;
  }
  const ft = str(r.facility_type, 40);
  const rules = obj(r.rules);
  return {
    url,
    reviewed_at: str(r.reviewed_at, 40) || new Date().toISOString(),
    source,
    business: {
      name: str(b.name, 120), phone: str(b.phone, 40), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(b.email, 120)) ? str(b.email, 120) : "",
      street: str(b.street, 160), city: str(b.city, 80), state: str(b.state, 2).toUpperCase().replace(/[^A-Z]/g, ""), zip: str(b.zip, 10),
      hours: str(b.hours, 200), founded: str(b.founded, 40),
    },
    facility_type: FACILITY_TYPES.some((f) => f.value === ft) ? ft : "",
    materials: strs(r.materials, 40, 40).filter((k) => keys.has(k)),
    other_materials: strs(r.other_materials, LIM.list, 80),
    services: strs(r.services, 20, 40).filter((s) => services.has(s)),
    other_services: strs(r.other_services, LIM.list, 80),
    rules: { conditions: strs(rules.conditions, LIM.list, 300), never: strs(rules.never, LIM.list, 200) },
    prices_posted: r.prices_posted === true,
    social,
    about: str(r.about, 1500),
    pages,
    issues: strs(r.issues, LIM.issues, 300),
  };
}

export type Change = { field: string; label: string; value: string };

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

/**
 * Fill the wizard from a review. Never overwrites something the owner typed: text fields are filled only when empty
 * (or still at their default), lists are merged. Returns the new answers and what changed, for the owner to see.
 */
export function applySiteReview(a: Answers, r: SiteReview): { answers: Answers; changes: Change[] } {
  const next: Answers = { ...a, siteReview: r };
  const changes: Change[] = [];
  const fill = (key: "businessName" | "phone" | "contactEmail" | "city" | "hours" | "state", value: string, label: string) => {
    if (!value) return;
    const cur = a[key].trim();
    if (cur && cur !== EMPTY_ANSWERS[key]) return;
    if (cur === value) return;
    next[key] = value;
    changes.push({ field: key, label, value });
  };
  fill("businessName", r.business.name, "Business name");
  fill("phone", r.business.phone, "Phone");
  fill("contactEmail", r.business.email, "Contact email");
  fill("city", r.business.city, "City");
  fill("state", r.business.state, "State");
  fill("hours", r.business.hours, "Hours");
  if (!a.website.trim()) next.website = r.url;

  if (r.facility_type && a.facilityType === EMPTY_ANSWERS.facilityType && r.facility_type !== a.facilityType) {
    next.facilityType = r.facility_type;
    changes.push({ field: "facilityType", label: "Facility type", value: FACILITY_TYPES.find((f) => f.value === r.facility_type)?.label ?? r.facility_type });
  }
  if (r.materials.length) {
    // Untouched default list: replace with what the site lists. Otherwise add to the owner's choices.
    const merged = sameList(a.materials, EMPTY_ANSWERS.materials) ? [...r.materials] : union(a.materials, r.materials);
    if (!sameList(merged, a.materials)) {
      next.materials = merged;
      changes.push({ field: "materials", label: "Materials", value: `${r.materials.length} found on your site` });
    }
  }
  const svc = union(a.services, r.services);
  if (svc.length !== a.services.length) {
    next.services = svc;
    changes.push({ field: "services", label: "Services", value: r.services.map((s) => SERVICES.find((x) => x.value === s)?.label ?? s).join(", ") });
  }
  const soc = union(a.social, r.social.map((s) => s.network));
  if (soc.length !== a.social.length) {
    next.social = soc;
    changes.push({ field: "social", label: "Social accounts", value: r.social.map((s) => s.network).join(", ") });
  }
  const status = r.prices_posted ? "good" : "basic";
  if (a.websiteStatus === EMPTY_ANSWERS.websiteStatus && status !== a.websiteStatus) {
    next.websiteStatus = status;
    changes.push({ field: "websiteStatus", label: "Website", value: "Prices already posted" });
  }
  return { answers: next, changes };
}

/** Old URL → new route, for 301 redirects so bookmarks and search rankings keep working. */
export function redirectMap(r: SiteReview): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const p of r.pages) {
    let from = "/";
    try {
      from = new URL(p.url).pathname || "/";
    } catch {
      continue;
    }
    if (from !== p.new_route && !out.some((x) => x.from === from)) out.push({ from, to: p.new_route });
  }
  return out;
}
