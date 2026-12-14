"use client";
// Makes the links in agent replies clickable: markdown links [text](url), bare https:// addresses and Office pages
// such as /office/notes. Only http(s) and /office/ links become links; everything else stays plain text.
import { Fragment } from "react";

export type FoundLink = { url: string; title: string };

const PATTERN = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+|\/office\/[^\s)]*)\)|(https?:\/\/[^\s<>"'`)\]]+)|(?<![\w/])(\/office\/[a-z0-9\-/?=&%.]*[a-z0-9/])/gi;
const TRAILING = /[.,;:!?'"*]+$/;

type Part = { text: string } | { text: string; href: string };

function parts(text: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(PATTERN)) {
    const at = m.index ?? 0;
    let label: string, href: string, used = m[0];
    if (m[1] && m[2]) { label = m[1]; href = m[2]; }
    else {
      href = (m[3] || m[4]).replace(TRAILING, "");
      used = href;
      label = href;
    }
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: label, href });
    last = at + used.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Every link in a piece of text, deduplicated, with the best label found for it. */
export function findLinks(text: string): FoundLink[] {
  const seen = new Map<string, string>();
  for (const p of parts(text)) if ("href" in p && !seen.has(p.href)) seen.set(p.href, p.text === p.href ? shortUrl(p.href) : p.text);
  return [...seen].map(([url, title]) => ({ url, title }));
}

export function shortUrl(url: string): string {
  try {
    if (url.startsWith("/")) return url;
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname.length > 32 ? `${u.pathname.slice(0, 30)}…` : u.pathname;
    return `${u.hostname.replace(/^www\./, "")}${path}`;
  } catch {
    return url;
  }
}

export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {parts(text).map((p, i) =>
        "href" in p ? (
          <a key={i} href={p.href} {...(p.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
            style={{ color: "inherit", textDecoration: "underline", fontWeight: 700, overflowWrap: "anywhere" }}>
            {p.text === p.href ? shortUrl(p.href) : p.text}
          </a>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

/** The pages the agent cited for an answer, as small links under it. */
export function Sources({ sources }: { sources: FoundLink[] }) {
  if (!sources.length) return null;
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8, fontSize: ".8rem" }}>
      <span style={{ fontWeight: 800, opacity: 0.7 }}>Sources:</span>
      {sources.map((s, i) => (
        <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer nofollow" title={s.url}
          style={{ background: "#fff", border: "1px solid #dfe5ec", borderRadius: 99, padding: "1px 8px", color: "#1d4ed8" }}>
          {i + 1}. {s.title.length > 48 ? `${s.title.slice(0, 46)}…` : s.title}
        </a>
      ))}
    </span>
  );
}
