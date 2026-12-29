// Turns a storyboard into a finished video in the browser. Frames are drawn on a canvas and encoded directly
// (WebCodecs through Mediabunny), not screen-recorded, so it can run faster than real time and never drops frames.
// Saves MP4 (H.264 + AAC) wherever the browser can encode it, otherwise WebM.
import { factoryToken } from "../../../factory/connections/session";
import { libraryLinks, type Asset, type BrandKit } from "../types";
import { isBuiltIn, musicLoop } from "./music";
import { DEFAULT_COLORS, SHAPES, spoken, type ReelSpec, type Scene } from "./spec";

const FPS = 30;
const RATE = 48000;
const END_SECONDS = 3;
const MAX_SECONDS = 600;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

type Media = Awaited<ReturnType<typeof openClip>> | { image: ImageBitmap };
type Seg = { scene: Scene | null; start: number; dur: number; media?: Media; captions: { text: string; from: number; to: number }[] };
export type Prepared = { segs: Seg[]; total: number; audio: AudioBuffer | null; logo?: ImageBitmap; spec: ReelSpec; businessName: string; disclaimers: string; voiceProblem?: string; close: () => void };
export type Source = { spec: ReelSpec; assets: Asset[]; kit: BrandKit | null; businessName: string };

const stopIf = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException("Stopped.", "AbortError"); };
/** Fail with a reason instead of waiting forever, and give up at once when stopped. */
function within<T>(work: Promise<T>, seconds: number, what: string, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((ok, bad) => {
    const onStop = () => end(() => bad(new DOMException("Stopped.", "AbortError")));
    const timer = setTimeout(() => end(() => bad(new Error(what))), seconds * 1000);
    const end = (f: () => void) => { clearTimeout(timer); signal?.removeEventListener("abort", onStop); f(); };
    if (signal?.aborted) return onStop();
    signal?.addEventListener("abort", onStop);
    work.then((v) => end(() => ok(v)), (e) => end(() => bad(e)));
  });
}
export const wasStopped = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

// ---- voice ---------------------------------------------------------------------------------------

/** Recorded lines, kept for this visit so a preview, a retry or a small edit doesn't pay for them again. */
const recorded = new Map<string, Promise<AudioBuffer>>();
const decode = (data: ArrayBuffer) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(data);

export function speak(text: string, voice: string): Promise<AudioBuffer> {
  const key = `${voice}|${text}`;
  let p = recorded.get(key);
  if (!p) {
    p = (async () => {
      const token = await factoryToken();
      const r = await fetch("/api/office/studio/voice", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ text, voice }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || "The voice could not be recorded.");
      return decode(await r.arrayBuffer());
    })();
    recorded.set(key, p);
    p.catch(() => recorded.delete(key));
  }
  return p;
}

// ---- media ---------------------------------------------------------------------------------------

async function openClip(blob: Blob, w: number, h: number, name: string) {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  if (!track || !(await track.canDecode())) { input.dispose(); throw new Error(`This browser can't read the clip "${name}". Try an MP4 (H.264) version.`); }
  const first = await track.getFirstTimestamp();
  const duration = (await track.computeDuration()) - first;
  const sink = new CanvasSink(track, { width: w, height: h, fit: "cover" });
  type Frames = ReturnType<typeof sink.canvases>;
  let frames: Frames | null = null, current: HTMLCanvasElement | OffscreenCanvas | null = null, next: Awaited<ReturnType<Frames["next"]>>["value"] | null = null, last = Infinity;
  /** The frame at `t` seconds, looping when the scene outlasts the clip. Quick when called in order. */
  const at = async (t: number) => {
    const local = duration > 0 ? t % duration : 0;
    if (local < last || !frames) { void frames?.return(); frames = sink.canvases(first); next = (await frames.next()).value || null; }
    last = local;
    while (next && next.timestamp - first <= local + 0.001) { current = next.canvas; next = (await frames.next()).value || null; }
    return current;
  };
  return { at, duration, blob, close: () => { void frames?.return(); input.dispose(); } };
}

/** Phone photos can be 12+ megapixels; shrink them once instead of on every frame. */
async function photo(blob: Blob, max: number) {
  const full = await createImageBitmap(blob), k = max / Math.max(full.width, full.height);
  if (k >= 1) return full;
  const small = await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" }).catch(() => null);
  if (!small) return full;
  full.close();
  return small;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const onScreen = (s: Scene) => [s.text, ...(s.items || [])].filter(Boolean).join(" ");
const same = (a: string, b: string) => a.toLowerCase().replace(/\W+/g, "") === b.toLowerCase().replace(/\W+/g, "");

/** Short caption phrases spread over the scene in step with how long each takes to say. */
function captionsFor(say: string, from: number, to: number) {
  const chunks: string[] = [];
  let line = "";
  for (const w of say.split(/\s+/).filter(Boolean)) {
    line = line ? `${line} ${w}` : w;
    if (line.length > 26 || /[.!?,;:]$/.test(w) && line.length > 12) { chunks.push(line); line = ""; }
  }
  if (line) chunks.push(line);
  const all = chunks.reduce((n, c) => n + c.length + 4, 0);
  let t = from;
  return chunks.map((text) => { const start = t; t += ((to - from) * (text.length + 4)) / all; return { text, from: start, to: t }; });
}

/** Load the photos, clips and logo, record the voice, time the scenes and mix the sound. */
export async function prepare({ spec, assets, kit, businessName }: Source, onStep?: (s: string) => void, signal?: AbortSignal): Promise<Prepared> {
  const [w, h] = SHAPES[spec.shape || "vertical"];
  const scenes = (spec.scenes || []).filter((s) => onScreen(s).trim() || s.asset_id);
  if (!scenes.length) throw new Error("Add at least one scene.");
  const track = !isBuiltIn(spec.music) && spec.music ? assets.find((a) => a.id === spec.music) : undefined;
  const find = (id?: string | null) => assets.find((a) => a.id === id);
  const logoAsset = find(kit?.logo_asset_id);
  const used = scenes.map((s) => find(s.asset_id));
  const links = await libraryLinks([...new Set([logoAsset, track, ...used].flatMap((a) => (a ? [a.storage_path] : [])))]);
  const load = async (a: Asset) => {
    const r = links[a.storage_path] ? await fetch(links[a.storage_path], { signal }) : null;
    if (!r?.ok) throw new Error(`Could not load ${a.file_name} from the Library.`);
    return r.blob();
  };

  const opened: { close: () => void }[] = [];
  const close = () => opened.forEach((o) => o.close());
  try {
    onStep?.("Loading photos and clips");
    const logo = logoAsset ? await load(logoAsset).then((b) => createImageBitmap(b)).catch(() => undefined) : undefined;
    const media: (Media | undefined)[] = [];
    for (const a of used) {
      stopIf(signal);
      if (!a) { media.push(undefined); continue; }
      onStep?.(`Loading ${a.file_name}`);
      const blob = await within(load(a), 90, `${a.file_name} took too long to load. Check your connection, or use a smaller file.`, signal);
      const stuck = `This browser got stuck opening ${a.file_name}. Try a different file for that scene.`;
      if (a.kind === "video") { const c = await within(openClip(blob, w, h, a.file_name), 30, stuck, signal); opened.push(c); media.push(c); }
      else media.push({ image: await within(photo(blob, Math.max(w, h) * 1.3), 30, stuck, signal) });
    }

    const voice = spec.voice || "";
    let voiceProblem: string | undefined;
    const lines: (AudioBuffer | null)[] = scenes.map(() => null);
    if (voice) {
      const todo = scenes.map((s, i) => [i, s.sound ? "" : spoken(s.say)] as const).filter(([, t]) => t);
      let done = 0;
      const next = todo.values();
      await Promise.all([0, 1, 2].map(async () => {
        for (const [i, text] of next) {
          stopIf(signal);
          if (voiceProblem) return;
          onStep?.(`Recording the voice (${done + 1} of ${todo.length})`);
          try { lines[i] = await speak(text, voice).catch(() => speak(text, voice)); done++; } // one retry for a hiccup
          catch (e) { voiceProblem = e instanceof Error ? e.message : "The voice could not be recorded."; }
        }
      }));
      // A video that is only partly spoken is worse than one with captions and music, so it is all or nothing.
      if (voiceProblem) lines.fill(null);
    }
    stopIf(signal);

    onStep?.("Mixing the sound");
    const segs: Seg[] = [];
    const sounds: { buffer: AudioBuffer; at: number; dur: number; voice: boolean }[] = [];
    let t = 0;
    for (const [i, scene] of scenes.entries()) {
      const m = media[i], clip = m && "at" in m ? m : null, say = spoken(scene.say);
      const showCaptions = spec.captions !== false && say && !same(say, onScreen(scene));
      const ownSound = Boolean(clip && scene.sound);
      const reading = Math.max(2.5, 1.2 + Math.max(words(onScreen(scene)), showCaptions ? words(say) : 0) / 2.7);
      const spokenFor = lines[i] ? lines[i]!.duration + 0.55 : 0;
      // A fixed length never cuts the voice off.
      const dur = ownSound ? clip!.duration : Math.max(scene.seconds || (spokenFor ? Math.max(1.8, spokenFor) : reading), spokenFor);
      if (lines[i]) sounds.push({ buffer: lines[i]!, at: t + 0.2, dur: lines[i]!.duration, voice: true });
      if (ownSound) {
        const b = await clip!.blob.arrayBuffer().then(decode).catch(() => null); // a silent clip has nothing to decode
        if (b) sounds.push({ buffer: b, at: t, dur, voice: true });
      }
      const from = ownSound ? 0 : 0.2, to = lines[i] ? 0.2 + lines[i]!.duration : dur - 0.2;
      segs.push({ scene, start: t, dur, media: m, captions: showCaptions ? captionsFor(say, from, to) : [] });
      t += dur;
    }
    segs.push({ scene: null, start: t, dur: END_SECONDS, captions: [] });
    const total = t + END_SECONDS;
    if (total > MAX_SECONDS) throw new Error("That comes to over 10 minutes. Use fewer scenes or shorter clips.");

    let audio: AudioBuffer | null = null;
    const bed = isBuiltIn(spec.music) ? musicLoop(spec.music, RATE) : track ? await load(track).then((b) => b.arrayBuffer()).then(decode) : null;
    if (bed || sounds.length) {
      const ctx = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE);
      if (bed) {
        const src = ctx.createBufferSource(), gain = ctx.createGain();
        const full = Math.min(Math.max(spec.music_volume ?? 0.35, 0), 1), low = full * 0.35;
        src.buffer = bed; src.loop = true;
        gain.gain.setValueAtTime(full, 0);
        // Duck under the voice. Gaps shorter than a second stay low so the music doesn't pump.
        const spans = sounds.filter((s) => s.voice).reduce<[number, number][]>((all, s) => {
          const prev = all[all.length - 1];
          if (prev && s.at - prev[1] < 1) prev[1] = s.at + s.dur; else all.push([s.at, s.at + s.dur]);
          return all;
        }, []);
        for (const [a, b] of spans) {
          gain.gain.setTargetAtTime(low, Math.max(0, a - 0.15), 0.08);
          gain.gain.setTargetAtTime(full, b, 0.25);
        }
        const out = ctx.createGain();
        out.gain.setValueAtTime(1, Math.max(0, total - 1.8));
        out.gain.linearRampToValueAtTime(0, total);
        src.connect(gain).connect(out).connect(ctx.destination);
        src.start();
      }
      for (const s of sounds) {
        const src = ctx.createBufferSource();
        src.buffer = s.buffer; src.connect(ctx.destination); src.start(s.at, 0, s.dur);
      }
      audio = await within(ctx.startRendering(), 60, "The sound could not be mixed. Try again with music set to None.", signal);
    }
    return { segs, total, audio, logo, spec, businessName, disclaimers: kit?.disclaimers || "", voiceProblem, close };
  } catch (e) { close(); throw e; }
}

// ---- drawing -------------------------------------------------------------------------------------

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => { const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "1D4ED8", 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (c: Rgb, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Rgb;
const luminance = (c: Rgb) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Push a color toward black or white until text on it (or in it) is easy to read. */
function shade(c: Rgb, ok: (l: number) => boolean, toward: Rgb) { let out = c; for (let i = 1; i <= 20 && !ok(luminance(out)); i++) out = mix(c, toward, i / 20); return out; }
const BLACK: Rgb = [0, 0, 0], WHITE: Rgb = [255, 255, 255];

function palette(spec: ReelSpec) {
  const a = rgb(spec.colors?.[0] || DEFAULT_COLORS[0]), b = rgb(spec.colors?.[1] || spec.colors?.[0] || DEFAULT_COLORS[1]);
  const deep = (l: number) => l < 0.17, pale = (l: number) => l > 0.4;
  if (spec.look === "light") { const accent = shade(a, deep, BLACK); return { from: mix(WHITE, a, 0.04), to: mix(WHITE, a, 0.16), glow: accent, glowA: 0.13, ink: "#0f172a", accent: css(accent), dark: false }; }
  if (spec.look === "dark") return { from: mix([11, 15, 26], a, 0.08), to: [7, 9, 16] as Rgb, glow: a, glowA: 0.4, ink: "#fff", accent: css(shade(a, pale, WHITE)), dark: true };
  return { from: shade(a, deep, BLACK), to: shade(b, deep, BLACK), glow: WHITE, glowA: 0.1, ink: "#fff", accent: css(shade(mix(a, WHITE, 0.6), pale, WHITE)), dark: true };
}

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${w}` : w;
      if (line && ctx.measureText(next).width > maxW) { out.push(line); line = w; } else line = next;
    }
    if (line) out.push(line);
  }
  return out;
}

/** Draw the frame at `time`. Await it: clip frames are decoded as they are needed. */
export async function drawFrame(ctx: CanvasRenderingContext2D, p: Prepared, time: number) {
  const { width: w, height: h } = ctx.canvas;
  const seg = p.segs.find((s) => time < s.start + s.dur) || p.segs[p.segs.length - 1];
  const local = time - seg.start, { scene, media } = seg;
  const frame = media ? ("at" in media ? await media.at(local) : media.image) : null;
  const unit = Math.min(w, h) / 1080, tall = h > w * 1.2, look = palette(p.spec);
  // Apps cover the bottom of a vertical video with their own buttons, so words stay above that.
  const captionY = h * (tall ? 0.72 : 0.86), maxW = w * (tall ? 0.84 : 0.78);

  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  const g = ctx.createLinearGradient(0, 0, w * 0.5, h);
  g.addColorStop(0, css(look.from)); g.addColorStop(1, css(look.to));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (const [k, x, y, r] of [[0, 0.2, 0.18, 0.75], [1, 0.85, 0.8, 0.6]]) {
    const cx = w * (x + 0.08 * Math.sin(time * 0.35 + k * 2)), cy = h * (y + 0.05 * Math.cos(time * 0.3 + k)), rad = Math.max(w, h) * r;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    glow.addColorStop(0, css(look.glow, look.glowA)); glow.addColorStop(1, css(look.glow, 0));
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  }

  // The very first frame is what feeds and players show before playing, so it starts fully drawn.
  const opening = seg === p.segs[0];
  let ink = look.ink, accent = look.accent;
  const leave = Math.min(1, Math.max(0, (seg.dur - local) / 0.22));
  if (frame) {
    const fw = frame.width, fh = frame.height;
    // Photos drift slowly; alternate scenes zoom in and out.
    const drift = media && "image" in media ? local / seg.dur : 0, zoomIn = p.segs.indexOf(seg) % 2 === 0;
    const s = Math.max(w / fw, h / fh) * (media && "image" in media ? 1.02 + 0.1 * (zoomIn ? drift : 1 - drift) : 1);
    ctx.globalAlpha = opening ? 1 : ease(local / 0.35);
    ctx.drawImage(frame, (w - fw * s) / 2, (h - fh * s) / 2, fw * s, fh * s);
    if (scene && onScreen(scene) || seg.captions.length) {
      const dim = ctx.createLinearGradient(0, 0, 0, h);
      dim.addColorStop(0, "rgba(0,0,0,.35)"); dim.addColorStop(0.35, "rgba(0,0,0,.2)"); dim.addColorStop(1, "rgba(0,0,0,.72)");
      ctx.fillStyle = dim; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
    ink = "#fff";
    if (!look.dark) accent = "#fff";
  }

  const font = (size: number, weight: number) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  /** Wrap and shrink text until it fits the box, then draw it centered on `y`, line by line. Returns its height. */
  const block = (text: string, y: number, size: number, boxH: number, o: { weight?: number; delay?: number; color?: string; still?: boolean } = {}) => {
    let px = size * unit, rows: string[];
    for (;;) {
      font(px, o.weight || 800); rows = wrap(ctx, text, maxW);
      if (px <= 18 * unit || (rows.length * px * 1.16 <= boxH && rows.every((r) => ctx.measureText(r).width <= maxW))) break;
      px *= 0.94;
    }
    const lh = px * 1.16, top = y - ((rows.length - 1) * lh) / 2;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = o.color || ink;
    if (frame) { ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 18 * unit; }
    rows.forEach((r, i) => {
      const v = o.still || opening ? 1 : ease((local - (o.delay || 0) - i * 0.09) / 0.45);
      ctx.globalAlpha = v * leave;
      ctx.fillText(r, w / 2, top + i * lh + (1 - v) * 46 * unit);
    });
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    return rows.length * lh;
  };
  const picture = (img: ImageBitmap, size: number, y: number, alpha: number) => {
    const s = (size * unit) / Math.max(img.width, img.height), iw = img.width * s, ih = img.height * s;
    ctx.globalAlpha = alpha; ctx.drawImage(img, w / 2 - iw / 2, y - ih / 2, iw, ih); ctx.globalAlpha = 1;
  };

  if (!scene) {
    if (p.logo) picture(p.logo, 260, h * 0.3, ease(local / 0.5));
    const cta = p.spec.end || p.businessName;
    block(cta, h * (p.logo ? 0.52 : 0.44), 84, h * 0.24, { delay: 0.1 });
    if (cta !== p.businessName) block(p.businessName, h * 0.69, 42, h * 0.06, { weight: 600, delay: 0.3, color: accent });
    if (p.disclaimers) block(p.disclaimers, h * (tall ? 0.79 : 0.9), 25, h * 0.12, { weight: 500, still: true });
  } else {
    if (p.logo) picture(p.logo, tall ? 120 : 84, h * (tall ? 0.1 : 0.09), 0.95);
    const items = scene.kind === "list" ? (scene.items || []).filter(Boolean).slice(0, 5) : [];
    // The band between the logo and the captions.
    const top = h * (tall ? 0.17 : 0.17), bottom = captionY - h * (tall ? 0.09 : 0.08), mid = (top + bottom) / 2, room = bottom - top;
    if (items.length) {
      const rowH = Math.min((room * 0.68) / items.length, 170 * unit);
      const listTop = mid - (rowH * items.length) / 2 + room * 0.14;
      if (scene.text) block(scene.text, (top + listTop) / 2, 72, Math.max(60 * unit, listTop - top - 30 * unit));
      const boxW = maxW, left = (w - boxW) / 2, pad = 34 * unit;
      items.forEach((item, i) => {
        // With a voice, items arrive across the first two thirds of the scene.
        const v = ease((local - 0.35 - i * Math.min(0.9, (seg.dur * 0.6) / items.length)) / 0.4);
        if (v <= 0) return;
        const y = listTop + i * rowH, bh = rowH - 18 * unit;
        ctx.globalAlpha = v * leave;
        ctx.fillStyle = frame ? "rgba(0,0,0,.55)" : look.dark ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.85)";
        ctx.beginPath(); ctx.roundRect(left + (1 - v) * 60 * unit, y, boxW, bh, 22 * unit); ctx.fill();
        ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(left + (1 - v) * 60 * unit, y, 12 * unit, bh, 6 * unit); ctx.fill();
        let px = 50 * unit, rows: string[];
        for (;;) { font(px, 700); rows = wrap(ctx, item, boxW - pad * 2); if (px <= 18 * unit || rows.length * px * 1.15 <= bh - 14 * unit) break; px *= 0.94; }
        ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        rows.forEach((r, k) => ctx.fillText(r, left + pad + (1 - v) * 60 * unit, y + bh / 2 + (k - (rows.length - 1) / 2) * px * 1.15));
        ctx.globalAlpha = 1;
      });
    } else if (scene.text) {
      const icon = !frame && scene.icon ? scene.icon : "";
      const size = scene.kind === "title" ? 108 : 86;
      const y = icon ? mid + room * 0.14 : frame ? mid + room * 0.18 : mid;
      const used = block(scene.text, y, size, room * (icon ? 0.6 : 0.8), { delay: 0.05 });
      if (icon) {
        const v = opening ? 1 : ease(local / 0.5), px = Math.min(190 * unit, room * 0.3) * (0.7 + 0.3 * v);
        ctx.globalAlpha = v * leave; ctx.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = ink;
        ctx.fillText(icon, w / 2, y - used / 2 - px * 0.72 + Math.sin(time * 1.8) * 8 * unit); ctx.globalAlpha = 1;
      }
    }
    const cap = seg.captions.find((c) => local >= c.from && local < c.to);
    if (cap) {
      font(50 * unit, 700);
      const rows = wrap(ctx, cap.text, maxW - 60 * unit), lh = 60 * unit;
      const bw = Math.max(...rows.map((r) => ctx.measureText(r).width)) + 56 * unit, bh = rows.length * lh + 26 * unit;
      ctx.fillStyle = "rgba(8,12,22,.8)"; ctx.beginPath(); ctx.roundRect(w / 2 - bw / 2, captionY - bh / 2, bw, bh, 18 * unit); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      rows.forEach((r, i) => ctx.fillText(r, w / 2, captionY + (i - (rows.length - 1) / 2) * lh));
    }
  }
  ctx.fillStyle = frame ? "rgba(255,255,255,.9)" : accent;
  ctx.fillRect(0, h - 10 * unit, (w * time) / p.total, 10 * unit);
}

// ---- output --------------------------------------------------------------------------------------

export type Rendered = { video: Blob; cover: Blob | null; ext: "mp4" | "webm"; seconds: number };

class Stalled extends Error {}
const STALL = "The video encoder on this device stopped responding. Close other tabs and try again, or use Chrome or Edge on a computer.";

/** Encode the whole video. If the device's own encoder hangs or fails, try once more with the browser's software one. */
export async function render(p: Prepared, canvas: HTMLCanvasElement, onProgress: (x: number) => void, signal?: AbortSignal): Promise<Rendered> {
  try { return await encode(p, canvas, onProgress, signal, "no-preference"); }
  catch (e) {
    if (wasStopped(e) || !(e instanceof Stalled || (e instanceof DOMException && /Encod|Operation/.test(e.name)))) throw e;
    try { return await encode(p, canvas, onProgress, signal, "prefer-software"); }
    catch (again) { throw wasStopped(again) ? again : new Error(STALL); }
  }
}

/** `canvas` is drawn on as it goes, so it doubles as the progress picture. */
async function encode(p: Prepared, canvas: HTMLCanvasElement, onProgress: (x: number) => void, signal: AbortSignal | undefined, hardwareAcceleration: "no-preference" | "prefer-software"): Promise<Rendered> {
  if (typeof VideoEncoder === "undefined") throw new Error("This browser can't make videos. Use an up-to-date Chrome, Edge or Safari.");
  const mb = await import("mediabunny");
  const [width, height] = SHAPES[p.spec.shape || "vertical"];
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  // The Library takes files up to 50 MB.
  const bitrate = Math.min(7_000_000, Math.floor((42 * 1024 * 1024 * 8) / p.total) - 128_000);
  const mp4 = await mb.canEncodeVideo("avc", { width, height, bitrate, hardwareAcceleration });
  const codec = mp4 ? "avc" : await mb.getFirstEncodableVideoCodec(["vp9", "vp8"], { width, height, bitrate });
  if (!codec) throw new Error("This browser can't make videos. Use an up-to-date Chrome, Edge or Safari.");
  if (mp4 && p.audio && !(await mb.canEncodeAudio("aac"))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();

  const target = new mb.BufferTarget();
  const output = new mb.Output({ format: mp4 ? new mb.Mp4OutputFormat({ fastStart: "in-memory" }) : new mb.WebMOutputFormat(), target });
  const video = new mb.CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2, hardwareAcceleration });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = p.audio ? new mb.AudioBufferSource({ codec: mp4 ? "aac" : "opus", bitrate: 128_000 }) : null;
  if (audio) output.addAudioTrack(audio);
  const step = <T,>(work: Promise<T>, seconds: number) => within(work, seconds, STALL, signal).catch((e) => { throw e instanceof Error && e.message === STALL ? new Stalled(STALL) : e; });
  try {
    await step(output.start(), 20);
    let cover: Blob | null = null;
    const frames = Math.round(p.total * FPS), coverAt = Math.floor(Math.min(1.4, p.segs[0].dur * 0.7) * FPS);
    await Promise.all([
      audio ? step(audio.add(p.audio!), 120).then(() => audio.close()) : null,
      (async () => {
        let rested = 0;
        for (let i = 0; i < frames; i++) {
          stopIf(signal);
          await drawFrame(ctx, p, i / FPS);
          await step(video.add(i / FPS, 1 / FPS), 20);
          if (i === coverAt) cover = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
          if (performance.now() - rested > 50) { onProgress(i / frames); await breathe(); rested = performance.now(); }
        }
        video.close();
      })(),
    ]);
    await step(output.finalize(), 60);
    onProgress(1);
    return { video: new Blob([target.buffer!], { type: mp4 ? "video/mp4" : "video/webm" }), cover, ext: mp4 ? "mp4" : "webm", seconds: p.total };
  } catch (e) {
    await Promise.race([output.cancel().catch(() => undefined), new Promise((ok) => setTimeout(ok, 2000))]);
    throw e;
  }
}

/** Let the page repaint and take clicks. In a background tab nothing repaints and timers crawl, so only a message is used there. */
const breathe = () => new Promise<void>((ok) => {
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); ok(); };
  const go = () => c.port2.postMessage(0);
  if (document.hidden) return go();
  requestAnimationFrame(go);
  setTimeout(go, 250); // the tab may be hidden before that frame comes
});

/** Play the video on the canvas in real time. Create `sound` in the click itself, and close it after: Safari blocks audio started later. */
export async function play(p: Prepared, canvas: HTMLCanvasElement, sound: AudioContext, onProgress: (x: number) => void, signal: AbortSignal) {
  const [width, height] = SHAPES[p.spec.shape || "vertical"];
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  // Where the browser refuses to play sound, resume() never settles; show the pictures anyway.
  await Promise.race([sound.resume(), new Promise((ok) => setTimeout(ok, 600))]);
  const clock = sound.state === "running" ? () => sound.currentTime : () => performance.now() / 1000;
  if (p.audio) { const src = sound.createBufferSource(); src.buffer = p.audio; src.connect(sound.destination); src.start(); }
  const t0 = clock();
  for (let t = 0; t < p.total && !signal.aborted; t = clock() - t0) {
    await drawFrame(ctx, p, t);
    onProgress(t / p.total);
    await new Promise((ok) => requestAnimationFrame(ok));
  }
}
