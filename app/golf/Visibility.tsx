"use client";

import styles from "./golf.module.css";

/** Private or public. Either way, anyone with the match's link can open it. */
export default function Visibility({ isPublic, onChange, disabled }: { isPublic: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={styles.field} role="group" aria-label="Who can find this match">
      <span>Who can find this match?</span>
      <div className={styles.chips} style={{ margin: 0 }}>
        {[false, true].map((v) => (
          <button type="button" key={String(v)} aria-pressed={isPublic === v} disabled={disabled} className={`${styles.chip} ${isPublic === v ? styles.chipOn : ""}`} onClick={() => onChange(v)}>
            {v ? "Public" : "Private"}
          </button>
        ))}
      </div>
      <small className={styles.muted}>
        {isPublic ? "Listed on the public matches page for anyone to see." : "Only your group, and anyone you send the link to."}
      </small>
    </div>
  );
}
