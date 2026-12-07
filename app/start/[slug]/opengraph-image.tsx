// Link-preview image for each start page: AI Real Solutions first, the industry, and the specialist agent's portrait.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { agentPortrait } from "../../lib/onboarding/AgentFace";
import { bySlug } from "../../lib/onboarding/industries";
import { shareCopy } from "../../lib/onboarding/share";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Build your system with AI Real Solutions' specialized AI agents";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const d = bySlug((await params).slug);
  const copy = d ? shareCopy(d) : null;
  let portrait: string | null = null;
  const webp = d ? agentPortrait(d.agent.name) : null;
  if (webp) {
    const file = join(process.cwd(), "public", "agents", "png", webp.replace("/agents/", "").replace(".webp", ".png"));
    portrait = `data:image/png;base64,${(await readFile(file)).toString("base64")}`;
  }
  const color = d?.color ?? "#1d4ed8";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: `linear-gradient(135deg, #0f172a 0%, ${color} 100%)`, color: "#fff", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: 14, background: "#fff", color: "#0f172a", fontSize: 26, fontWeight: 800 }}>AI</div>
          <div style={{ fontSize: 30, fontWeight: 700 }}>AI Real Solutions</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1.08 }}>{copy?.headline ?? "Build with AI agents"}</div>
            <div style={{ fontSize: 30, marginTop: 22, opacity: 0.9, lineHeight: 1.3 }}>{copy?.sub ?? ""}</div>
          </div>
          {portrait && (
            <img src={portrait} width={260} height={260} style={{ borderRadius: 130, border: "6px solid rgba(255,255,255,0.9)" }} alt="" />
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 26 }}>
          <div style={{ display: "flex", opacity: 0.95 }}>{copy?.agentLine ?? ""}</div>
          <div style={{ display: "flex", background: "#fff", color: "#0f172a", borderRadius: 999, padding: "12px 28px", fontWeight: 800 }}>{`${copy?.cta ?? "Start building free"} →`}</div>
        </div>
      </div>
    ),
    size,
  );
}
