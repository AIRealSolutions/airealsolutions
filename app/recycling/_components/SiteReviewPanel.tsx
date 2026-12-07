"use client";

import { useState } from "react";
import type { Answers } from "../../lib/recycling/answers";
import { applySiteReview, redirectMap, type Change, type SiteReview } from "../../lib/recycling/site-review";

/** Step 1: the Site Review agent reads the current website, fills the wizard and keeps the old content. */
export default function SiteReviewPanel({ answers, onChange }: { answers: Answers; onChange: (a: Answers) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changes, setChanges] = useState<Change[] | null>(null);
  const review = answers.siteReview;

  async function run() {
    setBusy(true);
    setError("");
    setChanges(null);
    try {
      const res = await fetch("/api/recycling/site-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: answers.website }),
      });
      const data = (await res.json().catch(() => ({}))) as { review?: SiteReview; error?: string };
      if (!res.ok || !data.review) throw new Error(data.error || "We couldn't review that website.");
      const { answers: next, changes } = applySiteReview(answers, data.review);
      onChange(next);
      setChanges(changes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't review that website.");
    } finally {
      setBusy(false);
    }
  }

  const kept = review ? review.pages.reduce((n, p) => n + p.keep.length, 0) : 0;
  const redirects = review ? redirectMap(review).length : 0;

  return (
    <div className="review-panel">
      <div className="review-head">
        <span className="review-icon" aria-hidden>🔎</span>
        <div>
          <strong>Have a website? Let our Site Review agent read it.</strong>
          <p className="note">It fills in what it finds and saves everything on your current site, so your new site keeps it.</p>
        </div>
      </div>
      <div className="review-row">
        <label className="field" style={{ flex: "1 1 220px" }}>
          <span>Current website</span>
          <input
            type="url"
            value={answers.website}
            placeholder="aicrecycling.com"
            onChange={(e) => onChange({ ...answers, website: e.target.value })}
            maxLength={200}
          />
        </label>
        <button className="btn btn-dark" type="button" disabled={busy || answers.website.trim().length < 4} onClick={run}>
          {busy ? "Reading your site…" : review ? "Review again" : "Review my site"}
        </button>
      </div>
      {busy && <p className="note">Reading up to 8 pages. This usually takes 20–40 seconds.</p>}
      {error && <p className="status-msg err" role="status">{error} You can fill in the details yourself.</p>}

      {review && !busy && (
        <div className="review-result" role="status">
          <p>
            <strong>Reviewed {review.pages.length} page{review.pages.length === 1 ? "" : "s"}</strong> on {safeHost(review.url)}
            {review.source === "basic" && " (quick review)"}.
          </p>
          {changes && changes.length > 0 && (
            <>
              <span className="group-label">Filled in for you — check them below</span>
              <ul className="review-list">
                {changes.map((c) => (
                  <li key={c.field}><b>{c.label}:</b> {c.value}</li>
                ))}
              </ul>
            </>
          )}
          {changes && changes.length === 0 && <p className="note">Your answers already matched the site; nothing was overwritten.</p>}
          <span className="group-label">Kept from your current site</span>
          <ul className="review-list">
            <li>{kept} facts and statements across {review.pages.length} pages</li>
            {review.rules.conditions.length + review.rules.never.length > 0 && <li>{review.rules.conditions.length + review.rules.never.length} acceptance rules, in your own words</li>}
            {review.other_materials.length > 0 && <li>Other items you take: {review.other_materials.slice(0, 5).join(", ")}{review.other_materials.length > 5 ? "…" : ""}</li>}
            {review.business.founded && <li>Your history: {review.business.founded}</li>}
            {redirects > 0 && <li>{redirects} old page address{redirects === 1 ? "" : "es"} will forward to the new pages, so bookmarks and Google rankings keep working</li>}
          </ul>
          {review.issues.length > 0 && (
            <>
              <span className="group-label">What's holding the current site back</span>
              <ul className="review-list issues">
                {review.issues.slice(0, 5).map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="chip" onClick={() => { onChange({ ...answers, siteReview: null }); setChanges(null); }}>
            Don't use this review
          </button>
        </div>
      )}
    </div>
  );
}

function safeHost(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}
