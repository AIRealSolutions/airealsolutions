"use client";

import { useEffect, useState } from "react";
import styles from "./golf.module.css";

const KINDS = {
  group: { tab: "A bigger event", org: "Group or event name", detail: "How many players, and when?", place: "Where do you play?", button: "Tell us about it" },
  course: { tab: "A golf course", org: "Course name", detail: "Your role at the course", place: "City and state", button: "Talk about my course" },
  sponsor: { tab: "A sponsor", org: "Business name", detail: "What do you sell?", place: "Area you want to reach", button: "Ask about sponsoring" },
} as const;
type Kind = keyof typeof KINDS;

/** Golf leads go into the Office CRM through the same intake as the contact page (/api/office/leads). */
export default function LeadForm() {
  const [kind, setKind] = useState<Kind>("course");
  const [started, setStarted] = useState(0);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const k = KINDS[kind];

  // "For courses" and "For sponsors" buttons link to #start-course and #start-sponsor.
  useEffect(() => {
    setStarted(Date.now());
    const read = () => {
      const wanted = window.location.hash.replace("#start-", "");
      if (!(wanted in KINDS)) return;
      setKind(wanted as Kind);
      document.getElementById("start")?.scrollIntoView();
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    setError("");
    const d = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    const message = [`Golf Buddy lead: ${k.tab}`, `${k.place}: ${d.place || "-"}`, `${k.detail}: ${d.detail || "-"}`, d.notes && `Notes: ${d.notes}`].filter(Boolean).join("\n");
    try {
      const r = await fetch("/api/office/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: d.name, email: d.email, phone: d.phone, company: d.company, message, website: d.website,
          started_at: started, business: "ai-real-solutions", source: `golf-buddy-${kind}`,
        }),
      });
      const answer = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(answer.error || "That didn't send. Try again in a minute.");
      setState("sent");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className={styles.notice} role="status">
        Thanks, we have it. We&apos;ll get in touch by email or phone.
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <div className={styles.chips} role="group" aria-label="Who are you?">
        {(Object.keys(KINDS) as Kind[]).map((key) => (
          <button key={key} type="button" aria-pressed={key === kind} className={`${styles.chip} ${key === kind ? styles.chipOn : ""}`} onClick={() => setKind(key)}>
            {KINDS[key].tab}
          </button>
        ))}
      </div>
      <div className={styles.leadGrid}>
        <label className={styles.field}>
          <span>Your name</span>
          <input className={styles.input} name="name" required maxLength={120} autoComplete="name" />
        </label>
        <label className={styles.field}>
          <span>{k.org}</span>
          <input className={styles.input} name="company" required={kind !== "group"} maxLength={160} autoComplete={kind === "group" ? "off" : "organization"} />
        </label>
        <label className={styles.field}>
          <span>Email</span>
          <input className={styles.input} name="email" type="email" required maxLength={200} autoComplete="email" />
        </label>
        <label className={styles.field}>
          <span>Phone (optional)</span>
          <input className={styles.input} name="phone" type="tel" maxLength={40} autoComplete="tel" />
        </label>
        <label className={styles.field}>
          <span>{k.place}</span>
          <input className={styles.input} name="place" maxLength={160} />
        </label>
        <label className={styles.field}>
          <span>{k.detail}</span>
          <input className={styles.input} name="detail" maxLength={200} />
        </label>
      </div>
      <label className={styles.field}>
        <span>Anything else? (optional)</span>
        <textarea className={styles.textarea} name="notes" rows={3} maxLength={2000} />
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
      <button type="submit" className={`button ${styles.greenButton}`} disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : k.button}
      </button>
      <p className={styles.muted} style={{ margin: "14px 0 0", fontSize: "0.88rem" }}>
        We use this only to reply to you about Golf Buddy.
      </p>
    </form>
  );
}
