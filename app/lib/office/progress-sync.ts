// Progress Agent: read progress.md in each business's GitHub repository and schedule the next steps as Office tasks.
// Server-only: uses the Factory's GITHUB_TOKEN and the Office AI. Never import from a "use client" file.
import { runProgressSteps } from "../agents/office-agents";
import { gh } from "../integrations/platform";
import { HttpError } from "../integrations/server";
import { logged } from "./agent-log";
import { resolveRepo } from "./repo-sync";
import { addDays, isoWeekday, officeDate, type Rest } from "./server";

export type ProgressResult = {
  business_id: string; business: string; repo: string | null; path: string | null;
  status: "added" | "nothing-new" | "unchanged" | "no-repo" | "no-file" | "error";
  summary?: string; added?: { id: string; title: string; due_on: string }[]; error?: string;
};

const PROGRESS = /(^|\/)progress\.md$/i;
const SKIP = /(^|\/)(node_modules|\.next|dist|build|vendor)\//;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const nextWorkday = (d: string) => { let x = d; while (isoWeekday(x) > 5) x = addDays(x, 1); return x; };

/** The repo's progress.md (root first, then the shallowest match) with its blob sha, or null. */
async function findProgress(repo: string): Promise<{ path: string; sha: string; text: string } | null> {
  let meta: { default_branch: string };
  try {
    meta = await gh(`/repos/${repo}`);
  } catch (e) {
    throw new HttpError(e instanceof HttpError && e.status === 404 ? 404 : 502, `GitHub could not open ${repo}. Check that GITHUB_TOKEN can read it.`);
  }
  const ref = meta.default_branch || "main";
  let tree: { tree: { path: string; type: string; sha: string }[] };
  try {
    tree = await gh(`/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  } catch (e) {
    if (e instanceof HttpError && (e.status === 404 || e.status === 409)) return null; // empty repo
    throw e;
  }
  const hit = tree.tree
    .filter((t) => t.type === "blob" && PROGRESS.test(t.path) && !SKIP.test(t.path))
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.length - b.path.length)[0];
  if (!hit) return null;
  const blob = await gh<{ content: string; encoding: string }>(`/repos/${repo}/git/blobs/${hit.sha}`);
  const text = blob.encoding === "base64" ? Buffer.from(blob.content, "base64").toString("utf8") : blob.content;
  return { path: hit.path, sha: hit.sha, text };
}

/** Read one business's progress.md and add its new next steps as tasks. `force` re-reads an unchanged file. */
export async function syncProgress(rest: Rest, businessId: string, force = false): Promise<ProgressResult> {
  const { biz, repo } = await resolveRepo(rest, businessId);
  const base = { business_id: biz.id, business: biz.name, repo, path: null as string | null };
  if (!repo) return { ...base, status: "no-repo" };
  const file = await findProgress(repo);
  if (!file) return { ...base, status: "no-file" };
  base.path = file.path;

  const past = await rest<{ blob_sha: string; path: string; steps: { title: string; task_id: string | null }[] }[]>(
    `office_progress_syncs?business_id=eq.${biz.id}&select=blob_sha,path,steps&order=created_at.desc&limit=20`);
  if (!force && past[0]?.blob_sha === file.sha && past[0]?.path === file.path) return { ...base, status: "unchanged" };

  const open = await rest<{ title: string; due_on: string | null }[]>(
    `office_tasks?business_id=eq.${biz.id}&status=eq.todo&select=title,due_on&limit=300`);
  const alreadyAdded = [...new Set(past.flatMap((p) => p.steps.map((s) => s.title)))].slice(0, 200);
  const today = officeDate();

  const { data, usage } = await logged(rest, "progress", () => runProgressSteps({
    business: biz.name, repository: repo, file: file.path,
    progress_md: file.text.length > 40000 ? `${file.text.slice(0, 40000)}\n…(cut)` : file.text,
    open_tasks: open.map((t) => t.title), already_added: alreadyAdded,
  }, today), { business_id: biz.id, subject: `${repo}/${file.path}` });

  // Keep real, new steps; put each on a workday from today on (the planner fits them into the day).
  const seen = new Set([...open.map((t) => t.title), ...alreadyAdded].map((t) => t.trim().toLowerCase()));
  const steps = (data.steps || []).flatMap((s) => {
    const title = String(s.title || "").trim().slice(0, 200);
    if (!title || seen.has(title.toLowerCase())) return [];
    seen.add(title.toLowerCase());
    const due = DATE.test(s.due_on) && s.due_on >= today && s.due_on <= addDays(today, 120) ? s.due_on : null;
    const priority = [1, 2, 3].includes(s.priority) ? s.priority : 2;
    return [{ title, detail: String(s.detail || "").slice(0, 600), priority, due,
      estimate_min: s.estimate_min > 0 && s.estimate_min <= 1440 ? Math.round(s.estimate_min) : null }];
  }).slice(0, 8)
    // A date the file gives wins; otherwise urgent steps go today and the rest spread two a day over the next workdays.
    .map(({ due, ...s }, i) => ({ ...s, due_on: due ?? nextWorkday(addDays(today, s.priority === 1 ? 0 : 1 + Math.floor(i / 2))) }));

  const source = `From ${repo}/${file.path} (Progress Agent)`;
  const created = steps.length ? await rest<{ id: string; title: string; due_on: string }[]>("office_tasks?select=id,title,due_on", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify(steps.map((s) => ({
      business_id: biz.id, title: s.title, notes: [s.detail, source].filter(Boolean).join("\n\n"),
      due_on: s.due_on, estimate_min: s.estimate_min, priority: s.priority, source: "ai",
    }))),
  }) : [];
  const ids = new Map(created.map((c) => [c.title, c.id]));
  const summary = String(data.summary || "").slice(0, 2000);
  await rest("office_progress_syncs", {
    method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ business_id: biz.id, repo, path: file.path, blob_sha: file.sha, summary, model: usage.model,
      steps: steps.map((s) => ({ ...s, task_id: ids.get(s.title) ?? null })) }),
  });
  return { ...base, status: created.length ? "added" : "nothing-new", summary, added: created };
}

/** Every business with a repository (parked ones skipped). One failure never stops the rest. */
export async function syncAllProgress(rest: Rest, force = false): Promise<ProgressResult[]> {
  const bizs = await rest<{ id: string; name: string }[]>("office_businesses?status=neq.parked&select=id,name&order=sort_order.asc");
  const out: ProgressResult[] = [];
  for (const b of bizs) {
    try {
      const r = await syncProgress(rest, b.id, force);
      if (r.status !== "no-repo") out.push(r);
    } catch (e) {
      out.push({ business_id: b.id, business: b.name, repo: null, path: null, status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}
