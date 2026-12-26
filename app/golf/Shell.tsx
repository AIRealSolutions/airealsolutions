"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { useState } from "react";
import { GROUP_COOKIE } from "./lib/group";
import styles from "./golf.module.css";

type Link = { href: string; label: string };
const GROUP: Link[] = [
  { href: "/golf/home", label: "Golf Buddy" },
  { href: "/golf/leaderboard", label: "Leaderboard" },
  { href: "/golf/players", label: "Players" },
  { href: "/golf/stats", label: "Stats" },
  { href: "/golf/chat", label: "Chat" },
  { href: "/golf/me", label: "Me" },
];
const FRONT: Link[] = [
  { href: "#groups", label: "Groups" },
  { href: "#courses", label: "Courses" },
  { href: "#sponsors", label: "Sponsors" },
  { href: "/golf/home", label: "Sign in" },
];
const VISITOR: Link[] = [
  { href: "/golf", label: "Golf Buddy" },
  { href: "/golf/matches", label: "Public matches" },
  { href: "/golf/home", label: "Open my group" },
];
/** Pages anyone can open: the front page, shared matches (their link is the key), and joining or starting a group. */
const OPEN = new Set<string | null>([null, "rounds", "live", "team", "matches", "g", "new"]);

/** Header for the golf pages. `gate` replaces a group's own pages until this device may see them. */
export default function Shell({ group, gate, banner, children }: { group: string | null; gate: React.ReactNode | null; banner: React.ReactNode; children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const front = segment === null;
  // Phones from before there were groups have no group cookie yet. Set it before anything on the page reads it.
  useState(() => {
    if (typeof document !== "undefined" && group && !document.cookie.includes(`${GROUP_COOKIE}=`)) {
      document.cookie = `${GROUP_COOKIE}=${group}; path=/golf; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    }
  });
  return (
    <>
      <header className="site-header">
        <a className="brand" href="/" aria-label="AI Real Solutions home">
          <span className="brand-mark">
            <img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" />
          </span>
          {front ? <strong>Golf Buddy</strong> : <span>Real Solutions</span>}
        </a>
        <nav aria-label="Golf Buddy navigation" className={`${styles.nav} ${front ? styles.navFront : ""}`}>
          {(front ? FRONT : group ? GROUP : VISITOR).map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
          {front || !group ? (
            segment !== "new" && (
              <a className="nav-cta" href="/golf/new">
                Start a group
              </a>
            )
          ) : (
            <a className="nav-cta" href="/golf/home#games" aria-label="Start a round">
              <span className={styles.longLabel}>Start a round</span>
              <span className={styles.shortLabel}>Play</span>
            </a>
          )}
        </nav>
      </header>
      {!front && banner}
      {OPEN.has(segment) ? children : (gate ?? children)}
    </>
  );
}
