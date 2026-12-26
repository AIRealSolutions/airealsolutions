"use client";

import { useEffect, useState } from "react";
import styles from "../golf.module.css";

export default function NewGroupForm() {
  const [started, setStarted] = useState(0);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setStarted(Date.now()), []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setError("");
    if (d.pin !== d.again) return setError("The two PINs don't match.");
    setBusy(true);
    try {
      const res = await fetch("/golf/new/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: d.group, name: d.name, email: d.email, pin: d.pin, contactOk: d.contactOk === "on", website: d.website, started }),
      });
      const r = (await res.json().catch(() => ({}))) as { ok?: boolean; full?: boolean; error?: string };
      if (r.ok) return window.location.assign("/golf/home#invite");
      if (r.full) setFull(true);
      else setError(r.error || "Your group could not be set up right now. Try again in a minute.");
    } catch {
      setError("No connection. Try again.");
    }
    setBusy(false);
  }

  if (full) {
    return (
      <p className={styles.notice} role="status">
        Every spot is taken right now. You&apos;re on the list, and we&apos;ll email you when one opens.
      </p>
    );
  }

  const pinProps = { type: "password", inputMode: "numeric", autoComplete: "new-password", pattern: "[0-9]{4,8}", title: "4 to 8 digits", minLength: 4, maxLength: 8, required: true } as const;
  return (
    <form onSubmit={submit}>
      <label className={styles.field}>
        <span>Group name</span>
        <input className={styles.input} name="group" required minLength={2} maxLength={60} autoComplete="off" />
      </label>
      <label className={styles.field}>
        <span>Your name</span>
        <input className={styles.input} name="name" required maxLength={40} autoComplete="name" />
      </label>
      <label className={styles.field}>
        <span>Email</span>
        <input className={styles.input} name="email" type="email" required maxLength={120} autoComplete="email" />
        <small className={styles.muted}>Gets you back in if you forget your PIN.</small>
      </label>
      <div className={styles.grid2} style={{ gap: 12 }}>
        <label className={styles.field}>
          <span>Choose a PIN (4 to 8 digits)</span>
          <input className={styles.input} name="pin" {...pinProps} />
        </label>
        <label className={styles.field}>
          <span>Type it again</span>
          <input className={styles.input} name="again" {...pinProps} />
        </label>
      </div>
      <p className={styles.muted} style={{ marginTop: 0 }}>
        This PIN signs you in and opens your control panel. Keep it to yourself.
      </p>
      <label className={styles.consent}>
        <input type="checkbox" name="contactOk" />
        <span>Golf Buddy and the courses I play may email or text me about golf and offers. (Optional)</span>
      </label>
      {/* Hidden from people; bots fill it in. */}
      <label hidden>
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`button ${styles.greenButton}`} disabled={busy}>
        {busy ? "Setting up…" : "Start my group"}
      </button>
    </form>
  );
}
