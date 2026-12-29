// Turn a content piece into a storyboard the Studio can render. POST { content_id } as an admin. Returns it; the browser saves it.
import { officeAiConfigured, runStoryboard } from "../../../../lib/agents/office-agents";
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";
import { loadStudioContext } from "../../../../lib/office/studio";
import { logged } from "../../../../lib/office/agent-log";

export const maxDuration = 180;
const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const { content_id } = await readJson<{ content_id?: string }>(request);
    if (!content_id || !/^[0-9a-f-]{36}$/i.test(content_id)) throw new HttpError(400, "content_id is required.");
    if (!officeAiConfigured()) throw new HttpError(503, "AI is not set up on the server (ANTHROPIC_API_KEY).");
    const rest = asUser(user);
    const piece = (await rest<{ business_id: string; title: string; format: string; idea: string | null; notes: string | null; draft: Record<string, unknown> }[]>(
      `office_content?id=eq.${content_id}&select=business_id,title,format,idea,notes,draft&limit=1`))[0];
    if (!piece) throw new HttpError(404, "Content not found.");
    const [context, assets] = await Promise.all([
      loadStudioContext(rest, piece.business_id),
      rest<{ id: string; kind: string; file_name: string; caption: string | null; tags: string[] }[]>(
        `office_assets?business_id=eq.${piece.business_id}&kind=in.(image,video)&select=id,kind,file_name,caption,tags&order=created_at.desc&limit=80`),
    ]);
    // Finished videos and their covers are not footage.
    const library = assets.filter((a) => !a.tags.some((t) => t === "reel" || t === "cover"));
    const { data } = await logged(rest, "video-director", () => runStoryboard(
      { title: piece.title, format: piece.format, brief: piece.idea, notes: piece.notes, draft: piece.draft }, context,
      library.map((a) => ({ id: a.id, type: a.kind, name: a.file_name, caption: a.caption, tags: a.tags }))), { business_id: piece.business_id, subject: piece.title });
    const scenes = (data.scenes || []).slice(0, 24).map((x, i) => ({
      kind: i === 0 ? "title" : x.kind === "list" && x.items?.length ? "list" : "text",
      text: s(x.text, 200), items: (x.items || []).map((v) => s(v, 100)).filter(Boolean).slice(0, 5), say: s(x.say, 800), icon: s(x.icon, 16),
      asset_id: library.some((a) => a.id === x.asset_id) ? x.asset_id : null,
    })).filter((x) => x.text || x.items.length);
    if (!scenes.length) throw new HttpError(502, "The AI returned an empty storyboard. Try again.");
    return Response.json({ scenes, end: s(data.end, 160), music: data.music });
  } catch (e) {
    return errorResponse(e);
  }
}
