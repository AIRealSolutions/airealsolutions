// From an idea to a finished video attached to its content piece: write, storyboard, render, save.
import { api } from "../../../factory/connections/session";
import { officeInsert, officePatch, officeRest } from "../../lib/client";
import { ASSET_SELECT, CONTENT_SELECT, uploadToLibrary, VIDEO_FORMATS, type Asset, type BrandKit, type Content } from "../types";
import { prepare, render, type Rendered } from "./engine";
import { blankIn, completeSpec, type ReelSpec, type StudioContent } from "./spec";

const isDrafted = (c: Content) => Boolean(c.draft?.script?.trim() || c.draft?.hook?.trim());

export async function loadPiece(id: string): Promise<StudioContent | null> {
  // `reel` arrives with phase 7; the Studio still works before that migration.
  return (await officeRest<StudioContent[]>(`office_content?id=eq.${id}&select=${CONTENT_SELECT},reel&limit=1`)
    .catch(() => officeRest<StudioContent[]>(`office_content?id=eq.${id}&select=${CONTENT_SELECT}&limit=1`)))[0] || null;
}
export const saveSpec = (id: string, spec: ReelSpec) => officePatch("office_content", `id=eq.${id}`, { reel: spec });

/** AI scenes for a piece, keeping the look, voice and shape already chosen. */
export async function aiStoryboard(id: string, spec: ReelSpec, keepMusic: boolean): Promise<ReelSpec> {
  const r = await api<{ scenes: NonNullable<ReelSpec["scenes"]>; end: string; music: string }>("/api/office/studio/storyboard", { method: "POST", body: JSON.stringify({ content_id: id }) });
  return { ...spec, scenes: r.scenes, end: r.end || spec.end, music: keepMusic ? spec.music : r.music || spec.music };
}

/** Put a finished video (and cover) in the Library and attach it to its piece, first in line to be posted. */
export async function saveVideo(content: Content, out: Rendered, spec: ReelSpec): Promise<Asset> {
  const base = content.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "video";
  const add = async (blob: Blob, name: string, kind: string, tag: string) => {
    const file = new File([blob], name, { type: blob.type });
    const path = await uploadToLibrary(file, content.business_id);
    return officeInsert<Asset>("office_assets", { business_id: content.business_id, storage_path: path, file_name: name, mime: file.type, size_bytes: file.size, kind, tags: [tag], caption: content.title.slice(0, 200) });
  };
  // Cover first: the newest file is listed first, and that should be the video.
  const cover = out.cover?.size ? await add(out.cover, `${base}-cover.jpg`, "image", "cover") : null;
  const video = await add(out.video, `${base}.${out.ext}`, "video", "reel");
  const now = (await officeRest<Pick<Content, "asset_ids" | "status">[]>(`office_content?id=eq.${content.id}&select=asset_ids,status&limit=1`))[0];
  if (!now) throw new Error("This piece was deleted. The video is in the Library.");
  await officePatch("office_content", `id=eq.${content.id}`, {
    asset_ids: [video.id, ...(cover ? [cover.id] : []), ...now.asset_ids],
    ...(now.status === "idea" || now.status === "drafting" ? { status: "ready" } : {}),
  });
  await saveSpec(content.id, spec).catch(() => undefined);
  return video;
}

export const madeWith = (out: Rendered) => out.ext === "webm" ? " This browser saved WebM: YouTube and Facebook take it, Instagram does not. Use Chrome, Edge or Safari for MP4." : "";

export type Settings = Pick<ReelSpec, "look" | "voice" | "music" | "captions">;
export type Step = { label: string; progress?: number };

/** The whole job for one piece. Finished steps are saved, so trying again picks up where it stopped. */
export async function produce(id: string, settings: Settings & { music?: string }, businessName: string, canvas: HTMLCanvasElement, onStep: (s: Step) => void, signal: AbortSignal) {
  const check = () => { if (signal.aborted) throw new DOMException("Stopped.", "AbortError"); };
  let piece = await loadPiece(id);
  if (!piece) throw new Error("This piece was deleted.");
  if (!VIDEO_FORMATS.includes(piece.format)) throw new Error("This piece is no longer a video format.");
  if (!isDrafted(piece)) {
    onStep({ label: "Writing the script" });
    await api("/api/office/studio/write", { method: "POST", body: JSON.stringify({ content_id: id }) });
    piece = (await loadPiece(id)) || piece;
  }
  check();
  const [kits, recent] = await Promise.all([
    officeRest<BrandKit[]>(`office_brand_kits?business_id=eq.${piece.business_id}&select=*&limit=1`).catch(() => []),
    officeRest<Asset[]>(`office_assets?or=(business_id.eq.${piece.business_id},business_id.is.null)&select=${ASSET_SELECT}&order=created_at.desc&limit=200`),
  ]);
  const kit = kits[0] || null;
  // Scenes someone already made or edited are kept.
  const hasScenes = Boolean(piece.reel?.scenes?.length || piece.reel?.lines?.length || piece.reel?.clip_id || piece.reel?.photo_ids?.length);
  const auto = settings.music === "auto";
  let spec: ReelSpec = { ...completeSpec(piece, kit?.colors), ...settings };
  if (auto) spec.music = hasScenes ? piece.reel?.music ?? "calm" : "calm";
  if (!hasScenes) {
    onStep({ label: "Planning the scenes" });
    spec = await aiStoryboard(id, spec, !auto);
    await saveSpec(id, spec).catch(() => undefined);
  }
  check();
  const blank = blankIn(spec);
  if (blank) throw new Error(`There is a blank to fill in first: ${blank}`);
  const missing = [...new Set([kit?.logo_asset_id, spec.music, ...(spec.scenes || []).map((s) => s.asset_id)].filter((x): x is string => /^[0-9a-f-]{36}$/i.test(x || "") && !recent.some((a) => a.id === x)))];
  const older = missing.length ? await officeRest<Asset[]>(`office_assets?id=in.(${missing.join(",")})&select=${ASSET_SELECT}`) : [];
  const p = await prepare({ spec, assets: [...recent, ...older], kit, businessName }, (label) => onStep({ label }), signal);
  try {
    const out = await render(p, canvas, (progress) => onStep({ label: "Making the video", progress }), signal);
    check();
    onStep({ label: "Saving to the Library" });
    return { asset: await saveVideo(piece, out, spec), out, voiceProblem: p.voiceProblem };
  } finally { p.close(); }
}
