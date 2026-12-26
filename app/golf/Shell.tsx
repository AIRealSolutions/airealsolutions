"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import styles from "./golf.module.css";

const GROUP = [
  { href: "/golf/home", label: "Golf Buddy" },
  { href: "/golf/leaderboard", label: "Leaderboard" },
  { href: "/golf/players", label: "Players" },
  { href: "/golf/stats", label: "Stats" },
  { href: "/golf/chat", label: "Chat" },
  { href: "/golf/me", label: "Me" },
];
const PUBLIC = [
  { href: "#groups", label: "Groups" },
  { href: "#courses", label: "Courses" },
  { href: "#sponsors", label: "Sponsors" },
  { href: "/golf/home", label: "Sign in" },
];

/** Header for the golf pages. The front page (/golf) is public; every other page waits for the group PIN when one is set. */
export default function Shell({ gate, banner, children }: { gate: React.ReactNode | null; banner: React.ReactNode; children: React.ReactNode }) {
  const front = useSelectedLayoutSegment() === null;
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
          {(front ? PUBLIC : GROUP).map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
          {front ? (
            <a className="nav-cta" href="#start">
              Get started
            </a>
          ) : (
            <a className="nav-cta" href="/golf/home#games" aria-label="Start a round">
              <span className={styles.longLabel}>Start a round</span>
              <span className={styles.shortLabel}>Play</span>
            </a>
          )}
        </nav>
      </header>
      {!front && banner}
      {front ? children : (gate ?? children)}
    </>
  );
}
