"use client";

import { useEffect, useState } from "react";

/** Demo request form. Requests go into the Office CRM as leads (/api/office/leads). */
export default function DemoForm({ product, slug }: { product: string; slug: string }) {
  const [started, setStarted] = useState(0);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  useEffect(() => setStarted(Date.now()), []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    const message = [
      `Demo request: ${product}`,
      f.when ? `Best time to reach me: ${f.when}` : "",
      f.message ? `\n${f.message}` : "",
    ].filter(Boolean).join("\n");
    try {
      const r = await fetch("/api/office/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.name, email: f.email, phone: f.phone, company: f.company, website: f.website,
          message, started_at: started, business: "ai-real-solutions", source: `airealsolutions.com/${slug}`,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Something went wrong.");
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("error");
    }
  }

  if (state === "sent") {
    return (
      <div className="contact-form-done" role="status">
        <h3>Thank you. Your demo request is in.</h3>
        <p>We will reach out within one business day to set a time for your {product} demo.</p>
      </div>
    );
  }

  return (
    <form className="contact-form" onSubmit={submit}>
      <label>Your name<input name="name" required maxLength={120} autoComplete="name" /></label>
      <label>Email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      <label>Organization (optional)<input name="company" maxLength={160} autoComplete="organization" /></label>
      <label>Phone (optional)<input name="phone" type="tel" maxLength={40} autoComplete="tel" /></label>
      <label>Best time to reach you (optional)<input name="when" maxLength={120} placeholder="e.g. weekday mornings" /></label>
      <label>What would you like to see? (optional)<textarea name="message" rows={4} maxLength={3500} placeholder="Tell us a little about your organization." /></label>
      {/* Hidden from people; bots fill it in. */}
      <label className="contact-form-hp" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      {error && <p className="contact-form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Request my demo"}</button>
    </form>
  );
}
