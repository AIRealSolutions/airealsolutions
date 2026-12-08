"use client";
// Site management: every website in one table. Your businesses' own sites, and every Factory project's
// customer preview, repository, deployment and domain. "Check live" asks the server whether each site answers.
import { useEffect, useMemo, useState } from "react";
import styles from "../office.module.css";
import { ErrorBox } from "../components";
import { api } from "../../factory/connections/session";
import { officeRest, prettyDateTime } from "../lib/client";

type Biz = { id: string; name: string; slug: string; status: string; relationship: string; website: string | null; repo: string | null; factory_project_id: string | null };
type Project = { id: string; slug: string; name: string; stage: string; progress: number | null; product_url: string | null; deployment_url: string | null; repository_url: string | null; updated_at: string };
type Infra = { project_id: string; github_url: string | null; github_repo: string | null; vercel_url: string | null; last_deployment_url: string | null; last_deployment_state: string | null; domain: string | null; domain_verified: boolean | null; last_error: string | null };
type Spec = { project_id: string; version: number; status: string; created_at: string };
type Sharing = { project_id: string; shared: boolean };
type Check = { url: string; ok: boolean; status: number | null; ms: number | null; error: string | null };

type Row = {
  key: string;
  name: string;
  owner: string;            // "Your business" / "Factory customer"
  status: string;
  site: string | null;
  project: Project | null;
  infra: Infra | null;
  spec: Spec | null;
  shared: boolean;
  repo: string | null;
};

const host = (u: string) => u.replace(/^https?:\/\//i, "").replace(/\/$/, "");
const href = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

export default function SitesBoard() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [checks, setChecks] = useState<Map<string, Check>>(new Map());
  const [checking, setChecking] = useState(false);
  const [show, setShow] = useState<"all" | "business" | "factory">("all");

  useEffect(() => {
    void (async () => {
      try {
        const [biz, projects, infra, specs, sharing] = await Promise.all([
          officeRest<Biz[]>("office_businesses?select=id,name,slug,status,relationship,website,repo,factory_project_id&order=sort_order.asc,name.asc"),
          officeRest<Project[]>("factory_projects?stage=neq.archived&select=id,slug,name,stage,progress,product_url,deployment_url,repository_url,updated_at&order=updated_at.desc&limit=500"),
          officeRest<Infra[]>("factory_project_infrastructure?select=project_id,github_url,github_repo,vercel_url,last_deployment_url,last_deployment_state,domain,domain_verified,last_error"),
          officeRest<Spec[]>("factory_site_specs?select=project_id,version,status,created_at&order=version.desc&limit=1000"),
          officeRest<Sharing[]>("factory_preview_settings?select=project_id,shared"),
        ]);
        const infraBy = new Map(infra.map((i) => [i.project_id, i]));
        const specBy = new Map<string, Spec>();
        for (const s of specs) {
          const prev = specBy.get(s.project_id);
          // Prefer the newest approved spec; otherwise the newest draft.
          if (!prev || (prev.status !== "approved" && s.status === "approved")) specBy.set(s.project_id, s);
        }
        const sharedBy = new Map(sharing.map((s) => [s.project_id, s.shared]));
        const projectBy = new Map(projects.map((p) => [p.id, p]));
        const linked = new Set(biz.map((b) => b.factory_project_id).filter(Boolean));

        const factoryRow = (p: Project): Omit<Row, "key" | "name" | "owner" | "status" | "site" | "repo"> => ({
          project: p, infra: infraBy.get(p.id) ?? null, spec: specBy.get(p.id) ?? null, shared: !!sharedBy.get(p.id),
        });
        const siteFor = (p: Project | null, i: Infra | null) => (i?.domain ? i.domain : p?.product_url || p?.deployment_url || i?.vercel_url || null);

        const out: Row[] = biz.map((b) => {
          const p = b.factory_project_id ? projectBy.get(b.factory_project_id) ?? null : null;
          const f = p ? factoryRow(p) : { project: null, infra: null, spec: null, shared: false };
          return {
            key: `b-${b.id}`, name: b.name, owner: b.relationship === "client" ? "Client" : "Your business", status: b.status,
            site: b.website || siteFor(p, f.infra), repo: b.repo || f.infra?.github_url || p?.repository_url || null, ...f,
          };
        });
        for (const p of projects) {
          if (linked.has(p.id)) continue;
          const f = factoryRow(p);
          out.push({ key: `p-${p.id}`, name: p.name, owner: "Factory customer", status: p.stage, site: siteFor(p, f.infra), repo: f.infra?.github_url || p.repository_url || null, ...f });
        }
        setRows(out);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  const visible = useMemo(() => (rows ?? []).filter((r) => show === "all" || (show === "factory" ? r.owner === "Factory customer" : r.owner !== "Factory customer")), [rows, show]);
  const withSite = (rows ?? []).filter((r) => r.site);
  const deployed = (rows ?? []).filter((r) => r.infra?.last_deployment_state === "READY").length;
  const previews = (rows ?? []).filter((r) => r.spec).length;
  const sharedPreviews = (rows ?? []).filter((r) => r.spec && r.shared).length;
  const down = [...checks.values()].filter((c) => !c.ok).length;

  async function checkLive() {
    setChecking(true);
    setError("");
    try {
      const { results } = await api<{ results: Check[] }>("/api/office/sites/check", { method: "POST", body: JSON.stringify({ urls: withSite.map((r) => r.site) }) });
      setChecks(new Map(results.map((c) => [c.url, c])));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={styles.pageHeader}>
        <div className={styles.headerRow}>
          <div>
            <span className="product-tag">Site management</span>
            <h1>Sites</h1>
            <p>Every website: your businesses&apos; own sites and every Factory project&apos;s preview, repository, deployment and domain.</p>
          </div>
          <div className={styles.headerActions}>
            <button className="button button-secondary" type="button" onClick={checkLive} disabled={checking || !withSite.length}>{checking ? "Checking…" : "Check live"}</button>
          </div>
        </div>
      </header>
      {error && <ErrorBox message={error} />}

      <div className={styles.tiles}>
        <div className={styles.tile}><small>Websites</small><strong>{rows ? withSite.length : "—"}</strong><span>with a web address</span></div>
        <div className={`${styles.tile} ${down ? styles.tileWarn : ""}`}><small>Answering</small><strong>{checks.size ? `${checks.size - down}/${checks.size}` : "—"}</strong><span>{checks.size ? (down ? `${down} not answering` : "all answering") : "press Check live"}</span></div>
        <div className={styles.tile}><small>Deployed</small><strong>{rows ? deployed : "—"}</strong><span>Factory deployments ready</span></div>
        <div className={styles.tile}><small>Customer previews</small><strong>{rows ? previews : "—"}</strong><span>{sharedPreviews} shared with the customer</span></div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h2>All sites</h2>
          <div>
            {(["all", "business", "factory"] as const).map((k) => (
              <button key={k} type="button" className={styles.linkButton} style={{ fontWeight: show === k ? 800 : 400, marginLeft: 10 }} onClick={() => setShow(k)}>
                {k === "all" ? "All" : k === "business" ? "Your businesses" : "Factory customers"}
              </button>
            ))}
          </div>
        </div>
        {rows == null && !error ? <p className={styles.muted}>Loading…</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className={styles.table}>
              <thead><tr><th>Site</th><th>Web address</th><th>Live</th><th>Factory</th><th>Preview</th><th>Deployment</th><th>Repository</th></tr></thead>
              <tbody>
                {visible.map((r) => {
                  const c = r.site ? checks.get(r.site) : undefined;
                  const i = r.infra;
                  return (
                    <tr key={r.key}>
                      <td><strong>{r.name}</strong><br /><small className={styles.muted}>{r.owner} · {r.status}</small></td>
                      <td>{r.site ? <a href={href(r.site)} target="_blank" rel="noreferrer">{host(r.site)}</a> : <span className={styles.muted}>none</span>}
                        {i?.domain && <><br /><small className={styles.muted}>domain {i.domain_verified ? "verified" : "not verified yet"}</small></>}
                      </td>
                      <td>{!r.site ? "" : !c ? <span className={styles.muted}>—</span> : c.ok
                        ? <span className={styles.statusPill} style={{ background: "#d9f2ee", color: "#0b5c55" }}>up · {c.ms}ms</span>
                        : <span className={styles.statusPill} style={{ background: "#fde2e2", color: "#8a1c1c" }} title={c.error ?? ""}>{c.status ?? "down"}</span>}
                      </td>
                      <td>{r.project ? <a href={`/factory/projects/${encodeURIComponent(r.project.slug)}`}>{r.project.stage}{r.project.progress != null ? ` · ${r.project.progress}%` : ""}</a> : <span className={styles.muted}>—</span>}</td>
                      <td>{r.spec ? <>
                        <a href={`/preview/${encodeURIComponent(r.project!.slug)}`}>v{r.spec.version} {r.spec.status}</a><br />
                        <small className={styles.muted}>{r.shared ? "shared with customer" : "not shared"}</small>
                      </> : <span className={styles.muted}>—</span>}</td>
                      <td>{i?.last_deployment_state ? <>
                        <span className={styles.statusPill}>{i.last_deployment_state.toLowerCase()}</span>
                        {i.last_deployment_url && <><br /><a className={styles.smallLink} href={href(i.last_deployment_url)} target="_blank" rel="noreferrer">latest</a></>}
                        {i.last_error && <><br /><small className={styles.muted} title={i.last_error}>last error {i.last_error.slice(0, 40)}</small></>}
                      </> : <span className={styles.muted}>—</span>}</td>
                      <td>{r.repo ? <a href={href(r.repo)} target="_blank" rel="noreferrer">{host(r.repo).replace(/^github\.com\//, "")}</a> : <span className={styles.muted}>—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p><small>Updated {prettyDateTime(new Date().toISOString())}. Edit a business&apos;s web address in <a href="/office/businesses">Businesses</a>; Factory deployments and domains are set on each project.</small></p>
      </div>
    </section>
  );
}
