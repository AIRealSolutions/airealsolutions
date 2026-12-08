"use client";
// Build progress board: one clear, ordered view of where a project is in the Factory, worked out from the project's
// real records (answers, synthesis, architecture, site specs, build queue, delivery), not from a separate status table.
// Each step says what it's waiting on and links to the station that does it.
import { useCallback, useEffect, useState } from "react";
import { factoryToken } from "../../connections/session";
import { useProjectChanged } from "./projectEvents";

const URL = "https://xqdsmbyealtammgmpsqe.supabase.co";
const KEY = "sb_publishable_78q5LVudkA7u2hqsecLmAw_br2XlkUB";

type State = "done" | "current" | "attention" | "upcoming";
type Step = { key: string; title: string; detail: string; state: State; href?: string; action?: string };

type Data = {
  stage: string;
  answers: number;
  syntheses: { version: number; status: string; created_at: string; approved_at: string | null }[];
  architecture: { created_at: string; title: string } | null;
  materialized: { created_at: string } | null;
  specs: { version: number; status: string; source: string; created_at: string }[];
  shared: boolean;
  features: { status: string }[];
  infra: { github_repo: string | null; vercel_url: string | null; last_deployment_state: string | null; domain: string | null; domain_verified: boolean | null } | null;
  failedRun: { stage: string; result_summary: string | null; created_at: string } | null;
};

async function get<T>(path: string, token: string): Promise<T> {
  const r = await fetch(`${URL}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` }, cache: "no-store" });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.message || "Could not load the project.");
  return d as T;
}
const soft = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
const after = (a?: string | null, b?: string | null) => !!(a && b && new Date(a).getTime() > new Date(b).getTime());

async function loadData(slug: string): Promise<Data | null> {
  const token = await factoryToken();
  if (!token) return null;
  const ps = await get<{ id: string; stage: string }[]>(`factory_projects?slug=eq.${encodeURIComponent(slug)}&select=id,stage&limit=1`, token);
  const p = ps[0];
  if (!p) throw new Error("Project not available.");
  const id = p.id;
  const [answers, syntheses, archs, mats, specs, settings, features, infra, runs] = await Promise.all([
    soft(get<{ id: string }[]>(`factory_intake_answers?project_id=eq.${id}&select=id&limit=200`, token), []),
    soft(get<Data["syntheses"]>(`factory_product_syntheses?project_id=eq.${id}&select=version,status,created_at,approved_at&order=version.desc&limit=20`, token), []),
    soft(get<{ created_at: string; title: string }[]>(`factory_artifacts?project_id=eq.${id}&artifact_type=eq.architecture&select=created_at,title&order=created_at.desc&limit=1`, token), []),
    soft(get<{ created_at: string }[]>(`factory_artifacts?project_id=eq.${id}&artifact_type=eq.build_materialization&select=created_at&order=created_at.desc&limit=1`, token), []),
    soft(get<Data["specs"]>(`factory_site_specs?project_id=eq.${id}&select=version,status,source,created_at&order=version.desc&limit=20`, token), []),
    soft(get<{ shared: boolean }[]>(`factory_preview_settings?project_id=eq.${id}&select=shared`, token), []),
    soft(get<{ status: string }[]>(`factory_features?project_id=eq.${id}&select=status`, token), []),
    soft(get<NonNullable<Data["infra"]>[]>(`factory_project_infrastructure?project_id=eq.${id}&select=github_repo,vercel_url,last_deployment_state,domain,domain_verified`, token), []),
    soft(get<{ status: string; result_summary: string | null; created_at: string; metadata: { stage?: string } }[]>(`factory_agent_runs?project_id=eq.${id}&select=status,result_summary,created_at,metadata&order=created_at.desc&limit=1`, token), []),
  ]);
  const last = runs[0];
  return {
    stage: p.stage,
    answers: answers.length,
    syntheses,
    architecture: archs[0] ?? null,
    materialized: mats[0] ?? null,
    specs,
    shared: !!settings[0]?.shared,
    features,
    infra: infra[0] ?? null,
    failedRun: last && last.status === "failed" ? { stage: last.metadata?.stage || "", result_summary: last.result_summary, created_at: last.created_at } : null,
  };
}

function buildSteps(d: Data): Step[] {
  const approvedSyn = d.syntheses.find((s) => s.status === "approved");
  const draftSyn = d.syntheses[0]?.status === "draft" ? d.syntheses[0] : null;
  const synApprovedAt = approvedSyn ? approvedSyn.approved_at || approvedSyn.created_at : null;
  const archStale = !!(d.architecture && after(synApprovedAt, d.architecture.created_at));
  const latestSpec = d.specs[0];
  const approvedSpec = d.specs.find((s) => s.status === "approved");
  const aiSpec = d.specs.find((s) => s.source === "site_agent");
  const inputsAt = [synApprovedAt, d.architecture?.created_at].filter(Boolean).sort().pop() || null;
  const specStale = !!(latestSpec && after(inputsAt, latestSpec.created_at));
  const featuresDone = d.features.filter((f) => f.status === "done").length;
  const live = ["testing", "production"].includes(d.stage);

  const steps: Step[] = [];
  steps.push({
    key: "intake",
    title: "Onboarding answers",
    detail: d.answers ? `${d.answers} answers saved from onboarding.` : "No onboarding answers saved yet.",
    state: d.answers ? "done" : "current",
    href: "/onboarding",
    action: d.answers ? undefined : "Start onboarding",
  });
  steps.push({
    key: "synthesis",
    title: "Product plan (AI Product Synthesis)",
    detail: approvedSyn
      ? `v${approvedSyn.version} approved.${draftSyn ? ` A newer draft (v${draftSyn.version}) is waiting for approval.` : ""}`
      : draftSyn
        ? `Draft v${draftSyn.version} is ready. Review and approve it.`
        : "The Spec Agent turns your answers into the product plan everything else is built from.",
    state: approvedSyn ? (draftSyn ? "attention" : "done") : "current",
    href: "#product-synthesis",
    action: approvedSyn ? (draftSyn ? `Approve v${draftSyn.version}` : "View plan") : draftSyn ? `Approve v${draftSyn.version}` : "Generate with AI",
  });
  steps.push({
    key: "architecture",
    title: "Architecture",
    detail: !d.architecture
      ? "Roles, screens, data, workflows and automations, from the approved plan. Approving it queues the build."
      : archStale
        ? `${d.architecture.title} is older than the approved plan. Regenerate it so it matches.`
        : d.materialized
          ? `${d.architecture.title} approved · ${d.features.length} features queued for the build.`
          : `${d.architecture.title} saved. Approve it to queue the features for the build.`,
    state: !approvedSyn ? "upcoming" : !d.architecture ? "current" : archStale ? "attention" : d.materialized ? "done" : "current",
    href: "#architecture",
    action: !d.architecture ? "Generate architecture" : archStale ? "Update architecture" : d.materialized ? "View architecture" : "Approve architecture",
  });
  steps.push({
    key: "preview",
    title: "Site & portal preview (AI)",
    detail: !latestSpec
      ? "The Site Agent builds a clickable preview from the plan and architecture."
      : specStale
        ? `The plan or architecture changed after preview v${latestSpec.version}. Regenerate with AI to bring the changes in.`
        : !aiSpec
          ? `Only a template preview (v${latestSpec.version}) so far. Regenerate with AI for a preview written for this project.`
          : latestSpec.status === "draft"
            ? `Draft v${latestSpec.version} is ready. Open it, then approve.`
            : `v${approvedSpec?.version ?? latestSpec.version} approved.`,
    state: !approvedSyn
      ? "upcoming"
      : specStale || !aiSpec
        ? "attention"
        : latestSpec.status === "draft"
          ? "current"
          : approvedSpec
            ? "done"
            : "current",
    href: "#site-preview",
    action: specStale || !aiSpec ? "Regenerate with AI" : latestSpec?.status === "draft" ? `Approve v${latestSpec.version}` : "Open preview",
  });
  steps.push({
    key: "share",
    title: "Review & share",
    detail: d.shared ? "Sharing is on: anyone with the link sees the approved preview." : "Optional: share the approved preview with partners, staff or investors.",
    state: d.shared ? "done" : approvedSpec ? "current" : "upcoming",
    href: "#site-preview",
    action: d.shared ? undefined : "Share preview",
  });
  steps.push({
    key: "develop",
    title: "Development",
    detail: d.features.length ? `${featuresDone} of ${d.features.length} features done.` : "AI development starts once the architecture is approved.",
    state: d.features.length && featuresDone === d.features.length ? "done" : d.materialized && approvedSpec ? "current" : "upcoming",
  });
  steps.push({
    key: "repo",
    title: "GitHub repository",
    detail: d.infra?.github_repo ? `Code lives in ${d.infra.github_repo}.` : "The project gets its own repository (100 credits).",
    state: d.infra?.github_repo ? "done" : d.materialized ? "current" : "upcoming",
    href: "#delivery",
  });
  steps.push({
    key: "deploy",
    title: "Deployment",
    detail: d.infra?.vercel_url
      ? `Deployed${d.infra.last_deployment_state ? ` (${d.infra.last_deployment_state.toLowerCase()})` : ""}.`
      : "The site and portal go to their own hosting and database.",
    state: d.infra?.vercel_url && d.infra.last_deployment_state !== "ERROR" ? "done" : d.infra?.vercel_url ? "attention" : d.infra?.github_repo ? "current" : "upcoming",
    href: "#delivery",
  });
  steps.push({
    key: "launch",
    title: "Launch on your domain",
    detail: d.infra?.domain ? `${d.infra.domain}${d.infra.domain_verified ? " is live." : " is waiting for DNS."}` : "Connect your domain and go live.",
    state: d.stage === "production" || (d.infra?.domain && d.infra.domain_verified) ? "done" : live || d.infra?.vercel_url ? "current" : "upcoming",
    href: "#delivery",
  });

  // Only the first unfinished step is "current"; later unfinished ones wait their turn (attention flags stay visible).
  let seenCurrent = false;
  for (const s of steps) {
    if (s.state === "current") {
      if (seenCurrent) s.state = "upcoming";
      seenCurrent = true;
    } else if (s.state === "attention") {
      seenCurrent = true;
    }
  }
  return steps;
}

const COLORS: Record<State, { bg: string; fg: string; label: string }> = {
  done: { bg: "#e7f6ee", fg: "#17663a", label: "Done" },
  current: { bg: "#e8f0ff", fg: "#1d4ed8", label: "Next" },
  attention: { bg: "#fff4dc", fg: "#9a5b00", label: "Needs update" },
  upcoming: { bg: "#f2f3f5", fg: "#5b6270", label: "Later" },
};

export default function BuildProgressBoard({ projectSlug }: { projectSlug: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await loadData(projectSlug);
      if (!d) return setMsg("Sign in to see this project's build progress.");
      setData(d);
      setMsg("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not load build progress.");
    }
  }, [projectSlug]);
  useEffect(() => void load(), [load]);
  useProjectChanged(() => void load());

  if (!data) return msg ? <section id="progress" style={box}><p>{msg}</p></section> : null;

  const steps = buildSteps(data);
  const done = steps.filter((s) => s.state === "done").length;
  const next = steps.find((s) => s.state === "attention" || s.state === "current");
  const pct = Math.round((done / steps.length) * 100);

  return (
    <section id="progress" style={box}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div>
          <span className="product-tag">Build progress</span>
          <h2 style={{ margin: "6px 0 4px" }}>{done} of {steps.length} steps done</h2>
          <p style={{ margin: 0 }}>Each step builds on the one before it. Work top to bottom.</p>
        </div>
        {next && (
          <div style={{ padding: "12px 16px", borderRadius: 12, background: COLORS[next.state].bg, maxWidth: 460 }}>
            <small style={{ color: COLORS[next.state].fg, fontWeight: 700 }}>NEXT STEP</small>
            <div><strong>{next.title}</strong></div>
            <small>{next.detail}</small>
            {next.href && next.action && (
              <div style={{ marginTop: 8 }}>
                <a className="button button-primary" href={next.href}>{next.action}</a>
              </div>
            )}
          </div>
        )}
      </div>
      <div aria-hidden style={{ height: 8, borderRadius: 8, background: "#eceef2", margin: "16px 0", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: "#17663a" }} />
      </div>
      {data.failedRun && (
        <p style={{ padding: "10px 14px", borderRadius: 10, background: "#fdecec", color: "#8a1c1c" }}>
          The last AI run{data.failedRun.stage ? ` (${data.failedRun.stage})` : ""} failed on {new Date(data.failedRun.created_at).toLocaleString()}: {data.failedRun.result_summary || "unknown error"}. No credits were charged for it.
        </p>
      )}
      <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
        {steps.map((s, i) => {
          const c = COLORS[s.state];
          return (
            <li key={s.key} style={{ display: "grid", gridTemplateColumns: "36px 1fr auto", gap: 12, alignItems: "center", padding: "10px 12px", borderRadius: 12, border: `1px solid ${s === next ? c.fg : "#e3e5ea"}`, background: s.state === "upcoming" ? "#fafafb" : "#fff", opacity: s.state === "upcoming" ? 0.75 : 1 }}>
              <span style={{ width: 30, height: 30, borderRadius: "50%", display: "grid", placeItems: "center", fontWeight: 800, background: c.bg, color: c.fg }}>
                {s.state === "done" ? "✓" : s.state === "attention" ? "!" : i + 1}
              </span>
              <span>
                <strong>{s.title}</strong>
                <br />
                <small>{s.detail}</small>
              </span>
              <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 8px", borderRadius: 999, background: c.bg, color: c.fg }}>{c.label}</span>
                {s.href && s.action && s.state !== "upcoming" && s !== next && (
                  <a className="button button-secondary" style={{ padding: "6px 12px" }} href={s.href}>{s.action}</a>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const box = { marginTop: 32, border: "1px solid #ddd", borderRadius: 18, padding: 24 } as const;
