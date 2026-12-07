"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "../office.module.css";
import { officeRest } from "../lib/client";
import { getIndustry } from "../../lib/onboarding/industries";
import { STEPS } from "../../lib/onboarding/answers";

type Build = {
  id: string; user_id: string; email: string; contact_name: string; business_name: string; phone: string | null;
  industry: string; path: string; source: Record<string, string>; current_step: number; max_step: number;
  discovery_runs: number; agent_messages: number; status: "started" | "completed" | "abandoned";
  project_id: string | null; project_slug: string | null; started_at: string; last_active_at: string; completed_at: string | null;
};

const PATH_LABEL: Record<string, string> = { industry: "Industry", general: "General", special: "Something special", agent: "Agent-first" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function OnboardingBuilds() {
  const [rows, setRows] = useState<Build[] | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [industry, setIndustry] = useState("all");
  const [q, setQ] = useState("");

  useEffect(() => {
    officeRest<Build[]>("rpc/factory_admin_onboarding_builds", { method: "POST", body: JSON.stringify({ p_limit: 1000 }) })
      .then((r) => setRows(Array.isArray(r) ? r : []))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load builds."));
  }, []);

  const shown = useMemo(() => (rows ?? []).filter((b) =>
    (status === "all" || b.status === status) &&
    (industry === "all" || b.industry === industry) &&
    (!q || `${b.email} ${b.contact_name} ${b.business_name} ${b.phone ?? ""}`.toLowerCase().includes(q.toLowerCase()))), [rows, status, industry, q]);

  const totals = useMemo(() => {
    const r = rows ?? [];
    const week = Date.now() - 7 * 86400_000;
    return {
      all: r.length,
      week: r.filter((b) => new Date(b.started_at).getTime() > week).length,
      completed: r.filter((b) => b.status === "completed").length,
      abandoned: r.filter((b) => b.status === "abandoned").length,
      accounts: new Set(r.map((b) => b.user_id)).size,
    };
  }, [rows]);

  function exportCsv() {
    const head = ["started_at", "status", "email", "contact_name", "business_name", "phone", "industry", "path", "furthest_step", "discovery_runs", "agent_messages", "project_slug", "completed_at", "source"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = shown.map((b) => [b.started_at, b.status, b.email, b.contact_name, b.business_name, b.phone, b.industry, b.path, STEPS[b.max_step], b.discovery_runs, b.agent_messages, b.project_slug, b.completed_at, JSON.stringify(b.source)].map(esc).join(","));
    const url = URL.createObjectURL(new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `onboarding-builds-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <div className={styles.card}><p>{error}</p></div>;
  if (!rows) return <p className={styles.muted}>Loading builds…</p>;

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, marginBottom: 18 }}>
        {[["Builds started", totals.all], ["Last 7 days", totals.week], ["Registered accounts", totals.accounts], ["Completed", totals.completed], ["Abandoned (3+ days idle)", totals.abandoned]].map(([l, n]) => (
          <div key={l} className={styles.card}><small className={styles.muted}>{l}</small><h2>{Number(n).toLocaleString()}</h2></div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", marginBottom: 12 }}>
        <label>Status<br /><select value={status} onChange={(e) => setStatus(e.target.value)}>{["all", "started", "completed", "abandoned"].map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Industry<br /><select value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="all">all</option>{[...new Set(rows.map((b) => b.industry))].map((c) => <option key={c} value={c}>{getIndustry(c).name}</option>)}</select></label>
        <label>Search<br /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, business, email, phone" /></label>
        <button type="button" className="button button-secondary" onClick={exportCsv} disabled={!shown.length}>Export CSV</button>
      </div>
      <div className={`${styles.card} ${styles.tableWrap}`}>
        {shown.length === 0 ? <p>No builds yet.</p> : (
          <table className={styles.table}>
            <thead><tr><th>Started</th><th>Customer</th><th>Industry · path</th><th>Progress</th><th>AI use</th><th>Status</th><th>Source</th></tr></thead>
            <tbody>
              {shown.map((b) => (
                <tr key={b.id}>
                  <td>{when(b.started_at)}<br /><small className={styles.muted}>active {when(b.last_active_at)}</small></td>
                  <td><strong>{b.business_name}</strong><br />{b.contact_name}<br /><small className={styles.muted}>{b.email}{b.phone ? ` · ${b.phone}` : ""}</small></td>
                  <td>{getIndustry(b.industry).icon} {getIndustry(b.industry).name}<br /><small className={styles.muted}>{PATH_LABEL[b.path] ?? b.path}</small></td>
                  <td>Step {b.max_step + 1}/{STEPS.length}: {STEPS[b.max_step]}</td>
                  <td>{b.discovery_runs} discovery · {b.agent_messages} agent msgs</td>
                  <td>
                    <span className={styles.statusPill}>{b.status}</span>
                    {b.project_slug && <><br /><a href={`/factory/projects/${encodeURIComponent(b.project_slug)}`}>Open project →</a></>}
                  </td>
                  <td><small className={styles.muted}>{b.source?.utm_source || b.source?.referrer || "direct"}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
