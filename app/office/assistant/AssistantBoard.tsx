"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "../office.module.css";
import { ErrorBox } from "../components";
import { api } from "../../factory/connections/session";
import { officeRest, prettyDateTime } from "../lib/client";
import { Sources } from "../LinkedText";
import { RichText } from "../SqlTools";

type Item =
  | { kind: "user"; id: string; text: string; at: string }
  | { kind: "assistant"; id: string; text: string; at: string; sources?: { url: string; title: string }[] }
  | { kind: "tool"; id: string; label: string; detail: string; ok: boolean; url?: string };
type Thread = { id: string; title: string; updated_at: string };
type Action = { id: string; kind: "email" | "calendar_invite" | "sms"; summary: string; payload: Record<string, unknown>; result: string | null; created_at: string };
type Settings = {
  workday_start: string; workday_end: string; work_days: number[]; default_meeting_min: number; buffer_min: number;
  lunch_start: string | null; lunch_min: number; tone: string; signature: string | null;
};
type Tab = "chat" | "background" | "memory" | "settings";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STARTERS = [
  "What does my week look like?",
  "Find two hours tomorrow for HUD bid review and block it.",
  "Move my CemeteryBuilder work to mornings from now on.",
  "Draft a follow-up email to a buyer I showed a house to this week.",
  "Pick my most important open task and help me finish it.",
];

export default function AssistantBoard() {
  const [tab, setTab] = useState<Tab>("chat");
  const [actionsVersion, setActionsVersion] = useState(0);
  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={styles.pageHeader}>
        <span className="product-tag">Plan</span>
        <h1>Assistant</h1>
        <p>Chat with your schedule assistant. It reads <code>background.md</code> and <code>memory.md</code> on every turn, keeps its memory up to date, and drafts emails, texts and invitations for your approval. Press ✦ on any task to have it work on that task.</p>
      </header>
      <nav className={styles.tabs}>
        {(["chat", "background", "memory", "settings"] as Tab[]).map((t) => (
          <button key={t} type="button" className={tab === t ? styles.tabActive : ""} onClick={() => setTab(t)}>
            {t === "chat" ? "Chat" : t === "settings" ? "Settings" : `${t}.md`}
          </button>
        ))}
      </nav>
      {tab === "chat" && <Chat onActions={() => setActionsVersion((v) => v + 1)} actionsVersion={actionsVersion} />}
      {(tab === "background" || tab === "memory") && <DocEditor key={tab} slug={tab} />}
      {tab === "settings" && <SettingsForm />}
    </section>
  );
}

// ---- chat -----------------------------------------------------------------------------------------------

function Chat({ onActions, actionsVersion }: { onActions: () => void; actionsVersion: number }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadId, setThreadId] = useState<string>("");
  const [items, setItems] = useState<Item[]>([]);
  const [pending, setPending] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [aiReady, setAiReady] = useState(true);
  const logRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (id: string) => {
    try {
      const d = await api<{ aiConfigured: boolean; threads: Thread[]; items: Item[] }>(`/api/office/assistant/chat${id ? `?thread_id=${id}` : ""}`);
      setAiReady(d.aiConfigured);
      setThreads(d.threads);
      setItems(d.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the chat.");
    }
  }, []);
  useEffect(() => { void load(threadId); }, [load, threadId]);
  // Arriving from a task's ✦ button: start a new chat with the request ready to send.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const task = q.get("task");
    if (task && /^[0-9a-f-]{36}$/i.test(task)) {
      setDraft(`Work on my task "${(q.get("title") || "").slice(0, 200)}" (task ${task}).`);
      window.history.replaceState(null, "", "/office/assistant");
    }
  }, []);
  // Scroll only the chat box, never the page, so typing in a field does not jump the page.
  useEffect(() => { const el = logRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [items, pending]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    setPending(message);
    setDraft("");
    try {
      const d = await api<{ thread_id: string; note: string | null }>("/api/office/assistant/chat", { method: "POST", body: JSON.stringify({ thread_id: threadId || undefined, message }) });
      if (d.note) setNote(d.note);
      if (d.thread_id !== threadId) setThreadId(d.thread_id);
      else await load(d.thread_id);
      onActions();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The assistant could not answer.");
      setDraft(message);
      if (threadId) await load(threadId);
    } finally {
      setPending("");
      setBusy(false);
    }
  }

  return (
    <div className={styles.assistantLayout}>
      <div className={styles.card}>
        <div className={styles.headerRow}>
          <label className={styles.field}>
            Conversation
            <select value={threadId} onChange={(e) => setThreadId(e.target.value)} disabled={busy}>
              <option value="">New chat</option>
              {threads.map((t) => <option key={t.id} value={t.id}>{t.title} · {prettyDateTime(t.updated_at)}</option>)}
            </select>
          </label>
          {threadId && <button type="button" className={styles.linkButton} onClick={() => setThreadId("")} disabled={busy}>Start a new chat</button>}
        </div>
        {!aiReady && <div className={styles.note}>AI is not set up on this server yet (ANTHROPIC_API_KEY).</div>}
        <ErrorBox message={error} />

        <div ref={logRef} className={styles.chatLog} aria-live="polite">
          {!items.length && !pending && (
            <div className={styles.chatEmpty}>
              <p className={styles.muted}>Ask about your schedule, have it plan or move things, or draft a message. Try:</p>
              <div className={styles.chatStarters}>
                {STARTERS.map((s) => <button key={s} type="button" className="button button-secondary" onClick={() => send(s)} disabled={busy}>{s}</button>)}
              </div>
            </div>
          )}
          {items.map((it) =>
            it.kind === "tool" ? (
              <div key={it.id} className={`${styles.chatTool} ${it.ok ? "" : styles.chatToolFailed}`}>{it.ok ? "✓" : "✕"} {it.label}{it.url ? <> · <a href={it.url} target="_blank" rel="noopener noreferrer nofollow">{it.detail} ↗</a></> : it.detail ? ` · ${it.detail}` : ""}</div>
            ) : (
              <div key={it.id} className={it.kind === "user" ? styles.chatUser : styles.chatBot}>{it.kind === "assistant" ? <><RichText text={it.text} /><Sources sources={it.sources || []} /></> : it.text}</div>
            ),
          )}
          {pending && <div className={styles.chatUser}>{pending}</div>}
          {busy && <div className={styles.chatTool}>Working…</div>}
          {note && <div className={styles.note}>{note}</div>}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void send(draft); }} className={styles.chatForm}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            // Enter (or a phone's return key) starts a new line instead of sending a half-typed message.
            // Send with the button or Ctrl/Cmd+Enter.
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); if (draft.trim()) void send(draft); }
            }}
            rows={3}
            placeholder="Message your assistant…  (Send button or Ctrl/Cmd+Enter to send)"
            disabled={busy}
          />
          <button className="button button-primary" type="submit" disabled={busy || !draft.trim()}>{busy ? "Working…" : "Send"}</button>
        </form>
      </div>
      <Approvals version={actionsVersion} />
    </div>
  );
}

// ---- approvals ------------------------------------------------------------------------------------------

export function Approvals({ version }: { version: number }) {
  const [actions, setActions] = useState<Action[]>([]);
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setActions(await officeRest<Action[]>("office_assistant_actions?status=eq.pending&select=id,kind,summary,payload,result,created_at&order=created_at.desc&limit=20"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load drafts.");
    }
  }, []);
  useEffect(() => { void load(); }, [load, version]);

  async function decide(a: Action, decision: "approve" | "reject") {
    setBusy(a.id);
    setError("");
    try {
      await api("/api/office/assistant/actions", { method: "POST", body: JSON.stringify({ id: a.id, decision, edited: edits[a.id] || {} }) });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not do that.");
      await load();
    } finally {
      setBusy("");
    }
  }
  const val = (a: Action, k: string) => edits[a.id]?.[k] ?? String(a.payload[k] ?? "");
  const set = (a: Action, k: string, v: string) => setEdits((e) => ({ ...e, [a.id]: { ...e[a.id], [k]: v } }));

  return (
    <aside className={styles.card}>
      <h2>Waiting for you</h2>
      <p>Nothing reaches another person until you approve it here.</p>
      <ErrorBox message={error} />
      {!actions.length && <p className={styles.muted}>No drafts.</p>}
      {actions.map((a) => (
        <div key={a.id} className={styles.approval}>
          <strong>{a.kind === "email" ? "Email" : a.kind === "sms" ? "Text" : "Invitation"}</strong>
          <small className={styles.muted}>{a.summary}</small>
          {a.kind === "email" && (
            <>
              <label className={styles.field}>To<input value={val(a, "to")} onChange={(e) => set(a, "to", e.target.value)} /></label>
              <label className={styles.field}>Subject<input value={val(a, "subject")} onChange={(e) => set(a, "subject", e.target.value)} /></label>
              <label className={styles.field}>Message<textarea rows={7} value={val(a, "body")} onChange={(e) => set(a, "body", e.target.value)} /></label>
            </>
          )}
          {a.kind === "sms" && <label className={styles.field}>Message<textarea rows={4} value={val(a, "body")} onChange={(e) => set(a, "body", e.target.value)} /></label>}
          {a.kind === "calendar_invite" && (
            <>
              <label className={styles.field}>Title<input value={val(a, "summary")} onChange={(e) => set(a, "summary", e.target.value)} /></label>
              <div className={styles.formGrid}>
                <label className={styles.field}>Start<input type="datetime-local" value={val(a, "start")} onChange={(e) => set(a, "start", e.target.value)} /></label>
                <label className={styles.field}>End<input type="datetime-local" value={val(a, "end")} onChange={(e) => set(a, "end", e.target.value)} /></label>
              </div>
              <small className={styles.muted}>Invites: {(a.payload.attendees as string[] | undefined)?.join(", ")}</small>
            </>
          )}
          {a.result && <small className={styles.muted}>{a.result}</small>}
          <div className={styles.rowEnd}>
            <button type="button" className={styles.linkButton} onClick={() => decide(a, "reject")} disabled={busy === a.id}>Discard</button>
            <button type="button" className="button button-primary" onClick={() => decide(a, "approve")} disabled={busy === a.id}>{busy === a.id ? "Sending…" : "Approve & send"}</button>
          </div>
        </div>
      ))}
    </aside>
  );
}

// ---- background.md / memory.md ---------------------------------------------------------------------------

function DocEditor({ slug }: { slug: "background" | "memory" }) {
  const [body, setBody] = useState("");
  const [saved, setSaved] = useState("");
  const [meta, setMeta] = useState<{ updated_by: string; updated_at: string } | null>(null);
  const [versions, setVersions] = useState<{ id: string; body: string; updated_by: string; created_at: string }[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const [d, v] = await Promise.all([
        officeRest<{ body: string; updated_by: string; updated_at: string }[]>(`office_assistant_docs?slug=eq.${slug}&select=body,updated_by,updated_at`),
        officeRest<{ id: string; body: string; updated_by: string; created_at: string }[]>(`office_assistant_doc_versions?slug=eq.${slug}&select=id,body,updated_by,created_at&order=created_at.desc&limit=15`),
      ]);
      setBody(d[0]?.body || "");
      setSaved(d[0]?.body || "");
      setMeta(d[0] ? { updated_by: d[0].updated_by, updated_at: d[0].updated_at } : null);
      setVersions(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load. Run docs/office-assistant.sql in Supabase.");
    }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    setError("");
    setMsg("");
    try {
      await officeRest(`office_assistant_docs?slug=eq.${slug}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ body, updated_by: "owner", updated_at: new Date().toISOString() }) });
      setMsg("Saved.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([body], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${slug}.md` });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={styles.assistantLayout}>
      <article className={styles.card}>
        <h2>{slug}.md</h2>
        <p>
          {slug === "background"
            ? "Who you are, your businesses and how you like to work. The assistant treats this as the truth and only edits it when you ask."
            : "The assistant's own notes across chats: preferences it learned, commitments, follow-ups, decisions. Edit or prune it any time."}
        </p>
        {meta && <small className={styles.muted}>Last changed by {meta.updated_by === "assistant" ? "the assistant" : "you"} · {prettyDateTime(meta.updated_at)}</small>}
        <ErrorBox message={error} />
        <textarea className={styles.docArea} value={body} onChange={(e) => setBody(e.target.value)} rows={26} spellCheck />
        <div className={styles.rowEnd}>
          {msg && <small className={styles.muted}>{msg}</small>}
          <button type="button" className={styles.linkButton} onClick={download}>Download .md</button>
          <button type="button" className="button button-secondary" onClick={() => setBody(saved)} disabled={body === saved}>Undo changes</button>
          <button type="button" className="button button-primary" onClick={save} disabled={body === saved}>Save</button>
        </div>
      </article>
      <aside className={styles.card}>
        <h2>Earlier versions</h2>
        <p>Every change is kept. Load one into the editor, then Save to restore it.</p>
        {!versions.length && <p className={styles.muted}>None yet.</p>}
        <ul className={styles.plainList}>
          {versions.map((v) => (
            <li key={v.id} className={styles.reminderRow}>
              <small>{prettyDateTime(v.created_at)} · {v.updated_by === "assistant" ? "assistant" : "you"}</small>
              <button type="button" className={styles.linkButton} onClick={() => setBody(v.body)}>Load</button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

// ---- settings -------------------------------------------------------------------------------------------

function SettingsForm() {
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    try {
      const rows = await officeRest<Settings[]>("office_assistant_settings?select=workday_start,workday_end,work_days,default_meeting_min,buffer_min,lunch_start,lunch_min,tone,signature&limit=1");
      const r = rows[0];
      if (r) setS({ ...r, workday_start: r.workday_start.slice(0, 5), workday_end: r.workday_end.slice(0, 5), lunch_start: r.lunch_start?.slice(0, 5) ?? null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load. Run docs/office-assistant.sql in Supabase.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!s) return <ErrorBox message={error} />;

  const up = (change: Partial<Settings>) => setS({ ...s, ...change });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    if (!s) return;
    if (s.workday_end <= s.workday_start) return setError("The workday must end after it starts.");
    try {
      await officeRest("office_assistant_settings?id=eq.true", { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...s, lunch_start: s.lunch_start || null, signature: s.signature || null, updated_at: new Date().toISOString() }) });
      setMsg("Saved. The assistant and the Daily Planner use these from now on.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    }
  }

  return (
    <form className={styles.card} onSubmit={save}>
      <h2>Scheduling settings</h2>
      <p>You can change these here or just tell the assistant (“start my day at 7:30”, “15 minute buffers”).</p>
      <ErrorBox message={error} />
      <div className={styles.formGrid}>
        <label className={styles.field}>Workday starts<input type="time" value={s.workday_start} onChange={(e) => up({ workday_start: e.target.value })} required /></label>
        <label className={styles.field}>Workday ends<input type="time" value={s.workday_end} onChange={(e) => up({ workday_end: e.target.value })} required /></label>
        <label className={styles.field}>Lunch starts (blank for none)<input type="time" value={s.lunch_start || ""} onChange={(e) => up({ lunch_start: e.target.value || null })} /></label>
        <label className={styles.field}>Lunch minutes<input type="number" min={0} max={180} value={s.lunch_min} onChange={(e) => up({ lunch_min: Number(e.target.value) })} /></label>
        <label className={styles.field}>Default meeting minutes<input type="number" min={5} max={480} value={s.default_meeting_min} onChange={(e) => up({ default_meeting_min: Number(e.target.value) })} /></label>
        <label className={styles.field}>Buffer between meetings<input type="number" min={0} max={120} value={s.buffer_min} onChange={(e) => up({ buffer_min: Number(e.target.value) })} /></label>
      </div>
      <fieldset className={styles.dayPicker}>
        <legend>Work days</legend>
        {DAYS.map((d, i) => (
          <label key={d}><input type="checkbox" checked={s.work_days.includes(i + 1)} onChange={(e) => up({ work_days: e.target.checked ? [...s.work_days, i + 1].sort() : s.work_days.filter((x) => x !== i + 1) })} />{d}</label>
        ))}
      </fieldset>
      <label className={styles.field}>Tone for drafts<input value={s.tone} maxLength={200} onChange={(e) => up({ tone: e.target.value })} /></label>
      <label className={styles.field}>Email signature<textarea rows={3} maxLength={500} value={s.signature || ""} onChange={(e) => up({ signature: e.target.value })} /></label>
      <div className={styles.rowEnd}>
        {msg && <small className={styles.muted}>{msg}</small>}
        <button className="button button-primary" type="submit">Save settings</button>
      </div>
    </form>
  );
}
