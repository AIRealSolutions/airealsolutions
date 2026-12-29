"use client";

// Every video idea that has no video yet, made in one go. Nothing is posted: finished pieces move to Ready.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "../office.module.css";
import { BizTag } from "../components";
import { api } from "../../factory/connections/session";
import { officeRest, type Business } from "../lib/client";
import { dayOf, formatIcon, formatLabel, libraryLinks, STATUSES, VIDEO_FORMATS, type Content } from "./types";
import { wasStopped } from "./video/engine";
import { madeWith, produce, type Step } from "./video/produce";
import { LOOKS, MUSIC, VOICES, type Look } from "./video/spec";

type Result = { state: "waiting" | "working" | "done" | "failed"; step?: Step; note?: string; url?: string };
const FIRST_PICK = 5;

export default function VideoQueue({ items, businesses, onChanged }: { items: Content[]; businesses: Business[]; onChanged: () => Promise<void> }) {
  const [videoIds, setVideoIds] = useState<Set<string> | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [running, setRunning] = useState(false);
  const [voiceReady, setVoiceReady] = useState<boolean | null>(null);
  const [voiceProblem, setVoiceProblem] = useState("");
  const [set, setSet] = useState({ look: "bold" as Look, voice: "ash", music: "auto", captions: true });
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const stop = useRef<AbortController | null>(null);
  const video = useMemo(() => items.filter((c) => VIDEO_FORMATS.includes(c.format) && c.status !== "published" && c.status !== "archived"), [items]);

  // Which attached files are videos (asked by id, so older files count too).
  const attached = useMemo(() => [...new Set(video.flatMap((c) => c.asset_ids))].sort().join(","), [video]);
  const check = useCallback(async () => {
    try {
      const ids = attached.split(",").filter(Boolean), found = new Set<string>();
      for (let i = 0; i < ids.length; i += 100) for (const a of await officeRest<{ id: string }[]>(`office_assets?id=in.(${ids.slice(i, i + 100).join(",")})&kind=eq.video&select=id`)) found.add(a.id);
      setVideoIds(found);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not check which ideas have videos."); }
  }, [attached]);
  useEffect(() => { void check(); }, [check]);
  useEffect(() => { api<{ configured: boolean; problem?: string }>("/api/office/studio/voice").then((r) => { setVoiceReady(r.configured); setVoiceProblem(r.problem || ""); if (!r.configured) setSet((s) => ({ ...s, voice: "" })); }, () => setVoiceReady(null)); }, []);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const todo = useMemo(() => videoIds ? video.filter((c) => !c.asset_ids.some((id) => videoIds.has(id)))
    .sort((a, b) => (a.scheduled_at || "9").localeCompare(b.scheduled_at || "9")) : [], [video, videoIds]);
  const shown = [...todo, ...video.filter((c) => results[c.id]?.state === "done" && !todo.includes(c))];
  const chosen = picked ?? new Set(todo.slice(0, FIRST_PICK).map((c) => c.id));
  const queue = todo.filter((c) => chosen.has(c.id));

  async function run(list: Content[]) {
    if (running || !list.length) return;
    const control = new AbortController();
    stop.current = control;
    setRunning(true); setError("");
    setPicked(new Set(list.map((c) => c.id)));
    setResults((r) => ({ ...r, ...Object.fromEntries(list.map((c) => [c.id, { state: "waiting" } as Result])) }));
    const put = (id: string, r: Result) => setResults((all) => ({ ...all, [id]: r }));
    // Keep a phone or laptop from sleeping mid-batch, where the browser allows it.
    const lock = await navigator.wakeLock?.request("screen").catch(() => null);
    for (const c of list) {
      if (control.signal.aborted) { put(c.id, { state: "failed", note: "Not started." }); continue; }
      put(c.id, { state: "working", step: { label: "Starting" } });
      try {
        const { asset, out, voiceProblem: silent } = await produce(c.id, set, businesses.find((b) => b.id === c.business_id)?.name || "", canvas.current!, (step) => put(c.id, { state: "working", step }), control.signal);
        const url = (await libraryLinks([asset.storage_path]).catch(() => ({} as Record<string, string>)))[asset.storage_path];
        put(c.id, { state: "done", url, note: `${Math.round(out.seconds)} seconds.${madeWith(out)}${silent ? ` Made without the voice: ${silent}` : ""}` });
        await onChanged();
      } catch (e) {
        put(c.id, { state: "failed", note: wasStopped(e) ? "Stopped." : e instanceof Error ? e.message : "Could not make this one." });
      }
    }
    void lock?.release().catch(() => undefined);
    setPicked(new Set());
    setRunning(false);
    await onChanged();
  }

  const failed = todo.filter((c) => results[c.id]?.state === "failed");
  const toggle = (id: string) => { const n = new Set(chosen); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); };
  return (
    <article className={`${styles.card} ${styles.addForm}`}>
      <div className={styles.cardHead}>
        <div>
          <h2>Videos to make {videoIds && <small className={styles.muted}>({todo.length})</small>}</h2>
          <p className={styles.muted}>Reel, Short and YouTube ideas without a video. For each one you pick, AI writes the script if there isn&apos;t one, plans the scenes, records the voice and makes the video. It lands in the Library, attached to its idea and marked Ready. Nothing is posted.</p>
        </div>
      </div>
      {error && <div className={styles.alert} role="alert">{error}</div>}
      <div className={styles.formGrid4}>
        <label className={styles.field}>Look<select disabled={running} value={set.look} onChange={(e) => setSet({ ...set, look: e.target.value as Look })}>{LOOKS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className={styles.field}>AI voice<select disabled={running || voiceReady === false} value={set.voice} onChange={(e) => setSet({ ...set, voice: e.target.value })}>{VOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className={styles.field}>Music<select disabled={running} value={set.music} onChange={(e) => setSet({ ...set, music: e.target.value })}><option value="auto">Match the video</option>{MUSIC.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className={styles.checkLine}><input type="checkbox" disabled={running} checked={set.captions} onChange={(e) => setSet({ ...set, captions: e.target.checked })} />Captions</label>
      </div>
      {voiceReady === false && <div className={styles.note} style={{ margin: "10px 0 0" }}>The voice is off, so videos will have captions and music. {voiceProblem}</div>}
      <div className={styles.rowActions} style={{ justifyContent: "flex-start", margin: "12px 0" }}>
        {running
          ? <button type="button" className="button button-secondary" onClick={() => stop.current?.abort()}>Stop</button>
          : <button type="button" className="button button-primary" disabled={!queue.length} onClick={() => void run(queue)}>Make {queue.length} video{queue.length === 1 ? "" : "s"}</button>}
        {!running && todo.length > 0 && <button type="button" className={styles.linkButton} onClick={() => setPicked(new Set(queue.length === todo.length ? [] : todo.map((c) => c.id)))}>{queue.length === todo.length ? "Clear" : `Select all ${todo.length}`}</button>}
        {!running && failed.length > 0 && <button type="button" className={styles.linkButton} onClick={() => void run(failed)}>Try the {failed.length} unfinished again</button>}
        {running && <small className={styles.muted}>Keep this page open until it finishes.</small>}
      </div>
      <div className={styles.queueLayout}>
        <ul className={styles.plainList}>
          {shown.map((c) => {
            const r = results[c.id], isDone = r?.state === "done";
            return (
              <li key={c.id} className={styles.ideaRow}>
                <input type="checkbox" disabled={running || isDone} checked={!isDone && chosen.has(c.id)} aria-label={`Make a video for ${c.title}`} onChange={() => toggle(c.id)} />
                <div>
                  <a href={`/office/studio/${c.id}`} target={running ? "_blank" : undefined} rel="noopener"><strong>{formatIcon(c.format)} {c.title}</strong></a>
                  <span className={styles.taskMeta}><BizTag business={businesses.find((b) => b.id === c.business_id)} /><small className={styles.muted}>{formatLabel(c.format)} · {STATUSES.find(([k]) => k === c.status)?.[1]}{c.scheduled_at ? ` · ${dayOf(c.scheduled_at)}` : ""}{c.draft?.script ? "" : " · no script yet"}</small></span>
                  {r?.state === "waiting" && <small className={styles.muted}>Waiting…</small>}
                  {r?.state === "working" && <small role="status">{r.step?.label}{r.step?.progress != null ? ` ${Math.round(r.step.progress * 100)}%` : "…"}</small>}
                  {r?.state === "failed" && <small className={styles.queueFailed}>{r.note}</small>}
                  {isDone && <small className={styles.queueDone}>Done. {r.note}</small>}
                  {isDone && r.url && <video className={styles.queueVideo} src={r.url} controls preload="metadata" playsInline />}
                </div>
              </li>
            );
          })}
          {!videoIds && !error && <li className={styles.muted}>Loading…</li>}
          {videoIds && !shown.length && <li className={styles.muted}>Every video idea has its video. Get more from AI ideas.</li>}
        </ul>
        <div className={styles.queuePreview} hidden={!running}><canvas ref={canvas} aria-label="The video being made" /></div>
      </div>
    </article>
  );
}
