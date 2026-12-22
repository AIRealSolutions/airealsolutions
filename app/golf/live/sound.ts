"use client";

// One audio player and one chime for the whole page. Phones only allow sound that starts inside a tap, so
// "Go live" on the scorecard unlocks these right away and the broadcast player uses them when it appears.
export const sound: { voice: HTMLAudioElement | null; chime: AudioContext | null; heard: number } = {
  voice: null,
  chime: null,
  heard: 0, // newest call already read out, so it isn't read twice
};

/** A tenth of a second of silence. Playing it inside a tap lets the same player speak later without one. */
const silence = () => {
  const n = 800;
  const view = new DataView(new ArrayBuffer(44 + n));
  const text = (at: number, t: string) => [...t].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + n, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, n, true);
  for (let i = 0; i < n; i++) view.setUint8(44 + i, 128);
  return new Blob([view], { type: "audio/wav" });
};

/** Call this directly from a tap, before anything async. */
export function unlockSound() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
  } catch {}
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!sound.chime && AC) sound.chime = new AC();
    sound.chime?.resume().catch(() => {});
  } catch {}
  if (sound.voice) return;
  const el = new Audio();
  sound.voice = el;
  el.src = URL.createObjectURL(silence());
  el.play().catch((e: Error) => e.name === "NotAllowedError" && (sound.voice = null)); // still locked: the next tap tries again
}
