// Built-in music beds, generated here so there is nothing to license. Each is a four-chord loop.
type Mood = { bpm: number; transpose: number; chords: number[][]; drums: boolean; arp: number };
const MOODS: Record<string, Mood> = {
  calm: { bpm: 84, transpose: 0, chords: [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 59, 62, 67]], drums: false, arp: 0.07 },
  upbeat: { bpm: 116, transpose: 2, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 60, 64, 67], [43, 59, 62, 67]], drums: true, arp: 0.09 },
  bright: { bpm: 104, transpose: 5, chords: [[48, 60, 64, 67], [43, 59, 62, 67], [45, 57, 60, 64], [41, 57, 60, 65]], drums: true, arp: 0.06 },
};
export const isBuiltIn = (id?: string | null): id is string => Boolean(id && id in MOODS);

export function musicLoop(id: string, rate: number): AudioBuffer {
  const m = MOODS[id];
  const beat = 60 / m.bpm, bar = beat * 4, n = Math.round(bar * m.chords.length * rate);
  const buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate });
  const mix = buf.getChannelData(0);
  // Notes that ring past the end wrap to the start, so the loop has no seam.
  const add = (at: number, len: number, f: (x: number) => number) => {
    const from = Math.round(at * rate), count = Math.round(len * rate);
    for (let i = 0; i < count; i++) mix[(from + i) % n] += f(i / rate);
  };
  const hz = (note: number) => 440 * 2 ** ((note + m.transpose - 69) / 12);
  const tone = (f: number, x: number, bright: number) => { const w = 2 * Math.PI * f * x; return Math.sin(w) + bright * Math.sin(2 * w) + bright * 0.4 * Math.sin(3 * w); };
  m.chords.forEach((c, b) => {
    const len = bar + 0.6;
    c.forEach((note, i) => add(b * bar, len, (x) => (i ? 0.06 : 0.11) * Math.min(1, x / 0.4) * Math.min(1, (len - x) / 0.6) * tone(hz(note), x, 0.15)));
    [1, 2, 3, 2, 1, 3, 2, 3].forEach((k, i) => add(b * bar + (i * beat) / 2, 1.2, (x) => m.arp * Math.min(1, x / 0.006) * Math.exp(-4.5 * x) * tone(hz(c[k] + 12), x, 0.3)));
    if (m.drums) for (let q = 0; q < 4; q++) {
      add(b * bar + q * beat, 0.25, (x) => 0.22 * Math.exp(-16 * x) * Math.sin(2 * Math.PI * (48 * x + 4 * (1 - Math.exp(-28 * x)))));
      add(b * bar + (q + 0.5) * beat, 0.06, (x) => 0.03 * Math.exp(-70 * x) * (Math.random() * 2 - 1));
    }
  });
  for (let i = 0; i < n; i++) mix[i] = Math.tanh(mix[i]);
  return buf;
}
