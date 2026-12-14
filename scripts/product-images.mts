// Renders a 1200x900 product image for every product page into public/products/<slug>.jpg.
// Used as the product photo in Google Business Profile and as each page's social-share image.
//   npx tsx scripts/product-images.mts
// Needs Playwright with Chromium (and an emoji font for agents without a portrait).

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PRODUCTS, type ProductDef } from "../app/lib/products/catalog";

// Playwright is resolved like require() would (it may be installed globally rather than in this project).
const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");

const root = new URL("..", import.meta.url).pathname;
const dataUri = (path: string, type: string) => `data:${type};base64,${readFileSync(root + "public" + path).toString("base64")}`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const logo = dataUri("/brand/lightbulb-ai.svg", "image/svg+xml");

function html(p: ProductDef) {
  const agent = p.group === "agent";
  const face = p.portrait
    ? `<img src="${dataUri(p.portrait, "image/webp")}" alt="">`
    : `<span class="emoji">${p.icon ?? ""}</span>`;
  const title = agent ? p.agentName! : p.name;
  const chips = (agent ? p.demo.slice(0, 4) : p.features.slice(0, 4).map((f) => f.title)).map((c) => `<li>${esc(c)}</li>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1200px;height:900px;font-family:Inter,"DejaVu Sans",sans-serif;color:#fff;overflow:hidden;
    background:radial-gradient(circle at 18% 30%,rgba(255,255,255,.16),transparent 45%),linear-gradient(135deg,${p.color} 0%,#0b1220 100%)}
  .wrap{display:grid;grid-template-columns:420px 1fr;gap:56px;align-items:center;height:770px;padding:70px 70px 0}
  .face{width:400px;height:400px;border-radius:50%;overflow:hidden;border:10px solid rgba(255,255,255,.9);box-shadow:0 30px 80px rgba(0,0,0,.45);
    background:linear-gradient(160deg,rgba(255,255,255,.22),rgba(255,255,255,.04));display:flex;align-items:center;justify-content:center}
  .face img{width:100%;height:100%;object-fit:cover}
  .emoji{font-size:200px;line-height:1;font-family:"Noto Color Emoji",sans-serif}
  .kicker{display:inline-block;font-size:22px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;background:rgba(255,255,255,.14);padding:8px 18px;border-radius:999px;margin-bottom:22px}
  h1{font-size:${title.length > 16 ? 70 : 96}px;line-height:1;font-weight:900;letter-spacing:-.03em;margin-bottom:14px}
  h2{font-size:32px;font-weight:700;color:#cfe3ff;margin-bottom:24px}
  p{font-size:28px;line-height:1.3;color:#e8eef8;margin-bottom:28px}
  ul{list-style:none;display:flex;flex-wrap:wrap;gap:10px}
  li{font-size:20px;font-weight:700;background:rgba(255,255,255,.95);color:#142033;padding:8px 16px;border-radius:999px}
  .foot{position:absolute;left:0;right:0;bottom:0;height:130px;padding:0 70px;display:flex;align-items:center;justify-content:space-between;background:rgba(0,0,0,.28)}
  .brand{display:flex;align-items:center;gap:16px;font-size:30px;font-weight:800}
  .brand img{width:70px;height:70px;background:#fff;border-radius:16px;padding:6px}
  .url{font-size:26px;color:#cfe3ff;text-align:right}
  .price{display:block;font-size:30px;font-weight:800;color:#fff}
</style></head><body>
  <div class="wrap">
    <div class="face">${face}</div>
    <div>
      <span class="kicker">${agent ? "AI Agent" : "Software"}</span>
      <h1>${esc(title)}</h1>
      <h2>${esc(p.category)}</h2>
      <p>${esc(p.headline)}</p>
      <ul>${chips}</ul>
    </div>
  </div>
  <div class="foot">
    <div class="brand"><img src="${logo}" alt="">AI Real Solutions</div>
    <div class="url">${p.price ? `<span class="price">${esc(p.price)}</span>` : ""}airealsolutions.com/${p.slug}</div>
  </div>
</body></html>`;
}

const only = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
for (const p of PRODUCTS.filter((x) => !only.length || only.includes(x.slug))) {
  await page.setContent(html(p), { waitUntil: "load" });
  await page.screenshot({ path: `${root}public${p.image}`, type: "jpeg", quality: 88 });
  console.log("wrote", p.image);
}
await browser.close();
