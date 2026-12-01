// Repo Sync for one business. POST { business_id } runs the agent and saves its proposals (nothing changes yet).
// POST { sync_id, ids } applies the proposals the owner accepted.
import { officeAiConfigured } from "../../../../lib/agents/office-agents";
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { applySync, proposeSync } from "../../../../lib/office/repo-sync";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";

export const maxDuration = 300;
const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const body = await readJson<{ business_id?: string; sync_id?: string; ids?: unknown }>(request);
    const rest = asUser(user);
    if (body.sync_id) {
      if (!UUID.test(body.sync_id)) throw new HttpError(400, "sync_id is invalid.");
      const ids = Array.isArray(body.ids) ? body.ids.map(String).filter((i) => UUID.test(i)).slice(0, 300) : [];
      if (!ids.length) throw new HttpError(400, "Choose at least one item to update.");
      return Response.json(await applySync(rest, body.sync_id, ids));
    }
    if (!body.business_id || !UUID.test(body.business_id)) throw new HttpError(400, "business_id is required.");
    if (!officeAiConfigured()) throw new HttpError(503, "AI is not set up on the server (ANTHROPIC_API_KEY).");
    if (!process.env.GITHUB_TOKEN) throw new HttpError(503, "GITHUB_TOKEN is not set in Vercel environment variables.");
    return Response.json({ sync: await proposeSync(rest, body.business_id) });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/office_repo_syncs|column .*repo/.test(m)) return errorResponse(new HttpError(503, "Run docs/office-repo-sync.sql in Supabase to turn on Repo sync."));
    return errorResponse(e);
  }
}
