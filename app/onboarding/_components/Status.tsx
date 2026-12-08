"use client";

import { useEffect, useState } from "react";
import { credits, usd } from "../../lib/onboarding/catalog";
import { getIndustry } from "../../lib/onboarding/industries";
import { explain, FACTORY_URL, loadSession, rpc, type Session } from "../../lib/recycling/factory-client";
import SignIn from "../../recycling/_components/SignIn";

type ProjectStatus = {
  project_id: string;
  name: string;
  slug: string;
  stage: string;
  progress: number;
  next_action: string | null;
  vertical: string | null;
  packages: string[] | null;
  usage_tier: string | null;
  estimate: { monthly_usd?: number; setup_credits?: number; setup_usd?: number } | null;
  free_phase: boolean;
  free_site_spec_runs: number | null;
  free_synthesis_runs: number | null;
  site_spec_runs_used: number;
  synthesis_runs_used: number;
  has_approved_synthesis: boolean;
  site_spec: { version: number; status: string; source: string; created_at: string } | null;
  approved_site_spec_version: number | null;
  credit_balance: number;
};

type StepState = "done" | "now" | "";

export default function Status() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [projectId, setProjectId] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [st, setSt] = useState<ProjectStatus | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setProjectId(q.get("project") || "");
    setIsNew(q.get("new") === "1");
    loadSession().then(setSession);
  }, []);

  useEffect(() => {
    if (!session || !projectId) return;
    let stop = false;
    const load = () =>
      rpc<ProjectStatus>("factory_vertical_project_status", { p_project: projectId }, session)
        .then((r) => {
          if (stop) return;
          setSt(r);
          setError("");
        })
        .catch((e) => {
          if (!stop) setError(explain(e));
        });
    load();
    const t = window.setInterval(load, 30000); // picks up AI runs done in the Factory workspace
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [session, projectId]);

  if (session === undefined) return <div className="center"><p className="note">Loading…</p></div>;
  if (!projectId) {
    return (
      <div className="center panel">
        <h2>No project selected</h2>
        <p><a href="/onboarding">Start an onboarding</a> to create one.</p>
      </div>
    );
  }
  if (!session) {
    return (
      <div className="center">
        <div className="panel">
          <h2>Sign in to see your project</h2>
          <SignIn onSignedIn={setSession} intro="Use the email you signed up with." placeholder="you@yourbusiness.com" />
        </div>
      </div>
    );
  }
  if (error) return <div className="center panel"><h2>Can't open this project</h2><p>{error}</p></div>;
  if (!st) return <div className="center"><p className="note">Loading your project…</p></div>;

  const workspace = `${FACTORY_URL}/factory/projects/${encodeURIComponent(st.slug)}`;
  const preview = (v?: number | null) => `${FACTORY_URL}/preview/${encodeURIComponent(st.slug)}${v ? `?v=${v}` : ""}`;
  const freeRuns = st.free_site_spec_runs ?? 0;
  const freeLeft = st.free_phase ? Math.max(0, freeRuns - st.site_spec_runs_used) : 0;
  const aiPreviewDone = st.site_spec_runs_used > 0 || st.site_spec?.source === "site_agent";
  const approved = !!st.approved_site_spec_version;
  const building = ["testing", "production"].includes(st.stage);

  const steps: { title: string; body: React.ReactNode; state: StepState; actions?: React.ReactNode }[] = [
    {
      title: `Your ${getIndustry(st.vertical).name.toLowerCase()} system is designed`,
      body: "Your answers, knowledge base, customer portal design, plan, opportunity snapshot and build brief are saved as a Factory project.",
      state: "done",
    },
    {
      title: "Instant preview",
      body: "A working first version of your site and customer portal — requests, messages and schedule changes — built from your answers with demo data. Its forms really work.",
      state: "done",
      actions: <a className="btn btn-small btn-ghost" href={preview(1)} target="_blank" rel="noreferrer">Open instant preview</a>,
    },
    {
      title: st.free_phase ? "AI preview — free, plus one revision" : "AI preview",
      body: (
        <>
          In your workspace, follow the build progress board: our agents turn your answers into a product plan (approve it), design the architecture (approve it), then build the AI preview of your site from both. Approve the version you like.
          <span className="meter" aria-hidden><i style={{ width: `${freeRuns ? (Math.min(st.site_spec_runs_used, freeRuns) / freeRuns) * 100 : 100}%` }} /></span>
          <span className="note">
            {st.free_phase
              ? `${freeLeft} of ${freeRuns} free AI previews left on this project.`
              : st.site_spec_runs_used >= freeRuns && freeRuns > 0
                ? "Free AI previews used. Each further AI run is charged in credits; the workspace shows the cost on the button first."
                : "AI runs on this project are charged in credits (it isn't one of your account's first two free projects, or it already has its own repository). The workspace shows the cost on each button first."}
          </span>
        </>
      ),
      state: approved ? "done" : "now",
      actions: <a className="btn btn-small" href={workspace} target="_blank" rel="noreferrer">{aiPreviewDone ? "Review in workspace" : "Build my AI preview"}</a>,
    },
    {
      title: "Review and share",
      body: "Share a private link with your partners or staff — with an optional PIN — and see when they open it.",
      state: approved ? "done" : "",
      actions: approved ? <a className="btn btn-small btn-ghost" href={preview()} target="_blank" rel="noreferrer">Open approved preview</a> : undefined,
    },
    {
      title: "Approve development",
      body: (
        <>
          When you're happy, approve the build. Development is charged to your account in credits
          {st.estimate?.setup_credits ? <> — about <strong>{credits(st.estimate.setup_credits)}{st.estimate.setup_usd ? ` (${usd(st.estimate.setup_usd)})` : ""}</strong> for your plan</> : ""}
          . Your balance: <strong>{credits(st.credit_balance)}</strong>.
        </>
      ),
      state: building ? "done" : approved ? "now" : "",
      actions: approved ? <a className="btn btn-small btn-dark" href={workspace} target="_blank" rel="noreferrer">Go to build</a> : undefined,
    },
    {
      title: "Launch on your domain",
      body: `Your system moves to its own repository, database and hosting${st.estimate?.monthly_usd ? `, then ${usd(st.estimate.monthly_usd)}/month` : ""}.`,
      state: st.stage === "production" ? "done" : "",
    },
  ];

  return (
    <div className="center">
      {isNew && (
        <div className="free-badge" style={{ marginBottom: "1rem" }}>
          <strong>Your project is ready.</strong> Your instant preview is live now, and your project is in your Factory workspace.
        </div>
      )}
      <h1 style={{ fontSize: "2rem" }}>{st.name}</h1>
      <p className="note">Next: {st.next_action || "Open your workspace."}</p>
      <ol className="timeline">
        {steps.map((s, i) => (
          <li key={s.title} className={s.state}>
            <span className="dot">{s.state === "done" ? "✓" : i + 1}</span>
            <div>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
              {s.actions && <div className="row">{s.actions}</div>}
            </div>
          </li>
        ))}
      </ol>
      <p className="note">
        Want to change your answers? Start the onboarding again — it creates a new project. Questions: reply to your sign-in email or contact AI Real Solutions.
      </p>
    </div>
  );
}
