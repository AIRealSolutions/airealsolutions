// Repo Sync: read a business's GitHub repository and propose which open tasks and readiness items are done.
// Server-only: uses the Factory's GITHUB_TOKEN and the Office AI. Never import from a "use client" file.
import { runRepoSync, type RepoSyncUpdate } from "../agents/office-agents";
import { gh } from "../integrations/platform";
import { HttpError } from "../integrations/server";
import { logged } from "./agent-log";
import type { Rest } from "./server";

export type SyncItem = { kind: "task" | "readiness"; id: string; title: string; status: string; detail: string | null; category: string | null };
export type SyncProposal = { kind: "task" | "readiness"; id: string; title: string; from: string; new_status: "done" | "doing"; evidence: string };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}\n…(cut)` : s);
const SKIP = /(^|\/)(node_modules|\.next|dist|build|\.git|vendor|target|coverage)\//;
const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|svg|mp4|mov|webm|mp3|wav|pdf|zip|gz|woff2?|ttf|otf|eot|psd|ai|heic)$/i;

/** "owner/name" from a repo setting or a GitHub URL, or null. */
export function parseRepo(v: string | null | undefined): string | null {
  if (!v) return null;
  const m = v.trim().match(/^(?:https?:\/\/github\.com\/|git@github\.com:)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** The business's repository: its own setting, else its Factory project's. */
export async function resolveRepo(rest: Rest, businessId: string): Promise<{ biz: { id: string; name: string; slug: string }; repo: string | null }> {
  const biz = (await rest<{ id: string; name: string; slug: string; repo?: string | null; factory_project_id: string | null }[]>(
    `office_businesses?id=eq.${businessId}&select=id,name,slug,repo,factory_project_id&limit=1`))[0];
  if (!biz) throw new HttpError(404, "Business not found.");
  let repo = parseRepo(biz.repo);
  if (!repo && biz.factory_project_id) {
    const [infra, project] = await Promise.all([
      rest<{ github_repo: string | null }[]>(`factory_project_infrastructure?project_id=eq.${biz.factory_project_id}&select=github_repo`).catch(() => []),
      rest<{ repository_url: string | null }[]>(`factory_projects?id=eq.${biz.factory_project_id}&select=repository_url`).catch(() => []),
    ]);
    repo = parseRepo(infra[0]?.github_repo) || parseRepo(project[0]?.repository_url);
  }
  return { biz: { id: biz.id, name: biz.name, slug: biz.slug }, repo };
}

async function fileText(repo: string, path: string, ref: string): Promise<string | null> {
  try {
    const f = await gh<{ content?: string; encoding?: string; size?: number }>(`/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`);
    if (!f.content || f.encoding !== "base64") return null;
    return Buffer.from(f.content, "base64").toString("utf8");
  } catch {
    return null;
  }
}

/** What the agent sees of the repository: tree, key files and recent commits on the default branch. */
export async function snapshotRepo(repo: string) {
  let meta: { default_branch: string; description: string | null; pushed_at: string; homepage: string | null };
  try {
    meta = await gh(`/repos/${repo}`);
  } catch (e) {
    throw new HttpError(e instanceof HttpError && e.status === 404 ? 404 : 502, `GitHub could not open ${repo}. Check the repo name and that GITHUB_TOKEN can read it.`);
  }
  const ref = meta.default_branch || "main";
  let commits: { sha: string; commit: { message: string; author: { date: string } | null } }[];
  try {
    commits = await gh(`/repos/${repo}/commits?sha=${encodeURIComponent(ref)}&per_page=80`);
  } catch (e) {
    if (e instanceof HttpError && e.status === 409) throw new HttpError(409, `${repo} is empty: there is no code to review yet.`);
    throw e;
  }
  const tree = await gh<{ tree: { path: string; type: string }[]; truncated: boolean }>(`/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  const paths = tree.tree.filter((t) => t.type === "blob" && !SKIP.test(t.path)).map((t) => t.path);
  const images = paths.filter((p) => BINARY.test(p)).length;
  const code = paths.filter((p) => !BINARY.test(p));

  // README, manifests, agent notes and docs (the files most likely to say what's built), capped.
  const wanted = [
    ...code.filter((p) => /^readme(\.md)?$/i.test(p) || /^(package\.json|CLAUDE\.md|AGENTS\.md|TODO\.md|ROADMAP\.md|CHANGELOG\.md|vercel\.json)$/i.test(p)),
    ...code.filter((p) => /^docs?\/[^/]+\.md$/i.test(p)).slice(0, 8),
    ...code.filter((p) => /^(apps|packages)\/[^/]+\/(package\.json|README\.md)$/i.test(p)).slice(0, 6),
  ];
  const files: Record<string, string> = {};
  let budget = 60000;
  for (const p of [...new Set(wanted)].slice(0, 20)) {
    if (budget <= 0) break;
    const t = await fileText(repo, p, ref);
    if (t) { files[p] = clip(t, Math.min(8000, budget)); budget -= files[p].length; }
  }
  return {
    repo, ref,
    commit_sha: commits[0]?.sha ?? null,
    material: {
      repository: { name: repo, description: meta.description, homepage: meta.homepage, default_branch: ref, last_push: meta.pushed_at },
      file_tree: code.slice(0, 2000), file_tree_truncated: tree.truncated || code.length > 2000, binary_or_image_files: images,
      key_files: files,
      recent_commits: commits.map((c) => ({ date: c.commit.author?.date?.slice(0, 10) ?? null, message: c.commit.message.split("\n")[0].slice(0, 200) })),
    },
  };
}

/** Open tasks and readiness items for a business. */
export async function openItems(rest: Rest, businessId: string): Promise<SyncItem[]> {
  const [tasks, items] = await Promise.all([
    rest<{ id: string; title: string; status: string; notes: string | null }[]>(`office_tasks?business_id=eq.${businessId}&status=eq.todo&select=id,title,status,notes&limit=300`),
    rest<{ id: string; title: string; status: string; detail: string | null; category: string }[]>(`office_readiness_items?business_id=eq.${businessId}&status=in.(todo,doing)&select=id,title,status,detail,category&limit=300`),
  ]);
  return [
    ...tasks.map((t) => ({ kind: "task" as const, id: t.id, title: t.title, status: t.status, detail: t.notes ? t.notes.slice(0, 400) : null, category: null })),
    ...items.map((i) => ({ kind: "readiness" as const, id: i.id, title: i.title, status: i.status, detail: i.detail, category: i.category })),
  ];
}

/** Run the agent and save its proposals (nothing is changed until they are applied). */
export async function proposeSync(rest: Rest, businessId: string) {
  const { biz, repo } = await resolveRepo(rest, businessId);
  if (!repo) throw new HttpError(400, `No GitHub repository is set for ${biz.name}. Add one (owner/name) on the Repo sync tab.`);
  const items = await openItems(rest, biz.id);
  const snap = await snapshotRepo(repo);
  let summary = "", proposals: SyncProposal[] = [], model: string | null = null;
  if (items.length) {
    const { data, usage } = await logged(rest, "repo-sync", () => runRepoSync({
      business: biz.name,
      ...snap.material,
      open_items: items.map(({ kind, id, title, status, detail, category }) => ({ kind, id, title, status, detail, category })),
    }), { business_id: biz.id, subject: repo });
    model = usage.model;
    summary = String(data.summary || "").slice(0, 2000);
    proposals = clean(items, data.updates || []);
  } else {
    summary = "No open tasks or readiness items to check.";
  }
  const row = (await rest<{ id: string; created_at: string }[]>("office_repo_syncs?select=id,created_at", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ business_id: biz.id, repo, ref: snap.ref, commit_sha: snap.commit_sha, summary, proposals, model }),
  }))[0];
  return { id: row.id, created_at: row.created_at, repo, ref: snap.ref, commit_sha: snap.commit_sha, summary, proposals, model, applied: [] as SyncProposal[], applied_at: null };
}

/** Keep valid, real changes only: known ids, tasks only to done, no no-op moves. */
function clean(items: SyncItem[], updates: RepoSyncUpdate[]): SyncProposal[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const seen = new Set<string>();
  return updates.flatMap((u) => {
    const it = byId.get(u.id);
    if (!it || seen.has(u.id)) return [];
    if (u.new_status !== "done" && u.new_status !== "doing") return [];
    if (it.kind === "task" && u.new_status !== "done") return [];
    if (u.new_status === it.status) return [];
    seen.add(u.id);
    return [{ kind: it.kind, id: it.id, title: it.title, from: it.status, new_status: u.new_status, evidence: String(u.evidence || "").slice(0, 400) }];
  });
}

/** Apply the accepted proposals of a saved sync. Items closed in the meantime are skipped. */
export async function applySync(rest: Rest, syncId: string, ids: string[]) {
  const sync = (await rest<{ id: string; business_id: string; proposals: SyncProposal[]; applied: SyncProposal[] }[]>(
    `office_repo_syncs?id=eq.${syncId}&select=id,business_id,proposals,applied&limit=1`))[0];
  if (!sync) throw new HttpError(404, "Sync not found.");
  const want = new Set(ids);
  const open = new Map((await openItems(rest, sync.business_id)).map((i) => [i.id, i]));
  const done = new Set(sync.applied.map((a) => a.id));
  const applied: SyncProposal[] = [];
  const now = new Date().toISOString();
  for (const p of sync.proposals) {
    if (!want.has(p.id) || done.has(p.id) || !open.has(p.id)) continue;
    if (p.kind === "task") {
      await rest(`office_tasks?id=eq.${p.id}&status=eq.todo`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "done", completed_at: now }) });
    } else {
      await rest(`office_readiness_items?id=eq.${p.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: p.new_status }) });
      // A finished checklist item also closes its linked task.
      if (p.new_status === "done") {
        const linked = await rest<{ task_id: string | null }[]>(`office_readiness_items?id=eq.${p.id}&select=task_id`);
        if (linked[0]?.task_id) await rest(`office_tasks?id=eq.${linked[0].task_id}&status=eq.todo`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "done", completed_at: now }) });
      }
    }
    applied.push(p);
  }
  const all = [...sync.applied, ...applied];
  await rest(`office_repo_syncs?id=eq.${sync.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ applied: all, applied_at: now }) });
  return { applied, total_applied: all.length };
}
