"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "../office.module.css";
import { officeRest } from "../lib/client";

type CatalogAgent = {
  code: string; name: string; title: string; specialty_code: string | null; vertical_code: string | null;
  description: string; monthly_price_cents: number; setup_credits: number; sort_order: number;
};
type Assigned = {
  id: string; agent_code: string; display_name: string; status: "active" | "paused" | "cancelled";
  monthly_price_cents: number; setup_credits: number; notes: string | null; started_at: string; paused_at: string | null; cancelled_at: string | null;
};
type Project = {
  id: string; name: string; slug: string; industry: string | null; stage: string; created_at: string; owner_email: string | null;
  premium_monthly_cents: number; agents: Assigned[];
};

const usd = (cents: number) => `$${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const rpc = <T,>(fn: string, body: unknown) => officeRest<T>(`rpc/${fn}`, { method: "POST", body: JSON.stringify(body) });

export default function PremiumAgents() {
  const [catalog, setCatalog] = useState<CatalogAgent[]>([]);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string>("");
  const [agent, setAgent] = useState("");
  const [price, setPrice] = useState("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);

  const load = useCallback(async () => {
    const [c, p] = await Promise.all([
      officeRest<CatalogAgent[]>("factory_premium_agents?select=*&active=eq.true&order=sort_order"),
      rpc<Project[]>("factory_admin_premium_projects", { p_search: null, p_limit: 1000 }),
    ]);
    setCatalog(c ?? []);
    setProjects(p ?? []);
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : "Could not load premium agents."));
  }, [load]);

  const shown = useMemo(() => (projects ?? []).filter((p) =>
    !q || `${p.name} ${p.slug} ${p.owner_email ?? ""} ${p.industry ?? ""}`.toLowerCase().includes(q.toLowerCase())), [projects, q]);
  const project = projects?.find((p) => p.id === selected) ?? null;
  const chosen = catalog.find((a) => a.code === agent) ?? null;
  const live = new Set(project?.agents.filter((a) => a.status !== "cancelled").map((a) => a.agent_code) ?? []);

  const totals = useMemo(() => {
    const all = (projects ?? []).flatMap((p) => p.agents);
    return {
      active: all.filter((a) => a.status === "active").length,
      paused: all.filter((a) => a.status === "paused").length,
      projects: (projects ?? []).filter((p) => p.agents.some((a) => a.status === "active")).length,
      mrr: (projects ?? []).reduce((s, p) => s + Number(p.premium_monthly_cents || 0), 0),
    };
  }, [projects]);

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      await fn();
      await load();
      setMsg(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  function add() {
    if (!project || !chosen) return;
    const cents = price.trim() ? Math.round(Number(price) * 100) : null;
    if (cents !== null && (!Number.isFinite(cents) || cents < 0)) return setError("Enter a monthly price in dollars, or leave it blank for the catalog price.");
    act(
      () => rpc("factory_admin_premium_agent_add", { p_project: project.id, p_agent: chosen.code, p_monthly_price_cents: cents, p_display_name: name || null, p_notes: notes || null }),
      `${name || chosen.name} added to ${project.name}.`,
    ).then(() => { setAgent(""); setPrice(""); setName(""); setNotes(""); });
  }

  function setStatus(a: Assigned, status: Assigned["status"]) {
    if (status === "cancelled" && !window.confirm(`Cancel ${a.display_name} on ${project?.name}? Billing for this agent stops.`)) return;
    act(() => rpc("factory_admin_premium_agent_set_status", { p_id: a.id, p_status: status, p_notes: null }), `${a.display_name} is now ${status}.`);
  }

  if (!projects && !error) return <p className={styles.muted}>Loading projects…</p>;
  if (!projects) return <div className={styles.card}><p>{error}</p></div>;

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, marginBottom: 18 }}>
        {[["Active agents", totals.active], ["Paused", totals.paused], ["Projects with premium agents", totals.projects]].map(([l, n]) => (
          <div key={l} className={styles.card}><small className={styles.muted}>{l}</small><h2>{Number(n).toLocaleString()}</h2></div>
        ))}
        <div className={styles.card}><small className={styles.muted}>Premium monthly revenue</small><h2>{usd(totals.mrr)}</h2></div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16, alignItems: "start" }}>
        <div className={styles.card}>
          <label>Find a project<br /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, slug, owner email, industry" style={{ width: "100%" }} /></label>
          <div style={{ maxHeight: 520, overflowY: "auto", marginTop: 10, display: "grid", gap: 6 }}>
            {shown.length === 0 && <p className={styles.muted}>No projects match.</p>}
            {shown.map((p) => {
              const n = p.agents.filter((a) => a.status === "active").length;
              return (
                <button key={p.id} type="button" onClick={() => { setSelected(p.id); setMsg(""); setError(""); }}
                  style={{ textAlign: "left", padding: "8px 10px", borderRadius: 10, cursor: "pointer", border: p.id === selected ? "2px solid #1d4ed8" : "1px solid #dfe5ec", background: p.id === selected ? "#eef3ff" : "#fff" }}>
                  <strong>{p.name}</strong><br />
                  <small className={styles.muted}>{p.owner_email ?? "no owner"} · {p.industry ?? "—"}{n ? ` · ${n} premium` : ""}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: "grid", gap: 16 }}>
          {!project ? (
            <div className={styles.card}><p className={styles.muted}>Pick a project to see and add its premium agents.</p></div>
          ) : (
            <>
              <div className={styles.card}>
                <h2 style={{ marginTop: 0 }}>{project.name}</h2>
                <p className={styles.muted} style={{ marginTop: -6 }}>
                  {project.owner_email ?? "no owner"} · stage {project.stage} · created {day(project.created_at)} ·{" "}
                  <a href={`/factory/projects/${encodeURIComponent(project.slug)}`}>Open project →</a>
                </p>
                <h3>Add a premium agent</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
                  <label>Agent<br />
                    <select value={agent} onChange={(e) => { setAgent(e.target.value); setPrice(""); }} style={{ width: "100%" }}>
                      <option value="">Choose…</option>
                      <optgroup label="Named specialists">
                        {catalog.filter((a) => a.vertical_code).map((a) => <option key={a.code} value={a.code} disabled={live.has(a.code)}>{a.name} — {a.title} ({usd(a.monthly_price_cents)}/mo)</option>)}
                      </optgroup>
                      <optgroup label="Specialties">
                        {catalog.filter((a) => !a.vertical_code).map((a) => <option key={a.code} value={a.code} disabled={live.has(a.code)}>{a.name} ({usd(a.monthly_price_cents)}/mo)</option>)}
                      </optgroup>
                    </select>
                  </label>
                  <label>Monthly price ($)<br /><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={chosen ? String(chosen.monthly_price_cents / 100) : "catalog price"} style={{ width: "100%" }} /></label>
                  <label>Name on this project<br /><input value={name} onChange={(e) => setName(e.target.value)} placeholder={chosen?.name ?? "optional"} style={{ width: "100%" }} /></label>
                  <label>Notes<br /><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="optional" style={{ width: "100%" }} /></label>
                </div>
                {chosen && <p className={styles.muted} style={{ marginBottom: 0 }}>{chosen.description} Setup: {chosen.setup_credits.toLocaleString()} build credits.</p>}
                <p style={{ marginBottom: 0 }}>
                  <button type="button" className="button button-primary" disabled={busy || !chosen} onClick={add}>{busy ? "Working…" : "Add agent"}</button>
                </p>
              </div>

              <div className={`${styles.card} ${styles.tableWrap}`}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h3 style={{ margin: 0 }}>Agents on this project · {usd(Number(project.premium_monthly_cents))}/mo active</h3>
                  <label><input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> Show cancelled</label>
                </div>
                {project.agents.filter((a) => showCancelled || a.status !== "cancelled").length === 0 ? <p className={styles.muted}>No premium agents yet.</p> : (
                  <table className={styles.table}>
                    <thead><tr><th>Agent</th><th>Price</th><th>Since</th><th>Status</th><th /></tr></thead>
                    <tbody>
                      {project.agents.filter((a) => showCancelled || a.status !== "cancelled").map((a) => {
                        const c = catalog.find((x) => x.code === a.agent_code);
                        return (
                          <tr key={a.id}>
                            <td><strong>{a.display_name}</strong><br /><small className={styles.muted}>{c?.title ?? a.agent_code}{a.notes ? ` · ${a.notes}` : ""}</small></td>
                            <td>{usd(a.monthly_price_cents)}/mo</td>
                            <td>{day(a.started_at)}{a.cancelled_at ? <><br /><small className={styles.muted}>ended {day(a.cancelled_at)}</small></> : a.paused_at ? <><br /><small className={styles.muted}>paused {day(a.paused_at)}</small></> : null}</td>
                            <td><span className={styles.statusPill}>{a.status}</span></td>
                            <td style={{ whiteSpace: "nowrap" }}>
                              {a.status === "active" && <button type="button" className="button button-secondary" disabled={busy} onClick={() => setStatus(a, "paused")}>Pause</button>}
                              {a.status === "paused" && <button type="button" className="button button-secondary" disabled={busy} onClick={() => setStatus(a, "active")}>Resume</button>}
                              {a.status !== "cancelled" && <> <button type="button" className="button button-secondary" disabled={busy} onClick={() => setStatus(a, "cancelled")}>Cancel</button></>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
          {msg && <p role="status" style={{ color: "#0f766e", fontWeight: 700, margin: 0 }}>{msg}</p>}
          {error && <p role="alert" style={{ color: "#b42318", fontWeight: 700, margin: 0 }}>{error}</p>}
        </div>
      </div>
    </>
  );
}
