// The storyboard a video is made from: scenes, look, voice and music. Kept in office_content.reel.
import type { Content, Draft } from "../types";

export type SceneKind = "title" | "text" | "list";
export type Scene = {
  kind: SceneKind;
  text: string;              // on screen
  items?: string[];          // on screen, for lists
  say: string;               // spoken (and captioned)
  icon?: string;             // one emoji, drawn large when there is no photo or clip
  asset_id?: string | null;  // a Library photo or video behind the text
  sound?: boolean;           // play the clip's own sound, for its full length, instead of the voice
  seconds?: number | null;   // fixed length; empty means "as long as it takes to say or read"
};
export type Shape = "vertical" | "wide" | "square";
export type Look = "bold" | "dark" | "light";
export type ReelSpec = {
  shape?: Shape; look?: Look; scenes?: Scene[]; end?: string; colors?: string[]; captions?: boolean;
  voice?: string;            // "" = no voice
  music?: string;            // "" = none, "calm" | "upbeat" | "bright" = built in, otherwise a Library audio id
  music_volume?: number;
  // Saved by the first reel maker; read once and turned into scenes.
  template?: string; seconds?: number; lines?: string[]; photo_ids?: string[]; clip_id?: string | null; music_id?: string | null;
};
export type StudioContent = Content & { reel?: ReelSpec };

export const SHAPES: Record<Shape, readonly [number, number]> = { vertical: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] };
export const LOOKS: [Look, string][] = [["bold", "Bold (brand colors)"], ["dark", "Dark"], ["light", "Light"]];
export const MUSIC: [string, string][] = [["", "None"], ["calm", "Calm (built in)"], ["upbeat", "Upbeat (built in)"], ["bright", "Bright (built in)"]];
export const VOICES: [string, string][] = [["", "No voice"], ["ash", "Ash: warm, confident"], ["coral", "Coral: bright, friendly"], ["onyx", "Onyx: deep, steady"], ["sage", "Sage: calm, clear"], ["nova", "Nova: upbeat"], ["verse", "Verse: conversational"]];
export const MAX_SCENES = 24;
export const DEFAULT_COLORS = ["#1D4ED8", "#0F172A"];

/** Script text without stage directions such as [cut to screen]. */
export const spoken = (s: string) => s.replace(/\[[^\]]*\]/g, " ").replace(/[ \t]+/g, " ").trim();
export const sentences = (s: string) => spoken(s).split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
/** A blank the writer left for the owner, such as "[add: customer name]". */
export const blankIn = (spec: ReelSpec) =>
  [...(spec.scenes || []).flatMap((s) => [s.text, s.say, ...(s.items || [])]), spec.end || ""].map((t) => t.match(/\[[^\]]+\]/)?.[0]).find(Boolean);

/** Scenes straight from the draft, without AI. Beats are filming notes, so the words come from the script. */
export function scenesFromDraft(draft: Draft, title: string): Scene[] {
  const hook = spoken(draft.hook || "") || title;
  const rest = sentences(draft.script || "").filter((s) => s !== hook).slice(0, MAX_SCENES - 1);
  return [{ kind: "title", text: hook, say: hook }, ...rest.map((s): Scene => ({ kind: "text", text: s, say: s }))];
}

/** Turn whatever is saved (or nothing) into a complete storyboard. */
export function completeSpec(content: StudioContent, kitColors?: string[]): ReelSpec {
  const old = content.reel || {};
  let scenes = old.scenes;
  if (!scenes?.length) {
    const lines = (old.lines || []).filter(Boolean);
    if (old.template === "clip" && old.clip_id) scenes = [{ kind: "text", text: "", say: spoken(content.draft.script || ""), asset_id: old.clip_id, sound: true }];
    else if (old.template === "photos" && old.photo_ids?.length) scenes = old.photo_ids.map((id, i) => ({ kind: "text", text: lines[i] || "", say: lines[i] || "", asset_id: id }));
    else if (lines.length) scenes = lines.map((l, i) => ({ kind: i ? "text" : "title", text: l, say: l }));
    else scenes = scenesFromDraft(content.draft, content.title);
  }
  return {
    shape: old.shape || (content.format === "youtube" ? "wide" : "vertical"), look: old.look || "bold", scenes,
    end: old.end ?? content.draft.cta ?? "", colors: old.colors?.length ? old.colors : kitColors?.length ? kitColors : DEFAULT_COLORS,
    captions: old.captions !== false, voice: old.voice ?? "ash", music: old.music ?? old.music_id ?? "calm", music_volume: old.music_volume ?? 0.35,
  };
}
