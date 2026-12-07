"use client";

import { useEffect, useRef, useState } from "react";
import { STEPS, type AgentUpdate, type Answers } from "../../lib/onboarding/answers";
import type { AgentPersona } from "../../lib/onboarding/catalog-data";
import type { IndustryDef } from "../../lib/onboarding/industries";
import { authedFetch, type GetAuth } from "./authed-fetch";
import AgentFace from "../../lib/onboarding/AgentFace";

type Msg = { role: "user" | "assistant"; text: string; saved?: string[] };
type AgentResponse = { reply?: string; updates?: AgentUpdate[]; step?: number | null; error?: string };

const SUGGESTIONS: Record<number, string[]> = {
  0: ["What do I need to get started?", "I don't have a website yet", "Is this free?"],
  1: ["What happens with my contact info?", "I serve several counties"],
  2: ["Which answers matter most?", "Skip what you can't tell from my site"],
  3: ["I mostly need help with follow-ups", "We use QuickBooks"],
  4: ["What can customers do in the portal?", "Let clients reschedule themselves"],
  5: ["Which add-ons do you recommend?", "What's the cheapest way to start?"],
  6: ["Pick colors that fit my industry"],
  7: ["What happens after I submit?", "How is development billed?"],
};

/**
 * The onboarding agent. Every reply can update the form (the parent validates and applies updates) and move to a step.
 * `main` puts the chat first (the "start with the onboarding agent" path); otherwise it sits beside the form.
 */
export default function AgentChat({
  answers, step, def, agent, main, onUpdates, getAuth, onAuthLost,
}: {
  getAuth: GetAuth;
  onAuthLost: () => void;
  answers: Answers;
  step: number;
  def: IndustryDef;
  agent: AgentPersona;
  main?: boolean;
  onUpdates: (updates: AgentUpdate[], goTo: number | null) => string[];
}) {
  const personal = def.track === "personal";
  const greeting = agent.name === "Cicero"
    ? `Hi! I'm Cicero, manager of the AI Real Solutions Factory. Tell me what you need in your own words — for your business, or for you and your family — and I'll bring in the right specialist and fill in the onboarding with you.`
    : main
      ? `Hi! I'm ${agent.name}, your ${agent.title.toLowerCase()}. Tell me ${personal ? "what you'd like help with" : "about your business"} in your own words and I'll fill in the onboarding with you.${personal ? "" : " If you have a website or social pages, paste the links and I'll start there."}`
      : `Hi! I'm ${agent.name}, your ${agent.title.toLowerCase()}. Ask me anything, or just tell me your answers here and I'll fill in the form for you.`;
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", text: "" }]); // [0] is the greeting, shown live
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  async function send(raw: string) {
    const t = raw.trim();
    if (!t || busy) return;
    const history: Msg[] = [...msgs, { role: "user", text: t }];
    setMsgs(history);
    setText("");
    setBusy(true);
    try {
      const res = await authedFetch(getAuth, onAuthLost, "/api/onboarding/agent", {
        method: "POST",
        body: JSON.stringify({ answers, step, messages: history.slice(1).map((m) => ({ role: m.role, text: m.text })) }),
      });
      const data = (await res.json().catch(() => ({}))) as AgentResponse;
      if (!res.ok || !data.reply) throw new Error(data.error || "The agent couldn't answer. Try again.");
      const saved = data.updates?.length || data.step != null ? onUpdates(data.updates ?? [], data.step ?? null) : [];
      setMsgs((m) => [...m, { role: "assistant", text: data.reply as string, saved }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", text: e instanceof Error ? e.message : "Something went wrong. Try again." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel chat" aria-label={`${agent.name}, onboarding agent`}>
      <div className="chat-head">
        <span className="avatar" aria-hidden><AgentFace name={agent.name} /></span>
        <div>
          <strong>{agent.name} <small className="note" style={{ fontWeight: 500 }}>· {agent.title}</small></strong>
          <p>On step {step + 1} of {STEPS.length}: {STEPS[step]}. It can fill in the form for you.</p>
        </div>
      </div>
      <div className="chat-log" ref={logRef} role="log" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {i === 0 ? greeting : m.text}
            {m.saved && m.saved.length > 0 && <span className="saved">✓ Saved: {m.saved.join(", ")}</span>}
          </div>
        ))}
        {busy && <span className="typing">Thinking…</span>}
      </div>
      <div className="chat-suggest">
        {(SUGGESTIONS[step] ?? []).map((s) => (
          <button key={s} type="button" onClick={() => send(s)} disabled={busy}>{s}</button>
        ))}
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <textarea
          aria-label={`Message ${agent.name}`}
          value={text}
          rows={main ? 3 : 2}
          placeholder="Type a question or an answer…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
        />
        <button className="btn btn-small" type="submit" disabled={busy || !text.trim()}>Send</button>
      </form>
    </div>
  );
}
