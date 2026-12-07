// Server-only: fetch a facility's public website safely and turn its pages into plain text for the Site Review agent.
// - only http/https on ports 80/443, no credentials in the URL
// - every connection (including redirects) resolves DNS through a lookup that refuses private, loopback, link-local,
//   CGNAT, multicast and metadata addresses, so a hostile URL or DNS answer can't reach internal services
// - short timeouts, size caps, at most a handful of same-site pages

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

export type CrawledPage = {
  url: string;
  title: string;
  description: string;
  headings: string[];
  text: string;
  links: { href: string; text: string }[];
  phones: string[];
  emails: string[];
  social: string[];
  jsonld: unknown[];
};

export class CrawlError extends Error {}

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;
const UA = "Mozilla/5.0 (compatible; YardBoostSiteReview/1.0; +https://airealsolutions.com)";

// ---- address checks --------------------------------------------------------------------------------------------

export function isPublicAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 169 && b === 254) return false; // link-local, cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return false;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicAddress(mapped[1]);
    if (/^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v)) return false; // ULA, link-local, multicast
    if (v.startsWith("64:ff9b:") || v.startsWith("2001:db8")) return false;
    return true;
  }
  return false;
}

type LookupCb = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

function safeLookup(allowPrivate: boolean) {
  return (hostname: string, options: dns.LookupOptions, cb: LookupCb) => {
    dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
      if (err) return cb(err, "", 0);
      const list = (addrs as dns.LookupAddress[]).filter((x) => allowPrivate || isPublicAddress(x.address));
      if (!list.length) return cb(Object.assign(new Error(`Refusing to connect to a private address for ${hostname}`), { code: "EPRIVATE" }), "", 0);
      if (options.all) return cb(null, list);
      cb(null, list[0].address, list[0].family);
    });
  };
}

/** `anyPort` is for tests against a local server only. */
export function normalizeUrl(input: string, anyPort = false): URL {
  let s = String(input || "").trim();
  if (!s) throw new CrawlError("Enter your website address.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new CrawlError("That doesn't look like a website address.");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new CrawlError("Only http and https websites can be reviewed.");
  if (u.username || u.password) throw new CrawlError("Website addresses with a username or password can't be reviewed.");
  if (!anyPort && u.port && u.port !== "80" && u.port !== "443") throw new CrawlError("Only standard web ports can be reviewed.");
  if (!u.hostname.includes(".") && !net.isIP(u.hostname)) throw new CrawlError("Enter a full website address, like aicrecycling.com.");
  u.hash = "";
  return u;
}

// ---- fetching --------------------------------------------------------------------------------------------------

type Fetched = { url: string; status: number; contentType: string; body: string };

function getOnce(u: URL, allowPrivate: boolean): Promise<{ status: number; location?: string; contentType: string; body: string }> {
  return new Promise((resolve, reject) => {
    // Node does not call `lookup` for IP-literal hosts, so check those here.
    const literal = u.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(literal) && !allowPrivate && !isPublicAddress(literal)) {
      return reject(Object.assign(new Error(`Refusing to connect to a private address ${literal}`), { code: "EPRIVATE" }));
    }
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      u,
      {
        method: "GET",
        lookup: safeLookup(allowPrivate) as unknown as typeof dns.lookup,
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Encoding": "identity" },
        timeout: TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        const contentType = String(res.headers["content-type"] || "");
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ status, location: res.headers.location, contentType, body: "" });
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            resolve({ status, contentType, body: Buffer.concat(chunks).toString("utf8") });
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, contentType, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new CrawlError("The website took too long to answer.")));
    req.on("error", reject);
    req.end();
  });
}

export async function fetchPage(start: URL, allowPrivate = false): Promise<Fetched> {
  let u = start;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const r = await getOnce(u, allowPrivate);
    if (r.location) {
      u = normalizeUrl(new URL(r.location, u).toString(), allowPrivate);
      continue;
    }
    return { url: u.toString(), status: r.status, contentType: r.contentType, body: r.body };
  }
  throw new CrawlError("The website redirects too many times.");
}

// ---- parsing ---------------------------------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", copy: "©", reg: "®", trade: "™" };
export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
const clean = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

const SOCIAL_HOSTS = /(^|\.)((facebook|instagram|tiktok|linkedin|nextdoor|youtube|x|twitter)\.com|g\.page|maps\.app\.goo\.gl)$/i;

export function parseHtml(html: string, pageUrl: string): CrawledPage {
  const base = new URL(pageUrl);
  const jsonld: unknown[] = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      jsonld.push(JSON.parse(m[1].trim()));
    } catch {
      /* ignore broken JSON-LD */
    }
  }
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const description = decode(html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ?? html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i)?.[1] ?? "").trim();

  const links: CrawledPage["links"] = [];
  const phones = new Set<string>();
  const emails = new Set<string>();
  const social = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = decode(m[1].trim());
    const text = clean(m[2]).slice(0, 80);
    if (/^tel:/i.test(href)) phones.add(href.slice(4).replace(/[^\d+]/g, ""));
    else if (/^mailto:/i.test(href)) emails.add(href.slice(7).split("?")[0].trim().toLowerCase());
    else {
      try {
        const abs = new URL(href, base);
        if (!/^https?:$/.test(abs.protocol)) continue;
        abs.hash = "";
        if (SOCIAL_HOSTS.test(abs.hostname)) social.add(abs.toString());
        else links.push({ href: abs.toString(), text });
      } catch {
        /* bad href */
      }
    }
  }

  const body = html
    .replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const headings = [...body.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((m) => clean(m[1])).filter(Boolean).slice(0, 40);
  const text = decode(
    body
      .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr|\/section|\/article|\/header|\/footer)[^>]*>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\r]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  for (const m of text.matchAll(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g)) phones.add(m[0].replace(/[^\d]/g, ""));
  for (const m of text.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) emails.add(m[0].toLowerCase());

  return {
    url: pageUrl,
    title,
    description,
    headings,
    text: text.slice(0, 12000),
    links,
    phones: [...phones].filter((p) => p.replace(/\D/g, "").length >= 10).slice(0, 5),
    emails: [...emails].filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e)).slice(0, 5),
    social: [...social].slice(0, 10),
    jsonld,
  };
}

// ---- crawl -----------------------------------------------------------------------------------------------------

const PRIORITY = /(service|recycl|accept|material|what-we|price|rate|metal|contain|roll-?off|dumpster|about|contact|location|hour|faq|car|auto|demoli|tank|scrap)/i;
const SKIP = /\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3)(\?|$)|\/(wp-admin|wp-login|cart|checkout|account|feed)\b|[?&](replytocom|share)=/i;

const sameSite = (a: URL, b: URL) => a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "");

/** Home page plus up to `maxPages - 1` same-site pages, most relevant first. */
export async function crawlSite(input: string, opts: { maxPages?: number; allowPrivate?: boolean } = {}): Promise<CrawledPage[]> {
  const maxPages = Math.min(opts.maxPages ?? 8, 12);
  const start = normalizeUrl(input, opts.allowPrivate);
  let home: Fetched;
  try {
    home = await fetchPage(start, opts.allowPrivate);
  } catch (e) {
    if (e instanceof CrawlError) throw e;
    const code = (e as NodeJS.ErrnoException)?.code;
    if (code === "EPRIVATE") throw new CrawlError("That address points to a private network and can't be reviewed.");
    if (code === "ENOTFOUND") throw new CrawlError("We couldn't find that website. Check the address.");
    throw new CrawlError("We couldn't reach that website.");
  }
  if (home.status >= 400) throw new CrawlError(`The website answered with an error (${home.status}).`);
  if (!/html|xml|^$/i.test(home.contentType)) throw new CrawlError("That address isn't a web page.");
  const pages = [parseHtml(home.body, home.url)];
  const homeUrl = new URL(home.url);

  const seen = new Set([homeUrl.toString().replace(/\/$/, "")]);
  const candidates = pages[0].links
    .map((l) => ({ ...l, u: new URL(l.href) }))
    .filter((l) => sameSite(l.u, homeUrl) && !SKIP.test(l.u.toString()))
    .map((l) => ({ ...l, key: (l.u.origin + l.u.pathname).replace(/\/$/, ""), score: (PRIORITY.test(l.u.pathname) ? 2 : 0) + (PRIORITY.test(l.text) ? 1 : 0) }))
    .filter((l, i, all) => all.findIndex((x) => x.key === l.key) === i && !seen.has(l.key))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPages - 1);

  const results = await Promise.allSettled(candidates.map((c) => fetchPage(normalizeUrl(c.u.origin + c.u.pathname + c.u.search, opts.allowPrivate), opts.allowPrivate)));
  for (const r of results) {
    if (r.status !== "fulfilled" || r.value.status >= 400 || !/html/i.test(r.value.contentType)) continue;
    const key = r.value.url.replace(/[#?].*$/, "").replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    pages.push(parseHtml(r.value.body, r.value.url));
  }
  return pages;
}
