"use client";

import { useState } from "react";
import { golfRpc, type Group } from "../lib/api";
import InviteLink from "../InviteLink";
import styles from "../golf.module.css";

const KINDS = { group: "Group", club: "Club", tournament: "Tournament" } as const;

/** The group's name and details, and the link that opens it on a player's phone. */
export default function GroupSetup({ group, pin, onSaved }: { group: Group; pin: string; onSaved: () => Promise<unknown> }) {
  const d = group.details ?? {};
  const [kind, setKind] = useState(group.kind ?? "group");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const word = KINDS[kind].toLowerCase();

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget).entries());
    setBusy(true);
    setError("");
    try {
      const r = await golfRpc<{ error?: string }>("golf_group_save", { p_pin: pin, p: { ...fields, kind } });
      if (r.error) setError(r.error);
      else await onSaved();
    } catch (x) {
      setError(x instanceof TypeError ? "No connection. Try again." : (x as Error).message);
    }
    setBusy(false);
  };
  const text = (name: string, label: string, value: string | undefined, max: number, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={styles.field}>
      <span>{label}</span>
      <input className={styles.input} name={name} defaultValue={value ?? ""} maxLength={max} {...more} />
    </label>
  );

  return (
    <>
      <section className={styles.card} style={{ maxWidth: 640 }}>
        <h2>Name and details</h2>
        <p className={styles.muted}>Players see this at the top of the {word}&apos;s page and on your invite link. Only the name is required.</p>
        <form onSubmit={save}>
          <div className={styles.field} role="group" aria-label="What are you running?">
            <span>What are you running?</span>
            <div className={styles.chips} style={{ margin: 0 }}>
              {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} className={`${styles.chip} ${kind === k ? styles.chipOn : ""}`} onClick={() => setKind(k)}>
                  {KINDS[k]}
                </button>
              ))}
            </div>
          </div>
          {text("name", `${KINDS[kind]} name`, group.name, 60, { required: true, minLength: 2 })}
          <label className={styles.field}>
            <span>Short description</span>
            <textarea className={styles.textarea} name="about" rows={2} maxLength={300} defaultValue={d.about ?? ""} />
          </label>
          {text("course", kind === "tournament" ? "Course" : "Home course", d.course, 100)}
          {text("place", "City and state", d.place, 100)}
          <div className={styles.grid2} style={{ gap: "0 12px" }}>
            {text("date", kind === "tournament" ? "Tournament date" : "Next event date", d.date, 10, { type: "date" })}
            {text("time", "Start time", d.time, 5, { type: "time" })}
          </div>
          {text("website", "Website", d.website, 200, { inputMode: "url", autoCapitalize: "none", autoComplete: "url" })}
          <label className={styles.field}>
            <span>Notes for players (format, entry fee, house rules)</span>
            <textarea className={styles.textarea} name="notes" rows={5} maxLength={1500} defaultValue={d.notes ?? ""} />
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <button type="submit" className={`button ${styles.greenButton}`} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      </section>
      <section className={styles.card} style={{ maxWidth: 640 }}>
        <h2>Invite link</h2>
        <p className={styles.muted}>Text this to your players. It opens the {word} on their phone, and stays the same when you change the name.</p>
        <InviteLink slug={group.slug} name={group.name} />
      </section>
    </>
  );
}
