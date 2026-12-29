"use client";

// The video desk for one piece: edit the storyboard scene by scene, preview it with sound, then make the file.
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "../../office.module.css";
import { api } from "../../../factory/connections/session";
import type { Asset, BrandKit } from "../types";
import { play, prepare, render, wasStopped } from "../video/engine";
import { aiStoryboard, madeWith, saveSpec, saveVideo } from "../video/produce";
import { blankIn, completeSpec, DEFAULT_COLORS, LOOKS, MAX_SCENES, MUSIC, scenesFromDraft, SHAPES, VOICES, type Look, type ReelSpec, type Scene, type SceneKind, type Shape, type StudioContent } from "../video/spec";

export default function ReelMaker({ content, assets, kit, businessName, saveDraft, onSaved }: {
  content: StudioContent; assets: Asset[]; kit: BrandKit | null; businessName: string; saveDraft: () => Promise<void>; onSaved: (msg: string) => Promise<void>;
}) {
  const [spec, setSpec] = useState<ReelSpec>(() => completeSpec(content));
  const [busy, setBusy] = useState<"" | "ai" | "preview" | "make" | "save">("");
  const [step, setStep] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [dirty, setDirty] = useState(false);
  const [voiceReady, setVoiceReady] = useState<boolean | null>(null);
  const [voiceProblem, setVoiceProblem] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  // The brand kit arrives a moment after the piece; use its colors unless this video has its own.
  const ownColors = Boolean(content.reel?.colors?.length);
  useEffect(() => { if (!ownColors && kit?.colors?.length) setSpec((s) => ({ ...s, colors: kit.colors })); }, [kit, ownColors]);
  useEffect(() => { api<{ configured: boolean; problem?: string }>("/api/office/studio/voice").then((r) => { setVoiceReady(r.configured); setVoiceProblem(r.problem || ""); if (!r.configured) setSpec((s) => ({ ...s, voice: "" })); }, () => undefined); }, []);

  // Until a storyboard is saved or edited, the scenes follow the script.
  const { draft, reel } = content;
  useEffect(() => { if (!dirty && !reel?.scenes?.length && !reel?.template) setSpec((s) => (s.scenes?.some((x) => x.icon || x.asset_id) ? s : { ...s, scenes: scenesFromDraft(draft, content.title), end: draft.cta || s.end })); }, [draft, reel, content.title, dirty]);

  const set = (p: Partial<ReelSpec>) => { setSpec((s) => ({ ...s, ...p })); setDirty(true); setNote(""); };
  const scenes = spec.scenes || [];
  const setScene = (i: number, p: Partial<Scene>) => set({ scenes: scenes.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  const move = (i: number, by: number) => { const n = [...scenes]; [n[i], n[i + by]] = [n[i + by], n[i]]; set({ scenes: n }); };
  const [w, h] = SHAPES[spec.shape || "vertical"];
  const footage = useMemo(() => assets.filter((a) => (a.kind === "image" || a.kind === "video") && !a.tags?.some((t) => t === "cover" || t === "reel")), [assets]);
  const audio = assets.filter((a) => a.kind === "audio");
  const fail = (e: unknown, what: string) => { if (!wasStopped(e)) setError(e instanceof Error ? e.message : what); };

  async function direct() {
    if ((content.reel?.scenes?.length || dirty) && !window.confirm("Replace the scenes below with a new AI storyboard?")) return;
    setBusy("ai"); setError(""); setNote("");
    try {
      await saveDraft();
      const next = await aiStoryboard(content.id, spec, false);
      setSpec(next); setDirty(false);
      await saveSpec(content.id, next).catch(() => setDirty(true));
      setNote("Storyboard ready. Edit any scene, then preview it.");
    } catch (e) { fail(e, "Could not plan the scenes."); }
    finally { setBusy(""); }
  }
  async function keep() {
    setBusy("save"); setError("");
    try { await saveSpec(content.id, spec); setDirty(false); setNote("Storyboard saved."); }
    catch (e) { fail(e, "Could not save the storyboard."); }
    finally { setBusy(""); }
  }
  async function go(what: "preview" | "make") {
    const blank = what === "make" && blankIn(spec);
    if (blank) return setError(`Fill in this blank first: ${blank}`);
    const control = new AbortController();
    const sound = what === "preview" ? new AudioContext() : null;
    void sound?.resume();
    stop.current = control;
    setBusy(what); setError(""); setNote(""); setProgress(0);
    try {
      let now = spec;
      // Only a title so far (no script, nothing edited): plan real scenes instead of showing one screen.
      if (!dirty && !content.reel?.scenes?.length && scenes.length < 2 && !scenes[0]?.asset_id) {
        setStep("Planning the scenes with AI (about a minute)");
        await saveDraft();
        now = await aiStoryboard(content.id, spec, false);
        setSpec(now);
        await saveSpec(content.id, now).catch(() => setDirty(true));
        if (control.signal.aborted) return;
      }
      const p = await prepare({ spec: now, assets, kit, businessName }, setStep, control.signal);
      try {
        setStep(what === "make" ? "Making the video" : "Playing");
        if (what === "preview") await play(p, canvas.current!, sound!, setProgress, control.signal);
        else {
          const out = await render(p, canvas.current!, setProgress, control.signal);
          setStep("Saving to the Library");
          const a = await saveVideo(content, out, now);
          setDirty(false);
          await onSaved(`Saved ${a.file_name} (${Math.round(out.seconds)} seconds, ${(out.video.size / 1048576).toFixed(1)} MB) to the Library and attached it.${madeWith(out)}`);
          setNote("Done. The video is under Media above, ready to publish.");
        }
        if (p.voiceProblem) setError(`${what === "make" ? "Made" : "Played"} without the voice. ${p.voiceProblem}`);
      } finally { p.close(); }
    } catch (e) { fail(e, "Could not make the video."); }
    finally { if (sound && sound.state !== "closed") void sound.close(); setBusy(""); setStep(""); }
  }
  const locked = busy !== "";

  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <div><h2>Make the video</h2><small className={styles.muted}>Built from your brand kit and these scenes. Add photos or clips from the Library, or let the text and icons carry it.</small></div>
        <div className={styles.rowActions}>
          <button type="button" className="button button-secondary" disabled={locked} onClick={() => void direct()}>{busy === "ai" ? "Planning…" : "Storyboard with AI"}</button>
          <button type="button" className="button button-secondary" disabled={locked || !dirty} onClick={() => void keep()}>{busy === "save" ? "Saving…" : "Save storyboard"}</button>
        </div>
      </div>
      <div className={styles.reelLayout}>
        <fieldset className={styles.sceneForm} disabled={locked}>
          <div className={styles.formGrid}>
            <label className={styles.field}>Shape
              <select value={spec.shape} onChange={(e) => set({ shape: e.target.value as Shape })}>
                <option value="vertical">Vertical 9:16 (Reels, Shorts)</option><option value="wide">Wide 16:9 (YouTube)</option><option value="square">Square 1:1 (feed)</option>
              </select>
            </label>
            <label className={styles.field}>Look<select value={spec.look} onChange={(e) => set({ look: e.target.value as Look })}>{LOOKS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className={styles.field}>AI voice
              <select value={spec.voice || ""} disabled={voiceReady === false} onChange={(e) => set({ voice: e.target.value })}>{VOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              {voiceReady === false && <small className={styles.muted}>{voiceProblem}</small>}
            </label>
            <label className={styles.field}>Music
              <select value={spec.music || ""} onChange={(e) => set({ music: e.target.value })}>
                {MUSIC.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                {audio.map((a) => <option key={a.id} value={a.id}>{a.file_name}</option>)}
              </select>
            </label>
            {spec.music && <label className={styles.field}>Music volume<input type="range" min={0} max={1} step={0.05} value={spec.music_volume ?? 0.35} onChange={(e) => set({ music_volume: Number(e.target.value) })} /></label>}
            <div className={styles.field}>Colors
              <span className={styles.rowActions} style={{ justifyContent: "flex-start" }}>
                {[0, 1].map((i) => <input key={i} type="color" className={styles.colorSwatch} value={spec.colors?.[i] || DEFAULT_COLORS[i]} aria-label={`Color ${i + 1}`} onChange={(e) => { const c = [0, 1].map((k) => spec.colors?.[k] || DEFAULT_COLORS[k]); c[i] = e.target.value; set({ colors: c }); }} />)}
              </span>
            </div>
            <label className={styles.checkLine}><input type="checkbox" checked={spec.captions !== false} onChange={(e) => set({ captions: e.target.checked })} />Captions of what is said</label>
          </div>

          <ol className={styles.sceneList}>
            {scenes.map((s, i) => {
              const media = assets.find((a) => a.id === s.asset_id);
              return (
                <li key={i} className={styles.sceneCard}>
                  <div className={styles.sceneHead}>
                    <strong>Scene {i + 1}</strong>
                    <select value={s.kind} aria-label={`Scene ${i + 1} type`} onChange={(e) => setScene(i, { kind: e.target.value as SceneKind })}><option value="title">Title</option><option value="text">Text</option><option value="list">List</option></select>
                    <span className={styles.dealMove} style={{ marginLeft: "auto" }}>
                      <button type="button" disabled={i === 0} aria-label={`Move scene ${i + 1} up`} onClick={() => move(i, -1)}>↑</button>
                      <button type="button" disabled={i === scenes.length - 1} aria-label={`Move scene ${i + 1} down`} onClick={() => move(i, 1)}>↓</button>
                      <button type="button" aria-label={`Remove scene ${i + 1}`} onClick={() => set({ scenes: scenes.filter((_, k) => k !== i) })}>✕</button>
                    </span>
                  </div>
                  <div className={styles.formGrid}>
                    <label className={styles.field}>{s.kind === "list" ? "Heading" : "On screen"}<textarea rows={2} value={s.text} onChange={(e) => setScene(i, { text: e.target.value })} /></label>
                    <label className={styles.field}>Said aloud<textarea rows={2} value={s.say} onChange={(e) => setScene(i, { say: e.target.value })} /></label>
                    {s.kind === "list" && <label className={styles.field}>List items (one per line, up to 5)<textarea rows={3} value={(s.items || []).join("\n")} onChange={(e) => setScene(i, { items: e.target.value.split("\n") })} /></label>}
                    <label className={styles.field}>Photo or clip
                      <select value={s.asset_id || ""} onChange={(e) => setScene(i, { asset_id: e.target.value || null, sound: false })}>
                        <option value="">{footage.length ? "None" : "None (upload some under Media)"}</option>
                        {media && !footage.includes(media) && <option value={media.id}>{media.file_name}</option>}
                        {footage.map((a) => <option key={a.id} value={a.id}>{a.kind === "video" ? "🎞️ " : ""}{a.file_name}</option>)}
                      </select>
                    </label>
                    {media?.kind === "video" && <label className={styles.checkLine}><input type="checkbox" checked={!!s.sound} onChange={(e) => setScene(i, { sound: e.target.checked })} />Play the whole clip with its own sound</label>}
                    {!media && s.kind !== "list" && <label className={styles.field}>Icon (an emoji)<input value={s.icon || ""} maxLength={16} onChange={(e) => setScene(i, { icon: e.target.value })} /></label>}
                    {!s.sound && <label className={styles.field}>Seconds (empty = automatic)<input type="number" min={1} max={60} step={0.5} value={s.seconds ?? ""} onChange={(e) => setScene(i, { seconds: e.target.value ? Math.min(60, Math.max(0, Number(e.target.value))) : null })} /></label>}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className={styles.rowActions} style={{ justifyContent: "flex-start" }}>
            <button type="button" className={styles.linkButton} disabled={scenes.length >= MAX_SCENES} onClick={() => set({ scenes: [...scenes, { kind: "text", text: "", say: "" }] })}>+ Add a scene</button>
            <button type="button" className={styles.linkButton} onClick={() => { if (window.confirm("Replace the scenes with the script, one sentence each?")) set({ scenes: scenesFromDraft(content.draft, content.title) }); }}>Fill from the script</button>
          </div>
          <label className={styles.field}>End card<input value={spec.end || ""} onChange={(e) => set({ end: e.target.value })} placeholder={`e.g. ${businessName}: link in bio`} /></label>
        </fieldset>
        <div className={styles.reelSide}>
          <div className={styles.reelStage} style={{ aspectRatio: `${w} / ${h}` }}><canvas ref={canvas} width={w} height={h} aria-label="Video preview" /></div>
          {(busy === "preview" || busy === "make") && <><progress value={progress} max={1} /><small className={styles.muted} role="status">{step}{busy === "make" && progress > 0 && progress < 1 ? ` ${Math.round(progress * 100)}%` : ""}</small></>}
          {error && <div className={styles.alert} role="alert">{error}</div>}
          {note && <div className={styles.note} role="status" style={{ marginBottom: 0 }}>{note}</div>}
          <div className={styles.rowActions} style={{ justifyContent: "center" }}>
            {busy === "preview" || busy === "make"
              ? <button type="button" className="button button-secondary" onClick={() => stop.current?.abort()}>Stop</button>
              : <><button type="button" className="button button-secondary" disabled={locked} onClick={() => void go("preview")}>Preview</button><button type="button" className="button button-primary" disabled={locked} onClick={() => void go("make")}>Make video</button></>}
          </div>
        </div>
      </div>
    </article>
  );
}
