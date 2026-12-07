"use client";

import { useState } from "react";
import type { Answers, Change } from "../../lib/onboarding/answers";
import { getIndustry } from "../../lib/onboarding/industries";
import { knowledgeCount, type KnowledgeBase } from "../../lib/onboarding/knowledge";
import { authedFetch, type GetAuth } from "./authed-fetch";

type Props = {
  a: Answers;
  set: <K extends keyof Answers>(key: K, value: Answers[K]) => void;
  onKnowledge: (k: KnowledgeBase) => Change[];
  onSwitch: (industry: string) => void;
  personal?: boolean;
  getAuth: GetAuth;
  onAuthLost: () => void;
};

const lines = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter((x) => x.length > 3);

/** Step 1: point the Discovery agent at what the business already has, then review what it found. */
export default function DiscoverPanel({ a, set, onKnowledge, onSwitch, personal, getAuth, onAuthLost }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changes, setChanges] = useState<Change[] | null>(null);
  const k = a.knowledge;
  const hasInput = !!a.website.trim() || lines(a.socialLinks).length > 0 || lines(a.otherLinks).length > 0 || a.pastedKnowledge.trim().length >= 20;

  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await authedFetch(getAuth, onAuthLost, "/api/onboarding/discover", {
        method: "POST",
        body: JSON.stringify({ website: a.website, links: [...lines(a.socialLinks), ...lines(a.otherLinks)], pasted: a.pastedKnowledge }),
      });
      const data = (await res.json().catch(() => ({}))) as { knowledge?: KnowledgeBase; error?: string };
      if (!res.ok || !data.knowledge) throw new Error(data.error || "We couldn't review those sources.");
      setChanges(onKnowledge(data.knowledge));
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't review those sources.");
    } finally {
      setBusy(false);
    }
  }

  const suggested = k && k.industry.code && k.industry.code !== a.industry && k.industry.confidence !== "low" ? getIndustry(k.industry.code) : null;

  return (
    <div className="discover">
      <h3>Start with what you already have{personal ? " (optional)" : ""}</h3>
      {personal ? (
        <p className="note" style={{ margin: 0 }}>
          Paste anything that helps your agent understand your situation — your routine, a medication list, the sites you read, the kinds of email you get.
          It stays private to your account.
        </p>
      ) : (
        <p className="note" style={{ margin: 0 }}>
          Your website, social pages and other accounts (Google Business, Zillow, Yelp, Houzz, a booking page…) already hold your services, FAQs, reviews,
          hours and policies. Our Discovery agent reads them and turns them into your knowledge base, so you don&apos;t retype it — and so your AI agents
          answer customers the way you do.
        </p>
      )}
      <div className="fields">
        {!personal && (
        <>
        <label className="field wide">
          Website
          <input type="url" inputMode="url" placeholder="https://yourbusiness.com" value={a.website} onChange={(e) => set("website", e.target.value)} />
        </label>
        <label className="field">
          Social media
          <small>One per line: Facebook, Instagram, LinkedIn, YouTube, TikTok…</small>
          <textarea rows={3} placeholder="https://facebook.com/yourbusiness" value={a.socialLinks} onChange={(e) => set("socialLinks", e.target.value)} />
        </label>
        <label className="field">
          Other accounts
          <small>Google Business, Zillow/Realtor.com, Yelp, Houzz, Angi, Healthgrades, booking pages…</small>
          <textarea rows={3} placeholder="https://www.google.com/maps/…" value={a.otherLinks} onChange={(e) => set("otherLinks", e.target.value)} />
        </label>
        </>
        )}
        <label className="field wide">
          {personal ? "Paste anything" : "Paste anything else"}
          <small>Your FAQs, a bio, a brochure, policies, a price list — whatever explains your business.</small>
          <textarea rows={4} value={a.pastedKnowledge} onChange={(e) => set("pastedKnowledge", e.target.value)} />
        </label>
      </div>
      <button className="btn" type="button" disabled={busy || !hasInput} onClick={run}>
        {busy ? "Reading your accounts… (up to a minute)" : k ? "Review again" : "Build my knowledge base"}
      </button>
      {!hasInput && <span className="note" style={{ marginLeft: ".7rem" }}>No website? Skip ahead — you can tell the agent instead.</span>}
      {error && <p className="status-msg err" role="alert">{error}</p>}

      {k && (
        <div className="kb">
          <strong>Your knowledge base</strong>
          <span className="tag">{k.method === "ai" ? "AI-reviewed" : "Basic scan"}</span>
          <div className="kb-stats">
            <span>{knowledgeCount(k)} items</span>
            {k.services.length > 0 && <span>{k.services.length} services</span>}
            {k.faqs.length > 0 && <span>{k.faqs.length} FAQ{k.faqs.length === 1 ? "" : "s"}</span>}
            {k.testimonials.length > 0 && <span>{k.testimonials.length} reviews</span>}
            {k.team.length > 0 && <span>{k.team.length} team members</span>}
            {k.policies.length > 0 && <span>{k.policies.length} policies</span>}
            {k.social.length > 0 && <span>{k.social.length} social accounts</span>}
          </div>
          {k.about && <p style={{ fontSize: ".92rem" }}>{k.about}</p>}
          {k.services.length > 0 && (
            <>
              <strong style={{ fontSize: ".9rem" }}>Services</strong>
              <ul>{k.services.slice(0, 8).map((s) => <li key={s}>{s}</li>)}</ul>
            </>
          )}
          {changes && changes.length > 0 && (
            <>
              <strong style={{ fontSize: ".9rem" }}>Filled in for you</strong>
              <ul>{changes.map((c) => <li key={c.field}><b>{c.label}:</b> {c.value}</li>)}</ul>
            </>
          )}
          {k.issues.length > 0 && (
            <>
              <strong style={{ fontSize: ".9rem" }}>Worth fixing</strong>
              <ul>{k.issues.slice(0, 5).map((s) => <li key={s}>{s}</li>)}</ul>
            </>
          )}
          <strong style={{ fontSize: ".9rem" }}>Sources</strong>
          <ul>
            {k.sources.map((s) => (
              <li key={s.url + s.kind} className={s.status === "failed" ? "src-failed" : undefined}>
                {s.kind.replace("_", " ")} — {s.status === "read" ? "read" : s.status === "linked" ? "linked (sign-in wall — we kept the link)" : "couldn't read"}
                {s.note ? `: ${s.note}` : ""}
              </li>
            ))}
          </ul>

          {suggested && (
            <div className="route-card" role="status">
              <strong>
                {suggested.icon} This looks like a {suggested.name.toLowerCase()} business.
              </strong>
              <p className="note" style={{ margin: ".3rem 0 0" }}>
                {k.industry.why || "Based on your services and wording."} Our {suggested.name} onboarding asks the questions that matter in your
                industry and comes with {suggested.industryAddons.length} industry add-ons.
              </p>
              <div className="row">
                <button className="btn btn-small" type="button" onClick={() => onSwitch(suggested.code)}>Switch to {suggested.name} onboarding</button>
                <button className="btn btn-small btn-ghost" type="button" onClick={() => set("knowledge", { ...k, industry: { ...k.industry, confidence: "low" } })}>
                  Stay with {getIndustry(a.industry).name}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
