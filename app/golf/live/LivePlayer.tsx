"use client";

// The listening side of Broadcast mode. Polls the live feed, and for every new call: fades the music
// down, plays a chime, reads the booth's lines in a different voice per announcer, then brings the
// music back up. Music comes from the phone (pick songs) or a stream link.
import { useCallback, useEffect, useRef, useState } from "react";
import { getFeed, VOICE_NAMES, VOICE_ROLES, type CallLine, type Feed, type FeedEvent, type Voice } from "../lib/broadcast";
import styles from "../golf.module.css";

const POLL_MS = 3000;
const DUCK_LEVEL = 0.12;
const MUSIC_KEY = "golfbuddy.live.music.v1";

type Track = { name: string; url: string };
type Speaker = { voice: SpeechSynthesisVoice | null; pitch: number; rate: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Picks a different English voice for each announcer when the phone has several. */
function castVoices(): Record<Voice, Speaker> {
  const all = typeof speechSynthesis === "undefined" ? [] : speechSynthesis.getVoices();
  const english = all.filter((v) => /^en[-_]/i.test(v.lang));
  const us = english.filter((v) => /en[-_]US/i.test(v.lang));
  const pool = (us.length >= 2 ? us : english.length ? english : all).filter((v) => !/novelty|bells|bubbles|whisper|zarvox|trinoids|bad news|good news|organ|cellos|jester|superstar|albert|wobble|boing/i.test(v.name));
  const prefer = (names: RegExp) => pool.find((v) => names.test(v.name));
  const pbp = prefer(/aaron|alex|daniel|tom|fred|evan|nathan|google us english|david|guy/i) ?? pool[0] ?? null;
  const color = prefer(/arthur|gordon|rishi|oliver|google uk english male|mark|ralph|reed/i) ?? pool.find((v) => v !== pbp) ?? pbp;
  const desk = prefer(/samantha|ava|allison|susan|zoe|karen|moira|google us english female|zira|jenny|aria/i) ?? pool.find((v) => v !== pbp && v !== color) ?? pbp;
  return {
    pbp: { voice: pbp, pitch: 1.05, rate: 1.08 },
    color: { voice: color, pitch: color === pbp ? 0.75 : 0.9, rate: 0.98 },
    desk: { voice: desk, pitch: desk === pbp ? 1.3 : 1.05, rate: 1.05 },
    host: { voice: pbp, pitch: 1, rate: 1 },
  };
}

// Set by the player: called whenever the phone really starts talking (proves the voice is unlocked).
let onSpeechStart: (() => void) | null = null;

// A silent, looping sound keeps iPhones in "media" mode, so calls play even with the ring/silent
// switch on silent and the page keeps its audio session between calls.
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

function speak(line: CallLine, cast: Record<Voice, Speaker>): Promise<void> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === "undefined" || !line.text) return resolve();
    const u = new SpeechSynthesisUtterance(line.text);
    const s = cast[line.voice] ?? cast.pbp;
    if (s.voice) u.voice = s.voice;
    u.lang = s.voice?.lang ?? "en-US";
    u.pitch = s.pitch;
    u.rate = s.rate;
    u.onstart = () => onSpeechStart?.();
    // Phones sometimes never fire onend; don't let one stuck line freeze the broadcast.
    const guard = setTimeout(resolve, 2500 + line.text.split(/\s+/).length * 480);
    u.onend = u.onerror = () => {
      clearTimeout(guard);
      resolve();
    };
    if (speechSynthesis.paused) speechSynthesis.resume(); // iPhones can leave the engine paused after the screen dims
    speechSynthesis.speak(u);
  });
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
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const cast = useRef<Record<Voice, Speaker> | null>(null);
  const keepAlive = useRef<HTMLAudioElement | null>(null);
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
        await chime();
        if (!cast.current) cast.current = castVoices();
        for (const line of ev.lines) {
          if (!callsOnRef.current) break;
          await speak(line, cast.current);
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
  }, [chime, level]);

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
    if (typeof speechSynthesis !== "undefined") {
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      cast.current = castVoices();
      speechSynthesis.onvoiceschanged = () => (cast.current = castVoices());
      const hello = new SpeechSynthesisUtterance("You're live with Golf Buddy.");
      const c = cast.current.pbp;
      if (c.voice) hello.voice = c.voice;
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
    try {
      if (!keepAlive.current) {
        const el = new Audio(SILENCE);
        el.loop = true;
        el.setAttribute("playsinline", "");
        keepAlive.current = el;
      }
      keepAlive.current.play().catch(() => {});
    } catch {}
    // Read the latest call so you hear where the round stands right away.
    const last = eventsRef.current[eventsRef.current.length - 1];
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
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    if (!cast.current) cast.current = castVoices();
    ev.lines.forEach((line) => {
      const u = new SpeechSynthesisUtterance(line.text);
      const sp = cast.current![line.voice] ?? cast.current!.pbp;
      if (sp.voice) u.voice = sp.voice;
      u.pitch = sp.pitch;
      u.rate = sp.rate;
      u.onstart = () => setVoiceOk(true);
      speechSynthesis.speak(u);
    });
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
      wake.current?.release().catch(() => {});
      keepAlive.current?.pause();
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
        </section>
      )}

      {nowCalling && (
        <section className={styles.card} aria-live="polite" style={{ borderColor: "var(--green)" }}>
          <p className="eyebrow">On the call</p>
          <h2>{nowCalling.headline}</h2>
          {nowCalling.lines.map((l, i) => (
            <p key={i} style={{ margin: "6px 0" }}>
              <strong>{VOICE_NAMES[l.voice]}:</strong> {l.text}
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
                  <span className={styles.muted}>{VOICE_NAMES[l.voice]}:</span> {l.text}
                </p>
              ))}
            </article>
          ))}
          <p className={styles.holeMeta} style={{ marginTop: 10 }}>
            In the booth: {(["pbp", "color", "desk"] as Voice[]).map((v) => `${VOICE_NAMES[v]} (${VOICE_ROLES[v]})`).join(", ")}. AI announcers; they only know what the scorekeeper enters.
          </p>
        </section>
      )}
    </div>
  );
}
