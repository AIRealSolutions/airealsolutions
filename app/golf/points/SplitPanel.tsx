"use client";

// "Two phones, one card": splits a Dots round so each team enters its own score.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { SITE_URL } from "../lib/api";
import { TEAM_NAMES, TEAMS, type Team } from "../lib/points";
import { otherTeam, teamCardHref, type Split } from "../lib/teamcard";
import type { SyncState } from "./useTeamSync";
import styles from "../golf.module.css";

type Sync = { state: SyncState; error: string; unsaved: number; retry: () => void };

export function SyncLine({ sync, guest }: { sync: Sync; guest: boolean }) {
  const saved = sync.unsaved ? `${sync.unsaved} hole${sync.unsaved > 1 ? "s" : ""} waiting to send.` : "";
  const text = {
    connecting: "Connecting to the other phone's card…",
    ok: saved ? "Sending your score…" : "Both phones are in step.",
    offline: `No connection. Keep scoring; it sends when you're back. ${saved}`,
    stopped: sync.error,
    closed: guest
      ? `This card is closed: the round was posted, or the scorekeeper took over both teams. ${saved ? "Your last changes were not sent; tell the scorekeeper." : ""}`
      : "This team card is closed. Your scores are still on this phone.",
  }[sync.state];
  return (
    <p role="status" className={sync.state === "ok" || sync.state === "connecting" ? styles.holeMeta : styles.waiting}>
      {text}
      {sync.state === "stopped" && (
        <>
          {" "}
          <button type="button" className={styles.textButton} onClick={sync.retry}>
            Try again
          </button>
        </>
      )}
    </p>
  );
}

export default function SplitPanel({
  split,
  onStart,
  onStop,
}: {
  split: Split | null;
  onStart: (mine: Team) => Promise<void>;
  onStop: () => void;
}) {
  const [open, setOpen] = useState<boolean | null>(null); // closed until needed; open once the card is split
  const shown = open ?? Boolean(split);
  const [mine, setMine] = useState<Team>("black");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const url = split ? `${SITE_URL}${teamCardHref(split.code)}` : "";

  useEffect(() => {
    if (!url) return setQr(null);
    QRCode.toDataURL(url, { margin: 1, width: 360 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [url]);

  const start = async () => {
    setBusy(true);
    setNote("");
    try {
      await onStart(mine);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Could not split the scoring. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Golf Buddy team card", text: "Keep your team's score here:", url });
      else {
        await navigator.clipboard.writeText(url);
        setNote("Link copied.");
      }
    } catch {}
  };

  return (
    <section className={styles.card}>
      <div className={styles.holeHead}>
        <h2 className={styles.foldTitle}>📱 Score on two phones</h2>
        <button type="button" className={styles.textButton} aria-expanded={shown} aria-label={shown ? "Hide two-phone scoring" : "Open two-phone scoring"} onClick={() => setOpen(!shown)}>
          {shown ? "Hide" : "Open"}
        </button>
      </div>
      {!shown ? null : !split ? (
        <>
          <p className={styles.muted}>
            The other team opens the card on their phone and enters only their side. You enter yours, and both phones show the match.
          </p>
          <div className={styles.field} role="group" aria-label="Your team">
            <span>This phone keeps score for</span>
            <div className={styles.chips} style={{ margin: 0 }}>
              {TEAMS.map((t) => (
                <button type="button" key={t} aria-pressed={mine === t} className={`${styles.chip} ${mine === t ? styles.chipOn : ""}`} onClick={() => setMine(t)}>
                  {TEAM_NAMES[t]}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className={`button ${styles.greenButton}`} onClick={start} disabled={busy}>
            {busy ? "Setting it up…" : "Split the scoring"}
          </button>
        </>
      ) : (
        <>
          <p className={styles.muted}>
            You keep {TEAM_NAMES[split.mine]}. Have {TEAM_NAMES[otherTeam(split.mine)]} scan this, or enter the code at {SITE_URL.replace(/^https?:\/\//, "")}/golf/team.
          </p>
          <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            {qr && <img src={qr} alt={`QR code for team card ${split.code}`} width={150} height={150} style={{ borderRadius: 12, background: "#fff" }} />}
            <div>
              <p style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "0.15em", margin: "4px 0" }}>{split.code}</p>
              <button type="button" className={styles.textButton} onClick={share}>
                Share the link
              </button>
            </div>
          </div>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => {
              if (confirm("Enter both teams on this phone? The other phone's card will close. Scores so far are kept.")) onStop();
            }}
          >
            Enter both teams on this phone
          </button>
        </>
      )}
      {note && (
        <p role="status" className={styles.holeMeta}>
          {note}
        </p>
      )}
    </section>
  );
}
