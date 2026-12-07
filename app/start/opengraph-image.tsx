// Link-preview image for /start: Cicero up front, the specialist team behind him, and a clear call to action.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { START_INDEX_SHARE } from "../lib/onboarding/share";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Meet the AI Real Solutions agent team — pick a specialist and start building free";

const TEAM = ["vesta", "moneta", "salus", "vulcan", "vitruvius", "aurora", "mercury"];

async function png(name: string) {
  const file = join(process.cwd(), "public", "agents", "png", `${name}.png`);
  return `data:image/png;base64,${(await readFile(file)).toString("base64")}`;
}

export default async function Image() {
  const [cicero, ...team] = await Promise.all(["cicero", ...TEAM].map(png));
  const c = START_INDEX_SHARE;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)", color: "#fff", padding: "52px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: 14, background: "#fff", color: "#0f172a", fontSize: 26, fontWeight: 800 }}>AI</div>
          <div style={{ fontSize: 30, fontWeight: 700 }}>AI Real Solutions</div>
          <div style={{ display: "flex", marginLeft: "auto", fontSize: 22, padding: "8px 18px", borderRadius: 999, border: "2px solid rgba(255,255,255,0.5)" }}>Free to start</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 44 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 62, fontWeight: 800, lineHeight: 1.05 }}>{c.headline}</div>
            <div style={{ fontSize: 28, marginTop: 20, opacity: 0.9, lineHeight: 1.3 }}>{c.sub}</div>
          </div>
          <img src={cicero} width={230} height={230} style={{ borderRadius: 115, border: "6px solid rgba(255,255,255,0.9)" }} alt="" />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {team.map((src, i) => (
              <img key={i} src={src} width={64} height={64} style={{ borderRadius: 32, border: "3px solid #fff", marginLeft: i ? -14 : 0 }} alt="" />
            ))}
            <div style={{ display: "flex", fontSize: 22, marginLeft: 16, opacity: 0.9 }}>A specialist for every field</div>
          </div>
          <div style={{ display: "flex", background: "#fff", color: "#0f172a", borderRadius: 999, padding: "14px 34px", fontSize: 28, fontWeight: 800, whiteSpace: "nowrap" }}>{`${c.cta} →`}</div>
        </div>
      </div>
    ),
    size,
  );
}
