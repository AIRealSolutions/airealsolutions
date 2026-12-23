// The picture people see when a live broadcast link is shared. Message apps keep the first copy they
// fetch, so it shows who is playing and never the score.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { golfRpc } from "../../lib/api";
import { cleanCode, getLiveCard } from "../../lib/livecard";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Golf Buddy Live: tune in and hear the round called hole by hole";

const COLORS = ["#dc2626", "#2563eb", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#4d7c0f", "#475569"];
const font = (weight: 600 | 700) => readFile(join(process.cwd(), "assets", "fonts", `barlow-condensed-latin-${weight}-normal.woff`));
const svg = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;

const COURSE = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#052e1c"/><stop offset="1" stop-color="#0f6b3c"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#s)"/>
<path d="M0 430 Q300 340 640 420 T1200 380 V630 H0Z" fill="#15803d" opacity=".55"/>
<path d="M0 520 Q380 440 760 510 T1200 480 V630 H0Z" fill="#16a34a" opacity=".55"/>
<path d="M1112 66 V214" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M1112 68 L1034 96 L1112 124Z" fill="#facc15"/>
<ellipse cx="1112" cy="216" rx="34" ry="7" fill="#052e1c" opacity=".6"/></svg>`);

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => [...w][0])
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join("")
    .toUpperCase();
const clip = (s: string, max: number) => ([...s].length > max ? `${[...s].slice(0, max - 1).join("").trimEnd()}…` : s);

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const code = cleanCode(decodeURIComponent((await params).code));
  const [card, photoRows, semi, bold] = await Promise.all([
    getLiveCard(code),
    // Without photos (or before docs/golfbuddy-player-photos.sql is run) players get their initials.
    code ? golfRpc<{ name: string; jpeg: string }[] | null>("golf_broadcast_photos", { p_code: code }).catch(() => null) : null,
    font(600),
    font(700),
  ]);
  const photos = new Map((photoRows ?? []).map((p) => [p.name, `data:image/jpeg;base64,${p.jpeg.replace(/\s/g, "")}`]));
  const sides = (card?.sides ?? []).filter((s) => s.players.length);
  const seat = new Map(sides.flatMap((s) => s.players).map((p, i) => [p, i]));
  const most = Math.max(1, ...sides.map((s) => s.players.length));
  const two = sides.length === 2;
  // Circles shrink as the group grows, so the biggest side always fits.
  const face = Math.min(most === 1 || !two ? 190 : 170, Math.floor(((two ? 520 : 1096) - 8 * (most - 1)) / most) - 24);
  const label = face > 150 ? { size: 34, max: 13 } : face > 90 ? { size: 26, max: 9 } : { size: 19, max: 8 };
  // First names, with a last initial when two players share one.
  const everyone = sides.flatMap((s) => s.players);
  const first = (n: string) => n.trim().split(/\s+/)[0];
  const shown = (n: string) => {
    const last = n.trim().split(/\s+/).slice(1).pop();
    const shared = everyone.filter((o) => first(o).toLowerCase() === first(n).toLowerCase()).length > 1;
    return shared && last ? `${clip(first(n), label.max - 2)} ${[...last][0]}` : clip(first(n), label.max);
  };

  const player = (name: string, dark: boolean, photos: Map<string, string>) => (
    <div key={name} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: face + 16 }}>
      {photos.has(name) ? (
        <img src={photos.get(name)} width={face} height={face} style={{ borderRadius: face, border: "6px solid #fff", objectFit: "cover" }} alt="" />
      ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: face, height: face, borderRadius: face, border: "6px solid #fff", background: COLORS[seat.get(name)! % COLORS.length], color: "#fff", fontSize: face * 0.42, fontWeight: 700 }}>
          {initials(name)}
        </div>
      )}
      <div style={{ display: "flex", marginTop: 8, fontSize: label.size, fontWeight: 700, color: dark ? "#fff" : "#0f172a", whiteSpace: "nowrap" }}>{shown(name)}</div>
    </div>
  );
  const panel = (side: { name: string; players: string[] }, dark: boolean, photos: Map<string, string>) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: 1, height: 316, borderRadius: 28, background: dark ? "#0f172a" : "#fff", color: dark ? "#fff" : "#0f172a" }}>
      <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: 3, marginBottom: 14 }}>{side.name.toUpperCase()}</div>
      <div style={{ display: "flex", justifyContent: "center", gap: 8 }}>{side.players.map((p) => player(p, dark, photos))}</div>
    </div>
  );

  const draw = (faces: Map<string, string>) => new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Barlow", color: "#fff" }}>
        <img src={COURSE} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "40px 52px 34px" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, background: "#dc2626", borderRadius: 10, padding: "4px 18px", fontSize: 32, fontWeight: 700, letterSpacing: 2 }}>
                <div style={{ width: 16, height: 16, borderRadius: 16, background: "#fff" }} />
                LIVE
              </div>
              <div style={{ display: "flex", fontSize: 36, fontWeight: 700, letterSpacing: 3 }}>GOLF BUDDY</div>
            </div>
            <div style={{ display: "flex", marginTop: 8, fontSize: (card?.title.length ?? 0) > 34 ? 50 : 66, fontWeight: 700, lineHeight: 1.1, maxWidth: 960, whiteSpace: "nowrap" }}>
              {clip(card?.title || "Tune in to the round", 46)}
            </div>
          </div>
          {two ? (
            <div style={{ display: "flex", alignItems: "center", position: "relative", gap: 24 }}>
              {panel(sides[0], true, faces)}
              {panel(sides[1], false, faces)}
              <div style={{ position: "absolute", left: 506, top: most > 2 ? 10 : 116, display: "flex", alignItems: "center", justifyContent: "center", width: 84, height: 84, borderRadius: 84, background: "#facc15", color: "#0f172a", fontSize: 40, fontWeight: 700 }}>VS</div>
            </div>
          ) : sides.length ? (
            <div style={{ display: "flex", justifyContent: "center", gap: 12 }}>{sides[0].players.slice(0, 8).map((p) => player(p, true, faces))}</div>
          ) : (
            <div style={{ display: "flex", fontSize: 44, fontWeight: 600 }}>Birdies, sandies, greenies and plenty of trash talk.</div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30, fontWeight: 600 }}>
            <div style={{ display: "flex" }}>Tap to hear the announcers call every hole</div>
            <div style={{ display: "flex", opacity: 0.9 }}>airealsolutions.com/golf</div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Barlow", data: semi, weight: 600 as const },
        { name: "Barlow", data: bold, weight: 700 as const },
      ],
    },
  );
  // Drawn completely before answering, so a photo that won't draw falls back to initials instead of a broken picture.
  const png = await draw(photos)
    .arrayBuffer()
    .catch(() => draw(new Map()).arrayBuffer());
  return new Response(png, { headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
