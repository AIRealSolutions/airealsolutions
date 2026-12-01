// The Schedule Assistant's approval queue: emails, texts and calendar invitations it drafted.
// POST { id, decision: "approve" | "reject", edited?: { to?, subject?, body?, ... } }
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { performAction, type ActionRow } from "../../../../lib/office/assistant";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";

const UUID = /^[0-9a-f-]{36}$/i;
const EDITABLE = ["to", "subject", "body", "summary", "start", "end", "location", "description"];

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const rest = asUser(user);
    const { id, decision, edited } = await readJson<{ id?: string; decision?: string; edited?: Record<string, unknown> }>(request);
    if (!id || !UUID.test(id)) throw new HttpError(400, "id is required.");
    if (decision !== "approve" && decision !== "reject") throw new HttpError(400, "decision must be approve or reject.");
    const action = (await rest<ActionRow[]>(`office_assistant_actions?id=eq.${id}&select=id,kind,summary,payload,status&limit=1`))[0];
    if (!action) throw new HttpError(404, "That draft is gone.");
    if (action.status !== "pending") throw new HttpError(409, "That draft was already handled.");

    const changes = Object.fromEntries(Object.entries(edited || {}).filter(([k, v]) => EDITABLE.includes(k) && typeof v === "string"));
    const save = (row: object) => rest(`office_assistant_actions?id=eq.${id}&status=eq.pending`, {
      method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...row, decided_at: new Date().toISOString() }),
    });

    if (decision === "reject") {
      await save({ status: "rejected", result: "Rejected by the owner" });
      return Response.json({ status: "rejected" });
    }
    try {
      const result = await performAction(user, action, changes);
      await save({ status: "done", result, payload: { ...action.payload, ...changes } });
      return Response.json({ status: "done", result });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not send.";
      // Leave it pending so the owner can fix the problem (e.g. reconnect Google) and try again.
      await rest(`office_assistant_actions?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ result: `Last try failed: ${msg}`.slice(0, 500) }) });
      throw e instanceof HttpError ? e : new HttpError(502, msg);
    }
  } catch (e) {
    return errorResponse(e);
  }
}
