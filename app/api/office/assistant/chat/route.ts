// Schedule Assistant chat.
//   GET  ?thread_id=<uuid>                 the chat's messages ready to show (and the list of chats)
//   POST { thread_id?: uuid, message }     send a message; starts a new chat when thread_id is missing
import { officeAiConfigured } from "../../../../lib/agents/office-agents";
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { chatTurn, CONTEXT_OPEN, toolLabel } from "../../../../lib/office/assistant";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";

export const maxDuration = 300;

const UUID = /^[0-9a-f-]{36}$/i;
const STAMP = /^\[Sent [^\]]*\]\n/;

type Citation = { url?: string; title?: string | null };
type Block = { type: string; text?: string; name?: string; input?: Record<string, unknown>; is_error?: boolean; content?: unknown; tool_use_id?: string; citations?: Citation[] | null };
type Source = { url: string; title: string };
type Row = { id: number; role: "user" | "assistant"; content: Block[]; created_at: string };
type ChatItem =
  | { kind: "user"; id: string; text: string; at: string }
  | { kind: "assistant"; id: string; text: string; at: string; sources: Source[] }
  | { kind: "tool"; id: string; label: string; detail: string; ok: boolean; url?: string };

/** A short human description of what a tool call was about. */
function detail(name: string, input: Record<string, unknown> = {}): string {
  const v = (k: string) => (typeof input[k] === "string" ? (input[k] as string) : "");
  switch (name) {
    case "get_schedule": return `${v("start_date")}, ${input.days ?? 1} day${input.days === 1 ? "" : "s"}`;
    case "create_task": return v("title");
    case "create_reminder": return `${v("title")} · ${v("remind_at").replace("T", " ")}`;
    case "create_calendar_event": return `${v("summary")} · ${v("start").replace("T", " ")}${Array.isArray(input.attendees) && input.attendees.length ? " (needs approval)" : ""}`;
    case "move_calendar_event": return `${v("start").replace("T", " ")}–${v("end").replace("T", " ")}${input.notify_guests ? " (guests emailed)" : ""}`;
    case "delete_calendar_event": return input.notify_guests ? "guests emailed" : "";
    case "draft_email": return `${v("to")}: ${v("subject")} (needs approval)`;
    case "draft_text": return `${v("to")} (needs approval)`;
    case "search_inbox": return v("query");
    case "web_search": return v("query");
    case "web_fetch": return v("url");
    case "save_draft": return v("title");
    case "break_down_task": return Array.isArray(input.steps) ? `${input.steps.length} steps` : "";
    case "add_time_block": return `${v("start")}–${v("end")}${v("label") ? ` ${v("label")}` : ""}`;
    default: return "";
  }
}

function toItems(rows: Row[]): ChatItem[] {
  const failed = new Set<string>();
  for (const r of rows) for (const b of r.content) if (b.type === "tool_result" && b.is_error && b.tool_use_id) failed.add(b.tool_use_id);
  const items: ChatItem[] = [];
  for (const r of rows) {
    if (r.role === "user") {
      // Skip the <office_context> block: it is the assistant's background, not something the owner wrote.
      const text = r.content.filter((b) => b.type === "text" && !(b.text || "").startsWith(CONTEXT_OPEN)).map((b) => b.text || "").join("\n").replace(STAMP, "");
      if (text) items.push({ kind: "user", id: `u${r.id}`, text, at: r.created_at });
      continue;
    }
    // With web search, one answer arrives as many text blocks, each with its citations: join them into one
    // message and keep the pages it cited as its sources, so the owner can open them.
    let current: Extract<ChatItem, { kind: "assistant" }> | null = null;
    r.content.forEach((b, i) => {
      if (b.type === "text" && b.text) {
        if (!current) {
          current = { kind: "assistant", id: `a${r.id}-${i}`, text: "", at: r.created_at, sources: [] };
          items.push(current);
        }
        current.text += b.text;
        for (const c of b.citations || []) {
          if (c.url && /^https?:\/\//i.test(c.url) && !current.sources.some((x) => x.url === c.url)) current.sources.push({ url: c.url, title: (c.title || c.url).slice(0, 200) });
        }
        return;
      }
      if ((b.type === "tool_use" || b.type === "server_tool_use") && b.name) {
        current = null;
        const id = (b as { id?: string }).id || `${r.id}-${i}`;
        const url = b.name === "web_fetch" && typeof b.input?.url === "string" && /^https?:\/\//i.test(b.input.url) ? b.input.url : undefined;
        items.push({ kind: "tool", id: `t${id}`, label: toolLabel(b.name), detail: detail(b.name, b.input), ok: !failed.has(id), url });
      }
    });
  }
  return items.filter((it) => it.kind !== "assistant" || it.text.trim());
}

export async function GET(request: Request) {
  try {
    const rest = asUser(await requireOffice(request, WORK));
    const threadId = new URL(request.url).searchParams.get("thread_id");
    const threads = await rest<{ id: string; title: string; updated_at: string }[]>("office_assistant_threads?select=id,title,updated_at&order=updated_at.desc&limit=30");
    let items: ChatItem[] = [];
    if (threadId) {
      if (!UUID.test(threadId)) throw new HttpError(400, "thread_id is not valid.");
      items = toItems(await rest<Row[]>(`office_assistant_messages?thread_id=eq.${threadId}&select=id,role,content,created_at&order=id.asc`));
    }
    return Response.json({ aiConfigured: officeAiConfigured(), threads, items });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const rest = asUser(user);
    const body = await readJson<{ thread_id?: string; message?: string }>(request);
    const message = String(body.message || "").trim().slice(0, 8000);
    if (!message) throw new HttpError(400, "Type a message first.");
    let threadId = body.thread_id || "";
    if (threadId && !UUID.test(threadId)) throw new HttpError(400, "thread_id is not valid.");
    if (!threadId) {
      const title = message.replace(/\s+/g, " ").slice(0, 70);
      threadId = (await rest<{ id: string }[]>("office_assistant_threads", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ title }) }))[0].id;
    }
    const { note } = await chatTurn(user, rest, threadId, message);
    return Response.json({ thread_id: threadId, note });
  } catch (e) {
    return errorResponse(e);
  }
}
