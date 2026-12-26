"use client";

import { useEffect } from "react";
import type { Spot, Sponsor } from "./lib/sponsors";
import styles from "./golf.module.css";

const SEEN_KEY = "golfbuddy.sponsors.seen";

/** One sponsor on the scorecard. Counted once per hole and round, after it has been up for a second. */
export default function HoleSponsor({ sponsor, spot, label, courseId, seenKey }: { sponsor: Sponsor | null; spot: Exclude<Spot, "air">; label: string; courseId: number; seenKey: string }) {
  const id = sponsor?.id;
  useEffect(() => {
    if (!id) return;
    const key = `${seenKey}|${spot}|${id}`;
    const timer = setTimeout(() => {
      try {
        const seen = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]") as string[];
        if (seen.includes(key)) return;
        localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, key].slice(-120)));
      } catch {}
      fetch("/golf/sponsor/seen", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ course: courseId, id, spot }) }).catch(() => {});
    }, 1000);
    return () => clearTimeout(timer);
  }, [id, spot, courseId, seenKey]);

  if (!sponsor) return null;
  const body = (
    <>
      <small>{label}</small>
      <strong>{sponsor.name}</strong>
      {spot === "card" && sponsor.line && <span>{sponsor.line}</span>}
    </>
  );
  return sponsor.url ? (
    <a className={styles.holeSponsor} href={`/golf/sponsor/${sponsor.id}?course=${courseId}`} target="_blank" rel="sponsored nofollow noopener">
      {body}
    </a>
  ) : (
    <div className={styles.holeSponsor}>{body}</div>
  );
}
