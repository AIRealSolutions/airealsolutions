// Renders a short overview video for every product: public/videos/<slug>.mp4, a poster image
// (public/videos/<slug>.jpg) and the facts the site needs about it (app/lib/products/videos.json).
//   npx tsx scripts/product-videos.mts              all products
//   npx tsx scripts/product-videos.mts golfsoftware one or more products
//   npx tsx scripts/product-videos.mts --poster ... posters only, for a quick look
// Needs Playwright with Chromium, ffmpeg, the Inter font and an emoji font.
// All words come from the product catalog, and the music is generated below, so nothing here is licensed.
// Run it again after changing a product's name, headline, audience, features or demo list.

import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PRODUCTS, type ProductDef } from "../app/lib/products/catalog";

const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");

const FPS = 25;
const WORKERS = 4;
const root = new URL("..", import.meta.url).pathname;
const out = `${root}public/videos`;
const jsonPath = `${root}app/lib/products/videos.json`;

const dataUri = (path: string, type: string) => `data:${type};base64,${readFileSync(root + "public" + path).toString("base64")}`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const logo = dataUri("/brand/lightbulb-ai.svg", "image/svg+xml");

type Scene = { label: string; text: string; seconds: number; html: string; feature?: number };

function scenes(p: ProductDef): Scene[] {
  const short = p.agentName ?? p.name;
  const list = (items: string[]) => `<ul class="big">${items.map((i) => `<li class="in">${esc(i)}</li>`).join("")}</ul>`;
  const demoTitle = p.agentName ? `What ${p.agentName} can handle` : "What you see in a demo";
  return [
    {
      label: `Meet ${short}`, text: `${p.name}. ${p.headline}`, seconds: 5,
      html: `<span class="kicker in">${p.agentName ? "AI Agent" : "Software"}</span><h1 class="in">${esc(short)}</h1><h2 class="in">${esc(p.category)}</h2><p class="in">${esc(p.headline)}</p>`,
    },
    { label: "Who it is for", text: `Built for ${p.audience.join(", ")}.`, seconds: 4.5, html: `<span class="kicker in">Built for</span>${list(p.audience)}` },
    ...p.features.map((f, i): Scene => ({
      label: f.title, text: f.text, seconds: 4.8, feature: i,
      html: `<span class="kicker in">${i + 1} of ${p.features.length}</span><h1 class="in feat">${esc(f.title)}</h1><p class="in">${esc(f.text)}</p>`,
    })),
    { label: demoTitle, text: `${p.demo.join(", ")}.`, seconds: 5, html: `<span class="kicker in">${esc(demoTitle)}</span>${list(p.demo)}` },
    {
      label: "Request a free demo", text: `See ${short} at airealsolutions.com/${p.slug}.`, seconds: 5,
      html: `<span class="kicker in">See it live</span><h1 class="in feat">Request a free demo</h1><p class="in url">airealsolutions.com/${p.slug}</p>`,
    },
  ];
}

function html(p: ProductDef, list: Scene[]) {
  const face = p.portrait ? `<img src="${dataUri(p.portrait, "image/webp")}" alt="">` : `<span class="emoji">${p.icon ?? ""}</span>`;
  const starts: number[] = [];
  list.reduce((t, s) => (starts.push(t), t + s.seconds), 0);
  const timing = list.map((s, i) => ({ start: starts[i], end: starts[i] + s.seconds, feature: s.feature ?? -1 }));
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1280px;height:720px;overflow:hidden;position:relative;color:#fff;font-family:Inter,"DejaVu Sans",sans-serif;background:linear-gradient(135deg,${p.color} 0%,#0b1220 100%)}
  #glow{position:absolute;width:1100px;height:1100px;left:-300px;top:-420px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.2),transparent 65%)}
  .face,#rail{position:absolute;left:80px}
  .face{top:126px;width:360px;height:360px;border-radius:50%;overflow:hidden;border:9px solid rgba(255,255,255,.92);box-shadow:0 26px 70px rgba(0,0,0,.45);background:linear-gradient(160deg,rgba(255,255,255,.24),rgba(255,255,255,.05));display:flex;align-items:center;justify-content:center}
  .face img{width:100%;height:100%;object-fit:cover}
  .emoji{font-size:180px;line-height:1;font-family:"Noto Color Emoji",sans-serif}
  #rail{top:0;height:612px;width:360px;list-style:none;display:flex;flex-direction:column;justify-content:center;gap:12px}
  #rail li{font-size:23px;font-weight:700;padding:13px 20px;border-radius:14px;background:rgba(255,255,255,.1);color:rgba(255,255,255,.75)}
  #rail li.on{background:#fff;color:#142033}
  .scene{position:absolute;left:520px;width:680px;top:0;height:612px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
  .kicker{font-size:20px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;background:rgba(255,255,255,.16);padding:8px 18px;border-radius:999px;margin-bottom:22px}
  h1{font-size:88px;line-height:1.02;font-weight:900;letter-spacing:-.03em;margin-bottom:16px;white-space:nowrap}
  h1.feat{font-size:62px;white-space:normal}
  h2{font-size:32px;font-weight:700;color:#cfe3ff;margin-bottom:20px}
  p{font-size:33px;line-height:1.35;color:#eef3fb}
  p.url{font-weight:800;font-size:32px;color:#cfe3ff}
  .big{list-style:none;display:grid;gap:18px}
  .big li{font-size:38px;font-weight:800;line-height:1.15;padding-left:28px;border-left:7px solid rgba(255,255,255,.75)}
  .foot{position:absolute;left:0;right:0;bottom:0;height:108px;padding:0 80px;display:flex;align-items:center;justify-content:space-between;background:rgba(0,0,0,.3);font-size:25px;font-weight:800}
  .foot div{display:flex;align-items:center;gap:14px}.foot img{width:60px;height:60px;background:#fff;border-radius:14px;padding:5px}
  .foot span{font-weight:500;color:#cfe3ff}
  #bar{position:absolute;left:0;bottom:0;height:6px;background:rgba(255,255,255,.85)}
</style></head><body>
  <div id="glow"></div>
  <div class="face">${face}</div>
  <ul id="rail">${p.features.map((f) => `<li>${esc(f.title)}</li>`).join("")}</ul>
  ${list.map((s) => `<div class="scene">${s.html}</div>`).join("")}
  <div class="foot"><div><img src="${logo}" alt="">AI Real Solutions</div><span>airealsolutions.com/${p.slug}</span></div>
  <div id="bar"></div>
<script>(()=>{ // Own scope: the page is reused for the next product.
  const T=${JSON.stringify(timing)}, total=T[T.length-1].end, $=(q,e=document)=>[...e.querySelectorAll(q)];
  const S=$('.scene'), rail=$('#rail li'), face=$('.face')[0], railBox=$('#rail')[0], glow=$('#glow')[0], bar=$('#bar')[0];
  const clamp=(x)=>Math.max(0,Math.min(1,x)), ease=(x)=>1-Math.pow(1-clamp(x),3);
  const first=T.find(s=>s.feature>=0).start, last=T.filter(s=>s.feature>=0).pop().end;
  // Long product names and addresses shrink to fit the column.
  for(const h of $('h1:not(.feat),p.url')){let n=parseInt(getComputedStyle(h).fontSize);while(h.scrollWidth>680&&n>20){n-=2;h.style.fontSize=n+'px'}}
  window.fits=()=>S.every(s=>s.scrollHeight<=612&&$('h1,h2,p,li',s).every(h=>h.scrollWidth<=682));
  window.seek=(t)=>{
    S.forEach((s,i)=>{const {start,end}=T[i], on=t>=start&&t<end;s.style.display=on?'flex':'none';if(!on)return;
      const leave=i===S.length-1?0:ease((t-(end-.3))/.3);s.style.opacity=1-leave;
      $('.in',s).forEach((el,k)=>{const v=ease((t-start-.05-k*.12)/.55);el.style.opacity=v;el.style.transform='translateX('+(1-v)*46+'px)'})});
    const r=ease((t-first)/.5)*(1-ease((t-last)/.5));
    railBox.style.opacity=r;face.style.opacity=1-r;face.style.transform='scale('+(.94+.06*ease(t/.8)+.02*Math.sin(t*.9))+')';
    rail.forEach((li,i)=>li.classList.toggle('on',T.some(s=>s.feature===i&&t>=s.start&&t<s.end)));
    glow.style.transform='translate('+(260*t/total)+'px,'+(40*Math.sin(t*.35))+'px)';
    bar.style.width=(100*t/total)+'%';
  };
})()</script></body></html>`;
}

/** A quiet four-chord bed with a soft arpeggio, as a 16-bit mono WAV. */
function music(seconds: number, transpose: number) {
  const rate = 44100, n = Math.round(seconds * rate), mix = new Float32Array(n);
  const hz = (note: number) => 440 * 2 ** ((note + transpose - 69) / 12);
  const chords = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 59, 62, 67]];
  const beat = 60 / 92, bar = beat * 4;
  const add = (at: number, len: number, f: number, gain: number, env: (x: number) => number, bright: number) => {
    const from = Math.round(at * rate), to = Math.min(n, from + Math.round(len * rate));
    for (let i = from; i < to; i++) {
      const x = (i - from) / rate, w = 2 * Math.PI * f * x;
      mix[i] += gain * env(x) * (Math.sin(w) + bright * Math.sin(2 * w) + bright * 0.4 * Math.sin(3 * w));
    }
  };
  for (let b = 0; b * bar < seconds; b++) {
    const c = chords[b % 4], len = bar + 0.6;
    c.forEach((note, i) => add(b * bar, len, hz(note), i ? 0.07 : 0.12, (x) => Math.min(1, x / 0.5) * Math.min(1, Math.max(0, len - x) / 0.6), 0.15));
    [1, 2, 3, 2, 1, 3, 2, 3].forEach((k, i) => add(b * bar + (i * beat) / 2, 1.2, hz(c[k] + 12), 0.075, (x) => Math.min(1, x / 0.006) * Math.exp(-4.5 * x), 0.3));
  }
  const wav = Buffer.alloc(44 + n * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate, fade = Math.min(1, t / 1, (seconds - t) / 2);
    wav.writeInt16LE(Math.round(Math.tanh(mix[i] * fade) * 0.7 * 32767), 44 + i * 2);
  }
  return wav;
}

type Entry = { uploaded: string; seconds: number; chapters: { label: string; start: number; text: string }[] };
const saved: Record<string, Entry> = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, "utf8")) : {};

const args = process.argv.slice(2);
const posterOnly = args.includes("--poster");
const only = args.filter((a) => !a.startsWith("--"));
const unknown = only.filter((s) => !PRODUCTS.some((p) => p.slug === s));
if (unknown.length) throw new Error(`Unknown product: ${unknown.join(", ")}`);
const queue = PRODUCTS.filter((p) => !only.length || only.includes(p.slug));

mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "product-videos-"));

async function render(p: ProductDef, page: import("playwright").Page) {
  const list = scenes(p);
  const seconds = Math.round(list.reduce((t, s) => t + s.seconds, 0) * 10) / 10;
  await page.setContent(html(p, list), { waitUntil: "load" });
  await page.evaluate("document.fonts.ready.then(() => 0)");
  if (!(await page.evaluate("window.fits()"))) throw new Error(`${p.slug}: text does not fit on the screen`);
  await page.evaluate("window.seek(3)");
  await page.screenshot({ path: `${out}/${p.slug}.jpg`, type: "jpeg", quality: 86 });
  if (posterOnly) return;

  const wav = join(tmp, `${p.slug}.wav`);
  writeFileSync(wav, music(seconds, (PRODUCTS.indexOf(p) * 5) % 12 - 6));
  const ff = spawn("ffmpeg", [
    "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-i", wav,
    "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
    "-c:v", "libx264", "-preset", "medium", "-crf", "28", "-g", String(FPS * 4), "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", "-shortest", `${out}/${p.slug}.mp4`,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const done = once(ff, "close");
  // Draw every frame while a scene moves in or out, and every fifth while it only drifts.
  const edges = list.reduce<number[]>((e, s) => [...e, e[e.length - 1] + s.seconds], [0]);
  const moving = (t: number) => edges.some((e) => t >= e - 0.35 && t < e + 1.2);
  let frame: Buffer | undefined;
  for (let i = 0; i < Math.round(seconds * FPS); i++) {
    if (!frame || i % 5 === 0 || moving(i / FPS)) {
      await page.evaluate(`window.seek(${i / FPS})`);
      frame = await page.screenshot({ type: "jpeg", quality: 92 });
    }
    if (!ff.stdin.write(frame)) await once(ff.stdin, "drain");
  }
  ff.stdin.end();
  const [code] = await done;
  if (code !== 0) throw new Error(`${p.slug}: ffmpeg failed (${code})`);

  let start = 0;
  const chapters = list.map((s) => {
    const c = { label: s.label, start: Math.round(start * 10) / 10, text: s.text };
    start += s.seconds;
    return c;
  });
  saved[p.slug] = { uploaded: new Date().toISOString(), seconds, chapters };
  console.log("wrote", `/videos/${p.slug}.mp4`, `${seconds}s`);
}

const browser = await chromium.launch();
try {
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    for (let p = queue.shift(); p; p = queue.shift()) await render(p, page);
  }));
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
  if (!posterOnly) {
    // Catalog order, and only products that still exist.
    const ordered = Object.fromEntries(PRODUCTS.filter((p) => saved[p.slug]).map((p) => [p.slug, saved[p.slug]]));
    writeFileSync(jsonPath, `${JSON.stringify(ordered, null, 2)}\n`);
  }
}
