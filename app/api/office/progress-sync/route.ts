// Progress Agent. POST {} reads progress.md in every business's repository and schedules new next steps as tasks.
// POST { business_id } does one business. { force: true } re-reads files that haven't changed since the last read.
import { officeAiConfigured } from "../../../lib/agents/office-agents";
import { errorResponse, HttpError, readJson } from "../../../lib/integrations/server";
import { syncAllProgress, syncProgress } from "../../../lib/office/progress-sync";
import { asUser, requireOffice, WORK } from "../../../lib/office/server";

export const maxDuration = 300;
const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const body = await readJson<{ business_id?: string; force?: boolean }>(request).catch(() => ({} as { business_id?: string; force?: boolean }));
    if (!officeAiConfigured()) throw new HttpError(503, "AI is not set up on the server (ANTHROPIC_API_KEY).");
    if (!process.env.GITHUB_TOKEN) throw new HttpError(503, "GITHUB_TOKEN is not set in Vercel environment variables.");
    const rest = asUser(user);
    const force = body.force === true;
    if (body.business_id) {
      if (!UUID.test(body.business_id)) throw new HttpError(400, "business_id is invalid.");
      return Response.json({ results: [await syncProgress(rest, body.business_id, force)] });
    }
    return Response.json({ results: await syncAllProgress(rest, force) });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/office_progress_syncs|column .*repo/.test(m)) return errorResponse(new HttpError(503, "Run docs/office-repo-sync.sql, then docs/office-progress-sync.sql, in Supabase to turn on the Progress Agent."));
    return errorResponse(e);
  }
}
