"use client";

// Chat for signed-in players. Used for the clubhouse chat and on each live broadcast.
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "../golf.module.css";

type Message = { id: number; name: string; mine: boolean; body: string; at: string };
type Answer = { error?: string; ids?: number[]; messages?: Message[] };

const POLL_MS = 5000;
const HIDDEN_POLL_MS = 30000;
const ADMIN_PIN_KEY = "golfbuddy.admin.pin"; // set by the control panel on the organizer's device

const when = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
};

export default function ChatBox({ room, title, signedIn, back }: { room: string; title: string; signedIn: boolean; back: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [signedOut, setSignedOut] = useState(!signedIn);
  const [adminPin, setAdminPin] = useState("");
  const last = useRef(0);
  const list = useRef<HTMLDivElement | null>(null);
  const atBottom = useRef(true);

  const load = useCallback(async () => {
    const res = await fetch(`/golf/chat/messages?room=${encodeURIComponent(room)}&after=${last.current}`);
    const r = (await res.json()) as Answer;
    if (res.status === 401) return setSignedOut(true);
    if (!r.messages || !r.ids) throw new Error(r.error);
    last.current = Math.max(last.current, ...r.messages.map((m) => m.id));
    const keep = new Set(r.ids);
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      return [...prev.filter((m) => keep.has(m.id)), ...r.messages!.filter((m) => !seen.has(m.id))];
    });
    setLoaded(true);
  }, [room]);

  useEffect(() => {
    try {
      setAdminPin(sessionStorage.getItem(ADMIN_PIN_KEY) || localStorage.getItem(ADMIN_PIN_KEY) || "");
    } catch {}
  }, []);

  useEffect(() => {
    if (signedOut) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      clearTimeout(timer);
      try {
        await load();
        if (!stop) setError((e) => (e.startsWith("Chat is") ? "" : e));
      } catch {
        if (!stop) setError("Chat is not available right now. It keeps trying.");
      }
      if (!stop) timer = setTimeout(tick, document.hidden ? HIDDEN_POLL_MS : POLL_MS);
    };
    const onVisible = () => !document.hidden && void tick();
    void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, signedOut]);

  // Follow new messages, unless the reader has scrolled up.
  useEffect(() => {
    if (atBottom.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  const request = async (method: "POST" | "DELETE", body: object) => {
    const res = await fetch("/golf/chat/messages", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const r = (await res.json().catch(() => ({}))) as Answer;
    if (res.status === 401) {
      setSignedOut(true);
      throw new Error("You were signed out. Sign in again.");
    }
    if (!res.ok) throw new Error(r.error || "That did not go through. Try again.");
  };
  const attempt = async (work: () => Promise<void>) => {
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof TypeError ? "No connection. Try again." : (e as Error).message);
      return;
    }
    await load().catch(() => {}); // the next check picks it up
  };

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    atBottom.current = true;
    await attempt(async () => {
      await request("POST", { room, body: text });
      setText("");
    });
    setSending(false);
  };
  const remove = (m: Message) => {
    if (confirm("Remove this message for everyone?")) void attempt(() => request("DELETE", { id: m.id, adminPin: m.mine ? undefined : adminPin }));
  };

  return (
    <section className={styles.card} aria-label={title}>
      <h2>💬 {title}</h2>
      {signedOut ? (
        <>
          <p className={styles.muted}>Sign in with your name and PIN to read the chat and join in.</p>
          <a className={`button ${styles.greenButton}`} href={`/golf/me?next=${encodeURIComponent(back)}`}>
            Sign in to chat
          </a>
        </>
      ) : (
        <>
          <div
            ref={list}
            className={styles.chatList}
            role="log"
            aria-label="Messages"
            tabIndex={0}
            onScroll={(e) => {
              const el = e.currentTarget;
              atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
          >
            {loaded && !messages.length && <p className={styles.muted}>No messages yet. Say something.</p>}
            {messages.map((m) => (
              <div key={m.id} className={`${styles.chatMessage} ${m.mine ? styles.chatMine : ""}`}>
                <small>
                  <strong>{m.mine ? "You" : m.name}</strong> · {when(m.at)}
                  {(m.mine || adminPin) && (
                    <button type="button" className={styles.textButton} aria-label={`Remove message: ${m.body.slice(0, 40)}`} onClick={() => remove(m)}>
                      Remove
                    </button>
                  )}
                </small>
                <p>{m.body}</p>
              </div>
            ))}
          </div>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <label className={styles.field} style={{ marginTop: 12 }}>
              <span>Your message</span>
              <textarea className={styles.textarea} rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <button type="submit" className={`button ${styles.greenButton}`} disabled={sending || !text.trim()}>
              {sending ? "Sending…" : "Send"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
