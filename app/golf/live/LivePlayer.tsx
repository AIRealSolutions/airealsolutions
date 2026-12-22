"use client";

// The listening side of Broadcast mode. Polls the live feed, and for every new call: fades the music
// down, plays a chime, reads the booth's lines in a different voice per announcer, then brings the
// music back up. Music comes from the phone (pick songs) or a stream link.
import { useCallback, useEffect, useRef, useState } from "react";
import { audioHref, getFeed, VOICE_ROLES, type CallLine, type Feed, type FeedEvent, type Voice } from "../lib/broadcast";
import { COMMENTARY, speakerName, toCommentary, type Commentary } from "../lib/commentary";
import styles from "../golf.module.css";

const POLL_MS = 3000;
const DUCK_LEVEL = 0.12;
const MUSIC_KEY = "golfbuddy.live.music.v1";

type Track = { name: string; url: string };
type Speaker = { voice: SpeechSynthesisVoice | null; pitch: number; rate: number };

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Picks a different English voice for each announcer when the phone has several. */
// Voices that are listed on some phones but are novelty/character voices or often speak nothing.
const ODD_VOICES = /novelty|bells|bubbles|whisper|zarvox|trinoids|bad news|good news|organ|cellos|jester|superstar|albert|wobble|boing|bahh|hysterical|deranged|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i;

function castVoices(style: Commentary = "booth"): Record<Voice, Speaker> {
  const all = typeof speechSynthesis === "undefined" ? [] : speechSynthesis.getVoices();
  const usable = all.filter((v) => v.localService !== false && !ODD_VOICES.test(v.name));
  const english = usable.filter((v) => /^en[-_]/i.test(v.lang));
  const us = english.filter((v) => /en[-_]US/i.test(v.lang));
  const pool = us.length >= 2 ? us : english;
  const prefer = (names: RegExp) => pool.find((v) => names.test(v.name));
  // No usable English voice found: leave voice unset and let the phone use its default voice.
  const pbp = prefer(/aaron|alex|daniel|tom|evan|nathan|david|guy|samantha/i) ?? pool[0] ?? null;
  const color = prefer(/arthur|gordon|rishi|oliver|mark|reed/i) ?? pool.find((v) => v !== pbp) ?? pbp;
  const desk = prefer(/samantha|ava|allison|susan|zoe|karen|moira|zira|jenny|aria/i) ?? pool.find((v) => v !== pbp && v !== color) ?? pbp;
  if (style !== "booth") {
    const scottish = english.find((v) => /scot|fiona/i.test(`${v.name} ${v.lang}`)) ?? english.find((v) => /en[-_]GB/i.test(v.lang));
    const solo: Speaker =
      style === "rapper"
        ? { voice: pbp, pitch: 0.75, rate: 1 }
        : style === "caddie"
          ? { voice: scottish ?? color, pitch: 0.9, rate: 0.95 }
          : { voice: desk, pitch: 1.05, rate: 0.92 };
    return { pbp: solo, color: { ...solo }, desk: { ...solo }, host: { voice: pbp, pitch: 1, rate: 1 } };
  }
  return {
    pbp: { voice: pbp, pitch: 1.05, rate: 1.05 },
    color: { voice: color, pitch: color === pbp ? 0.8 : 0.95, rate: 0.98 },
    desk: { voice: desk, pitch: desk === pbp ? 1.25 : 1.05, rate: 1.05 },
    host: { voice: pbp, pitch: 1, rate: 1 },
  };
}

// Set by the player: called whenever the phone really starts talking (proves the voice is unlocked).
let onSpeechStart: (() => void) | null = null;

/** Says one line once. Resolves true when the phone actually started talking. */
function sayOnce(text: string, sp: Speaker | null): Promise<boolean> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (sp?.voice) {
      u.voice = sp.voice;
      u.lang = sp.voice.lang;
    } else {
      u.lang = "en-US";
    }
    if (sp) {
      u.pitch = sp.pitch;
      u.rate = sp.rate;
    }
    let started = false;
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(noStart);
      clearTimeout(guard);
      resolve(ok);
    };
    // Nothing within 2 seconds: this voice isn't working on this phone.
    const noStart = setTimeout(() => {
      if (!started) {
        speechSynthesis.cancel();
        finish(false);
      }
    }, 2000);
    // Phones sometimes never fire onend; don't let one stuck line freeze the broadcast.
    const guard = setTimeout(() => finish(started), 4000 + text.split(/\s+/).length * 500);
    u.onstart = () => {
      started = true;
      clearTimeout(noStart);
      onSpeechStart?.();
    };
    u.onend = () => finish(started);
    u.onerror = () => finish(started);
    if (speechSynthesis.paused) speechSynthesis.resume(); // iPhones can leave the engine paused after the screen dims
    speechSynthesis.speak(u);
  });
}

/** Says a line in the announcer's voice; if that voice stays silent, falls back to the phone's default voice for good. */
async function speak(line: CallLine, cast: Record<Voice, Speaker>): Promise<void> {
  if (typeof speechSynthesis === "undefined" || !line.text) return;
  const sp = cast[line.voice] ?? cast.pbp;
  if (await sayOnce(line.text, sp)) return;
  if (!sp.voice) return;
  // Forget the voice that didn't work, for every announcer that used it.
  const bad = sp.voice;
  (Object.keys(cast) as Voice[]).forEach((k) => {
    if (cast[k].voice === bad) cast[k] = { ...cast[k], voice: null };
  });
  await new Promise((r) => setTimeout(r, 150));
  await sayOnce(line.text, { voice: null, pitch: sp.pitch, rate: sp.rate });
}

export default function LivePlayer({ code, compact = false }: { code: string; compact?: boolean }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [missing, setMissing] = useState(false);
  const [joined, setJoined] = useState(false);
  const [callsOn, setCallsOn] = useState(true);
  const [nowCalling, setNowCalling] = useState<FeedEvent | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [streamUrl, setStreamUrl] = useState("");
  const [musicOn, setMusicOn] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.7);
  const [musicNote, setMusicNote] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [voiceOk, setVoiceOk] = useState<boolean | null>(null);

  const lastId = useRef(0);
  const queue = useRef<FeedEvent[]>([]);
  const busy = useRef(false);
  const joinedRef = useRef(false);
  const callsOnRef = useRef(true);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const gain = useRef<GainNode | null>(null);
  const wired = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(0.7);
  const voiceEl = useRef<HTMLAudioElement | null>(null);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const cast = useRef<Partial<Record<Commentary, Record<Voice, Speaker>>>>({});
  const castFor = (style: unknown) => (cast.current[toCommentary(style)] ??= castVoices(toCommentary(style)));
  const eventsRef = useRef<FeedEvent[]>([]);
  eventsRef.current = events;
  onSpeechStart = () => setVoiceOk(true);

  const tracksRef = useRef<Track[]>([]);
  const trackIndexRef = useRef(0);
  tracksRef.current = tracks;
  trackIndexRef.current = trackIndex;
  callsOnRef.current = callsOn;
  volumeRef.current = musicVolume;

  /* ---------- Music level (Web Audio gain when possible; iPhones ignore audio.volume) ---------- */
  const level = useCallback((target: number, ms = 600) => {
    const el = audioEl.current;
    if (!el) return;
    if (gain.current && ctx.current && wired.current === el) {
      const g = gain.current.gain;
      const now = ctx.current.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(target, now + ms / 1000);
      return;
    }
    el.volume = Math.max(0, Math.min(1, target));
  }, []);

  const canDuck = () => {
    const el = audioEl.current;
    if (!el) return false;
    if (gain.current && wired.current === el) return true;
    const before = el.volume;
    el.volume = before === 0.5 ? 0.6 : 0.5;
    const works = el.volume !== before;
    el.volume = before;
    return works;
  };

  /* ---------- The call: duck, chime, voices, back up ---------- */
  const chime = useCallback(async () => {
    const ac = ctx.current;
    if (!ac) return;
    const t = ac.currentTime;
    [660, 880, 1320].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0, t + i * 0.16);
      g.gain.linearRampToValueAtTime(0.22, t + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.5);
      o.connect(g).connect(ac.destination);
      o.start(t + i * 0.16);
      o.stop(t + i * 0.16 + 0.55);
    });
    await sleep(800);
  }, []);

  /* ---------- Recorded announcer voices ---------- */
  // These play through one ordinary audio player, unlocked by the join tap. Web Audio (the chime) is muted by
  // an iPhone's silent switch and can be cut off when the phone's own voice speaks; an audio player is not.
  const unlockVoice = () => {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "playback";
    } catch {}
    if (voiceEl.current) return;
    const el = new Audio();
    voiceEl.current = el;
    const url = URL.createObjectURL(silence());
    el.src = url;
    el.play().catch((e: Error) => e.name === "NotAllowedError" && (voiceEl.current = null)); // still locked: the next tap tries again
  };

  const loadRecordings = (ev: FeedEvent): Promise<(Blob | null)[]> => {
    const have = new Set(ev.audio ?? []);
    return Promise.all(
      ev.lines.map(async (_, i) => {
        if (!have.has(i)) return null;
        try {
          const res = await fetch(audioHref(code, ev.id, i));
          return res.ok ? new Blob([await res.arrayBuffer()], { type: "audio/mpeg" }) : null;
        } catch {
          return null;
        }
      }),
    );
  };

  /** Plays one recorded line. Resolves true only when it really played to the end. */
  const playClip = (clip: Blob) =>
    new Promise<boolean>((resolve) => {
      const el = voiceEl.current ?? (voiceEl.current = new Audio());
      const url = URL.createObjectURL(clip);
      let last = 0;
      let stuck = 0;
      const finish = (ok: boolean) => {
        clearInterval(watch);
        el.onended = el.onerror = null;
        if (!ok) el.pause();
        URL.revokeObjectURL(url);
        resolve(ok);
      };
      // Another app or a call can stop the player without an error: nudge it, then give up after 4 seconds.
      const watch = setInterval(() => {
        if (el.currentTime > last) {
          last = el.currentTime;
          stuck = 0;
          return;
        }
        if (++stuck >= 8) return finish(false);
        if (el.paused && !el.ended) el.play().catch(() => {});
      }, 500);
      el.onended = () => finish(true);
      el.onerror = () => finish(false);
      el.src = url;
      el.play().catch((e: Error) => e.name === "NotAllowedError" && finish(false));
    });

  const drain = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      while (queue.current.length) {
        const ev = queue.current.shift()!;
        setNowCalling(ev);
        if (!joinedRef.current || !callsOnRef.current) continue;
        const el = audioEl.current;
        const playing = el && !el.paused;
        const duck = playing && canDuck();
        if (playing) {
          if (duck) level(DUCK_LEVEL * volumeRef.current);
          else el!.pause();
          await sleep(650);
        }
        // Fetch the recorded voices while the chime plays.
        const recordings = loadRecordings(ev);
        await chime();
        const clips = await recordings;
        const speakers = castFor(ev.data?.style);
        for (let li = 0; li < ev.lines.length; li++) {
          if (!callsOnRef.current) break;
          const clip = clips[li];
          if (clip && (await playClip(clip))) {
            setVoiceOk(true);
            await sleep(120);
            continue;
          }
          if (clip) setVoiceOk(false); // shows the help card; cleared if the phone's own voice takes over
          await speak(ev.lines[li], speakers); // no recording: the phone's own voice
          await sleep(180);
        }
        if (playing && el) {
          if (duck) level(volumeRef.current, 1200);
          else el.play().catch(() => {});
        }
      }
    } finally {
      busy.current = false;
      setTimeout(() => {
        if (!busy.current) setNowCalling(null);
      }, 6000);
    }
  }, [chime, level]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Feed polling ---------- */
  useEffect(() => {
    let stop = false;
    let first = true;
    const tick = async () => {
      try {
        const f = await getFeed(code, lastId.current);
        if (stop) return;
        if (!f) {
          setMissing(true);
          return;
        }
        setOffline(false);
        setFeed(f);
        if (f.events.length) {
          lastId.current = f.events[f.events.length - 1].id;
          setEvents((prev) => [...prev, ...f.events].slice(-80));
          // Calls made before you tuned in are shown, not read out.
          if (!first) {
            queue.current.push(...f.events);
            drain();
          }
        }
        first = false;
      } catch {
        if (!stop) setOffline(true);
      }
      if (!stop) setTimeout(tick, document.hidden ? POLL_MS * 2 : POLL_MS);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [code, drain]);

  /* ---------- Join (must be a tap: phones only allow sound after one) ---------- */
  // Everything that needs the tap happens synchronously first: iPhones only unlock the voice
  // when speechSynthesis.speak() runs inside the tap itself, before any await.
  const join = () => {
    joinedRef.current = true;
    setJoined(true);
    setVoiceOk(null);
    unlockVoice();
    const last = eventsRef.current[eventsRef.current.length - 1];
    // With recordings to play, leave the phone's own voice alone: on iPhones it can cut the recording off.
    if (last?.audio?.length) {
      cast.current = {};
    } else if (typeof speechSynthesis !== "undefined") {
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      cast.current = {};
      speechSynthesis.onvoiceschanged = () => (cast.current = {});
      // A silent line in the phone's default voice unlocks the backup voice inside the tap.
      // (Calls play as recorded announcer voices; the phone's voice is only used if a recording is missing.)
      const hello = new SpeechSynthesisUtterance("Golf Buddy live.");
      hello.lang = "en-US";
      hello.volume = 0;
      hello.onstart = () => setVoiceOk(true);
      speechSynthesis.speak(hello);
      // No start within a few seconds means the phone blocked or muted the voice.
      setTimeout(() => setVoiceOk((ok) => (ok ? ok : false)), 3500);
    } else {
      setVoiceOk(false);
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!ctx.current && AC) ctx.current = new AC();
      ctx.current?.resume().catch(() => {});
    } catch {}
    // Read the latest call so you hear where the round stands right away.
    if (last) {
      queue.current.push(last);
      drain();
    }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request("screen")
      .then((w) => (wake.current = w))
      .catch(() => {});
  };

  /** Reads one call again (a tap, so it also works when the phone blocked the automatic voice). */
  const replay = (ev: FeedEvent) => {
    if (!joinedRef.current) return join();
    queue.current = [];
    unlockVoice();
    ctx.current?.resume().catch(() => {});
    if (ev.audio?.length || typeof speechSynthesis === "undefined") {
      queue.current.push(ev);
      drain();
      return;
    }
    speechSynthesis.cancel();
    // Speaking right after cancel() is sometimes dropped on iPhones; the default voice goes first, inside the tap.
    const first = new SpeechSynthesisUtterance(ev.headline || "Here's the call.");
    first.lang = "en-US";
    first.onstart = () => setVoiceOk(true);
    speechSynthesis.speak(first);
    setTimeout(() => {
      queue.current.push({ ...ev, headline: ev.headline });
      drain();
    }, 300);
  };

  // Keep the screen awake again after the phone comes back to this tab.
  useEffect(() => {
    const again = async () => {
      if (document.visibilityState !== "visible" || !joinedRef.current) return;
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        wake.current = (await nav.wakeLock?.request("screen")) ?? null;
      } catch {}
      ctx.current?.resume().catch(() => {});
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      voiceEl.current?.pause();
      wake.current?.release().catch(() => {});
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, []);

  /* ---------- Music ---------- */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MUSIC_KEY);
      if (saved) setStreamUrl(saved);
    } catch {}
  }, []);
  useEffect(() => {
    if (!streamUrl && feed?.musicUrl) setStreamUrl(feed.musicUrl);
  }, [feed?.musicUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const wire = (el: HTMLAudioElement, local: boolean) => {
    // Web Audio gain works for songs from the phone. Remote streams without CORS would go silent
    // through Web Audio, so those use plain volume (or pause during calls on iPhones).
    if (!local || !ctx.current || wired.current === el) return;
    try {
      const src = ctx.current.createMediaElementSource(el);
      const g = ctx.current.createGain();
      g.gain.value = volumeRef.current;
      src.connect(g).connect(ctx.current.destination);
      gain.current = g;
      wired.current = el;
    } catch {}
  };

  const playSource = async (url: string, local: boolean) => {
    if (!joinedRef.current) join();
    audioEl.current?.pause();
    const el = new Audio();
    el.preload = "auto";
    el.src = url;
    el.onended = () => {
      if (!local || !tracksRef.current.length) return;
      const next = (trackIndexRef.current + 1) % tracksRef.current.length;
      setTrackIndex(next);
      playSource(tracksRef.current[next].url, true);
    };
    el.onerror = () => setMusicNote(local ? "That song would not play on this phone." : "That stream would not play. Try a direct MP3 or stream link.");
    audioEl.current = el;
    wire(el, local);
    if (wired.current !== el) el.volume = volumeRef.current;
    try {
      await el.play();
      setMusicOn(true);
      setMusicNote(null);
    } catch {
      setMusicNote("Tap play again; the phone blocked the music.");
    }
  };

  const pickSongs = (files: FileList | null) => {
    if (!files?.length) return;
    tracks.forEach((t) => URL.revokeObjectURL(t.url));
    const list = Array.from(files)
      .filter((f) => f.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg)$/i.test(f.name))
      .map((f) => ({ name: f.name.replace(/\.[^.]+$/, ""), url: URL.createObjectURL(f) }));
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    setTracks(list);
    setTrackIndex(0);
    if (list[0]) playSource(list[0].url, true);
  };

  const stopMusic = () => {
    audioEl.current?.pause();
    setMusicOn(false);
  };
  const skip = () => {
    if (!tracks.length) return;
    const next = (trackIndex + 1) % tracks.length;
    setTrackIndex(next);
    playSource(tracks[next].url, true);
  };
  const setVolume = (v: number) => {
    setMusicVolume(v);
    volumeRef.current = v;
    if (!busy.current) level(v, 100);
  };

  if (missing) {
    return (
      <section className={styles.card}>
        <h2>Broadcast not found</h2>
        <p className={styles.muted}>Check the code with the scorekeeper. Broadcasts stay live for two days.</p>
      </section>
    );
  }

  const latest = [...events].reverse();
  const standings = feed?.standings;
  const onMic = COMMENTARY[toCommentary(events[events.length - 1]?.data?.style)];

  return (
    <div className={styles.scorecard}>
      {!compact && (
        <section className={styles.card}>
          <p className="eyebrow">🔴 Live · code {code}</p>
          <h2>{feed?.title ?? "Golf Buddy Live"}</h2>
          {feed?.course && <p className={styles.muted} style={{ marginTop: -4 }}>{feed.course}</p>}
          {feed?.ended && <p className={styles.holeMeta}>This round is over. The final call is below.</p>}
          {!joined ? (
            <>
              <p className={styles.muted}>Tap to tune in. Your phone will read each call out loud as the scorekeeper enters the holes. Keep this screen open.</p>
              <button type="button" className={`button ${styles.greenButton}`} onClick={join}>
                🎙️ Join the broadcast
              </button>
            </>
          ) : (
            <p className={styles.holeMeta}>
              You're tuned in. {offline ? "Connection lost; reconnecting…" : "Keep this screen open so the calls come through."}
            </p>
          )}
        </section>
      )}

      {compact && !joined && (
        <button type="button" className="button button-secondary" onClick={join} style={{ marginBottom: 12 }}>
          🔊 Play the calls on this phone too
        </button>
      )}

      {joined && voiceOk === false && (
        <section className={styles.card} role="alert" style={{ borderColor: "#dc2626" }}>
          <h2>🔇 Can't hear the announcers?</h2>
          <p className={styles.muted} style={{ marginTop: 0 }}>
            Turn the volume up, flip the ring/silent switch off silent, and check the phone isn't on a Bluetooth device you can't hear. Then tap the button.
          </p>
          <button type="button" className={`button ${styles.greenButton}`} onClick={() => replay(eventsRef.current[eventsRef.current.length - 1] ?? { id: 0, kind: "shout", hole: null, headline: "Test", lines: [{ voice: "pbp", text: "Testing, one two. You're live with Golf Buddy." }], at: "" })}>
            🔊 Test the voice
          </button>
          <p className={styles.holeMeta} style={{ marginBottom: 0 }}>
            {typeof speechSynthesis === "undefined"
              ? "This browser has no text-to-speech. Try Safari on iPhone or Chrome on Android."
              : `This phone lists ${speechSynthesis.getVoices().length} voices. Announcer voice: ${castFor(events[events.length - 1]?.data?.style).pbp.voice?.name ?? "phone default"}.`}
          </p>
        </section>
      )}

      {nowCalling && (
        <section className={styles.card} aria-live="polite" style={{ borderColor: "var(--green)" }}>
          <p className="eyebrow">On the call</p>
          <h2>{nowCalling.headline}</h2>
          {nowCalling.lines.map((l, i) => (
            <p key={i} style={{ margin: "6px 0" }}>
              <strong>{speakerName(nowCalling.data?.style, l.voice)}:</strong> {l.text}
            </p>
          ))}
        </section>
      )}

      {joined && (
        <section className={styles.card}>
          <h2>Music</h2>
          <p className={styles.muted} style={{ marginTop: -4 }}>
            The music fades down for every call and comes back up after. Pick songs saved on this phone, or play a stream link.
          </p>
          <div className={styles.chips}>
            <label className={styles.chip} style={{ display: "inline-flex", alignItems: "center" }}>
              🎵 Pick songs
              <input type="file" accept="audio/*" multiple hidden onChange={(e) => pickSongs(e.target.files)} />
            </label>
            {musicOn ? (
              <button type="button" className={styles.chip} onClick={stopMusic}>
                ⏸ Stop music
              </button>
            ) : (
              (tracks.length > 0 || streamUrl) && (
                <button
                  type="button"
                  className={styles.chip}
                  onClick={() => (tracks.length ? playSource(tracks[trackIndex].url, true) : playSource(streamUrl, false))}
                >
                  ▶ Play
                </button>
              )
            )}
            {tracks.length > 1 && (
              <button type="button" className={styles.chip} onClick={skip}>
                ⏭ Skip
              </button>
            )}
          </div>
          {tracks[trackIndex] && musicOn && <p className={styles.holeMeta}>Now playing: {tracks[trackIndex].name}</p>}
          <label className={styles.field}>
            <span>Or a stream / MP3 link</span>
            <input
              className={styles.input}
              type="url"
              inputMode="url"
              placeholder="https://…"
              value={streamUrl}
              onChange={(e) => {
                setStreamUrl(e.target.value);
                try {
                  localStorage.setItem(MUSIC_KEY, e.target.value);
                } catch {}
              }}
            />
          </label>
          {streamUrl && !tracks.length && !musicOn && (
            <button type="button" className={styles.textButton} onClick={() => playSource(streamUrl, false)}>
              Play this link
            </button>
          )}
          <label className={styles.field} style={{ marginTop: 10 }}>
            <span>Music volume</span>
            <input type="range" min={0} max={1} step={0.05} value={musicVolume} onChange={(e) => setVolume(Number(e.target.value))} />
          </label>
          {musicNote && <p className={styles.error}>{musicNote}</p>}
          <label className={styles.ruleRow} style={{ marginTop: 6 }}>
            <span>Read the calls out loud</span>
            <input type="checkbox" checked={callsOn} onChange={(e) => setCallsOn(e.target.checked)} />
          </label>
        </section>
      )}

      {standings && standings.rows?.length > 0 && (
        <section className={styles.card}>
          <h2>
            {standings.label} · thru {standings.thru}
          </h2>
          {standings.teams && (
            <div className={styles.running} style={{ marginBottom: 10 }}>
              {standings.teams.map((t) => (
                <span key={t.name}>
                  {t.name}: <strong>{t.points}</strong>
                </span>
              ))}
            </div>
          )}
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <tbody>
                {standings.rows.map((r, i) => (
                  <tr key={r.name}>
                    <td>{i + 1}</td>
                    <td>
                      {r.name}
                      {r.team ? <small className={styles.muted}> · {r.team}</small> : null}
                    </td>
                    <td className={styles.num}>{r.points} pts</td>
                    {r.money !== undefined && <td className={styles.num}>{r.money}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!compact && (
        <section className={styles.card}>
          <h2>The calls</h2>
          {!latest.length && <p className={styles.muted}>Waiting for the first call from the booth…</p>}
          {latest.map((ev) => (
            <article key={ev.id} style={{ borderTop: "1px solid var(--line)", padding: "12px 0" }}>
              <strong>{ev.headline || (ev.kind === "shout" ? "From the cart" : "Update")}</strong>
              <small className={styles.muted}> · {new Date(ev.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>{" "}
              <button type="button" className={styles.textButton} onClick={() => replay(ev)} aria-label={`Play the call: ${ev.headline ?? "update"}`}>
                🔊 Play
              </button>
              {ev.lines.map((l, i) => (
                <p key={i} style={{ margin: "6px 0" }}>
                  <span className={styles.muted}>{speakerName(ev.data?.style, l.voice)}:</span> {l.text}
                </p>
              ))}
            </article>
          ))}
          <p className={styles.holeMeta} style={{ marginTop: 10 }}>
            {onMic.name
              ? `On the mic: ${onMic.name}. An AI announcer who only knows`
              : `In the booth: ${(["pbp", "color", "desk"] as Voice[]).map((v) => `${speakerName("booth", v)} (${VOICE_ROLES[v]})`).join(", ")}. AI announcers; they only know`}{" "}
            what the scorekeeper enters.
          </p>
        </section>
      )}
    </div>
  );
}
