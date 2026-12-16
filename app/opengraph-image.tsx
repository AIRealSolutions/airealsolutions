// Default link-preview image for every page that has no image of its own.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "AI Real Solutions: practical AI agents, software and automation for business and government";

const TEAM = ["cicero", "vesta", "moneta", "salus", "vulcan", "vitruvius", "aurora", "mercury"];

async function png(name: string) {
  const file = join(process.cwd(), "public", "agents", "png", `${name}.png`);
  return `data:image/png;base64,${(await readFile(file)).toString("base64")}`;
}

export default async function Image() {
  const team = await Promise.all(TEAM.map(png));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)", color: "#fff", padding: "60px 70px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 64, height: 64, borderRadius: 16, background: "#fff", color: "#0f172a", fontSize: 30, fontWeight: 800 }}>AI</div>
          <div style={{ fontSize: 36, fontWeight: 700 }}>AI Real Solutions</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.05 }}>Practical AI for business & government.</div>
          <div style={{ fontSize: 30, marginTop: 22, opacity: 0.9 }}>AI agents · custom software · automation · civic technology</div>
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          {team.map((src, i) => (
            <img key={i} src={src} width={72} height={72} style={{ borderRadius: 36, border: "3px solid #fff", marginLeft: i ? -14 : 0 }} alt="" />
          ))}
          <div style={{ display: "flex", fontSize: 26, marginLeft: 20, opacity: 0.9 }}>airealsolutions.com</div>
        </div>
      </div>
    ),
    size,
  );
}
