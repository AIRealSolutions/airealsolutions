"use client";

// Broadcast mode, scorekeeper side. Go live, show the code/QR to the group, and every finished hole is
// sent to the AI booth when you move to the next hole. Shouts and the final wrap go out from here too.
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { SITE_URL, PIN_STORAGE_KEY } from "./lib/api";
import { liveHref, sendCall, startBroadcast, type CallLine, type EventKind, type Standings } from "./lib/broadcast";
import { COMMENTARY, COMMENTARY_KEYS, toCommentary, type Commentary } from "./lib/commentary";
import LivePlayer from "./live/LivePlayer";
import { unlockSound } from "./live/sound";
import Visibility from "./Visibility";
import styles from "./golf.module.css";

const HOST_KEY = "golfbuddy.broadcast.host.v1";

// `key` is what happened on that hole alone. `facts` also carries the running standings, which move on
// with every later hole, so only a changed key means the hole itself was corrected.
export type HoleCall = { facts: string; key: string; headline: string; fallback: CallLine[]; standings: Standings };

type HostState = {
  code: string;
  hostKey: string;
  roundKey: string; // which scorecard this broadcast belongs to
  sent: Record<number, string>; // hole index -> key of the call that went out
  ai: boolean;
  ended?: boolean;
  style?: Commentary;
  sound?: boolean; // play the calls on this phone too
};

type Status = { tone: "ok" | "busy" | "warn"; text: string } | null;

function load(): HostState | null {
  try {
    const raw = localStorage.getItem(HOST_KEY);
    return raw ? (JSON.parse(raw) as HostState) : null;
  } catch {
    return null;
  }
}
function save(state: HostState | null) {
  try {
    if (state) localStorage.setItem(HOST_KEY, JSON.stringify(state));
    else localStorage.removeItem(HOST_KEY);
  } catch {}
}

/**
 * Scorecards use it like this:
 *   const broadcast = useBroadcast({...});
 *   broadcast.holeDone(index)   // when leaving a finished hole
 *   {broadcast.panel}           // the card with the code, shouts and the final wrap
 */
export function useBroadcast(opts: {
  format: "wolf" | "points";
  roundKey: string;
  courseName: string;
  players: string[];
  pin: string;
  startFacts: () => string;
  holeCall: (index: number) => HoleCall | null;
  holeCount: number;
  courseId: number | null;
  playedOn: string;
  finalStandings: () => Standings;
}) {
  const [host, setHost] = useState<HostState | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [title, setTitle] = useState("");
  const [musicUrl, setMusicUrl] = useState("");
  const [shout, setShout] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [listenHere, setListenHere] = useState(false);
  const [openChoice, setOpen] = useState<boolean | null>(null); // closed until needed; open while live
  const [style, setStyle] = useState<Commentary>("booth");
  const pending = useRef<Record<number, string>>({}); // hole calls queued or on their way
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const hostRef = useRef<HostState | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const saved = load();
    // A broadcast from an older scorecard doesn't carry over to a new round.
    if (saved && saved.roundKey === opts.roundKey && !saved.ended) {
      hostRef.current = saved;
      setHost(saved);
    }
  }, [opts.roundKey]);

  // After a reload the phone needs a tap before it may play sound again; any tap on the page will do.
  useEffect(() => {
    if (!host?.sound || listenHere) return;
    const onTap = () => {
      unlockSound();
      setListenHere(true);
    };
    document.addEventListener("click", onTap, { once: true });
    return () => document.removeEventListener("click", onTap);
  }, [host?.code, host?.sound, listenHere]);

  const setSound = (on: boolean) => {
    if (on) unlockSound();
    setListenHere(on);
    if (hostRef.current) update({ ...hostRef.current, sound: on });
  };

  const update = (next: HostState | null) => {
    hostRef.current = next;
    setHost(next);
    save(next);
  };

  useEffect(() => {
    if (!host) return setQr(null);
    QRCode.toDataURL(`${SITE_URL}${liveHref(host.code)}`, { margin: 1, width: 360 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [host?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Sends calls one at a time so they arrive in order. */
  const send = useCallback(
    (kind: EventKind, call: { facts: string; headline: string; fallback: CallLine[]; standings?: Standings; hole?: number | null }, onSent?: () => void, onDone?: () => void) => {
      const h = hostRef.current;
      if (!h) return;
      chain.current = chain.current.then(async () => {
        setStatus({ tone: "busy", text: h.ai ? `${COMMENTARY[toCommentary(hostRef.current?.style)].name ?? "The booth"} is calling it…` : "Sending…" });
        try {
          const r = await sendCall({ code: h.code, hostKey: h.hostKey, kind, noAi: !h.ai, style: toCommentary(hostRef.current?.style), courseId: optsRef.current.courseId, playedOn: optsRef.current.playedOn, ...call });
          onSent?.();
          setStatus(
            r.ai || !h.ai
              ? { tone: "ok", text: `On air: ${call.headline}${r.voices ? "" : " (phone voices: recorded voices aren't set up)"}` }
              : { tone: "warn", text: `Sent without the AI booth${r.note ? `: ${r.note}` : "."}` },
          );
        } catch (e) {
          setStatus({ tone: "warn", text: `${(e as Error).message} It will try again when you next tap Next hole or send the wrap.` });
        } finally {
          onDone?.();
        }
      });
    },
    [],
  );

  const holeDone = useCallback(
    (index: number) => {
      const h = hostRef.current;
      if (!h || h.ended) return;
      const call = optsRef.current.holeCall(index);
      if (!call) return;
      const { key, ...rest } = call;
      if ((pending.current[index] ?? h.sent[index]) === key) return; // already on air or on its way
      pending.current[index] = key;
      const correction = h.sent[index] !== undefined;
      const facts = correction ? `CORRECTION: the scorekeeper fixed this hole. Call the corrected result briefly.\n${call.facts}` : call.facts;
      send(
        "hole",
        { ...rest, facts, hole: index + 1 },
        () => {
          const cur = hostRef.current;
          if (cur) update({ ...cur, sent: { ...cur.sent, [index]: key } });
        },
        () => {
          if (pending.current[index] === key) delete pending.current[index];
        },
      );
    },
    [send],
  );

  // The share card shows the two sides only once the opening call has posted, and message apps keep the
  // first picture they load, so sharing waits for it (never more than 25 seconds).
  const [cardWait, setCardWait] = useState(false);
  useEffect(() => {
    if (!cardWait) return;
    const timer = setTimeout(() => setCardWait(false), 25000);
    return () => clearTimeout(timer);
  }, [cardWait]);

  const [isPublic, setPublic] = useState(false);
  const goLive = async () => {
    unlockSound(); // must happen inside the tap
    setStarting(true);
    setStatus(null);
    try {
      let pin = opts.pin;
      try {
        pin = pin || localStorage.getItem(PIN_STORAGE_KEY) || "";
      } catch {}
      const { code, hostKey } = await startBroadcast(pin, {
        title: title.trim() || `${opts.format === "wolf" ? "Wolf" : "Dots"} at ${opts.courseName}`,
        format: opts.format,
        course: opts.courseName,
        players: opts.players,
        musicUrl: musicUrl.trim() || undefined,
        public: isPublic,
      });
      update({ code, hostKey, roundKey: opts.roundKey, sent: {}, ai: true, style, sound: true });
      setListenHere(true);
      pending.current = {};
      setCardWait(true);
      const opening = {
        facts: opts.startFacts(),
        headline: "We're live!",
        fallback: [{ voice: "pbp" as const, text: `Welcome to Golf Buddy Live from ${opts.courseName}. ${opts.players.join(", ")} are on the tee.` }],
        standings: opts.finalStandings(), // tells the share card who is on which team
      };
      send("start", opening, undefined, () => setCardWait(false));
    } catch (e) {
      setStatus({ tone: "warn", text: (e as Error).message });
    } finally {
      setStarting(false);
    }
  };

  const sendShout = () => {
    const text = shout.trim();
    if (!text) return;
    setShout("");
    send("shout", {
      facts: `The scorekeeper says: "${text.slice(0, 500)}"`,
      headline: "From the cart",
      fallback: [{ voice: "host", text: text.slice(0, 400) }],
    });
  };

  const sendWrap = () => {
    const h = hostRef.current;
    if (!h) return;
    // Any finished hole that hasn't gone out yet goes first.
    for (let i = 0; i < optsRef.current.holeCount; i++) holeDone(i);
    const s = optsRef.current.finalStandings();
    const facts = [
      `Final wrap. ${s.thru} of ${s.of} holes played.`,
      s.teams ? `Final team score: ${s.teams.map((t) => `${t.name} ${t.points}`).join(", ")}.` : "",
      `Final standings: ${s.rows.map((r, i) => `${i + 1}. ${r.name} ${r.points} points${r.money ? `, ${r.money}` : ""}`).join("; ")}.`,
    ]
      .filter(Boolean)
      .join("\n");
    send("end", { facts, headline: "That's the round!", standings: s, fallback: [{ voice: "pbp", text: `That's the round. ${s.rows[0]?.name ?? ""} finishes on top.` }] }, () => {
      const cur = hostRef.current;
      if (cur) update({ ...cur, ended: true });
    });
  };

  const share = async () => {
    if (!host) return;
    const url = `${SITE_URL}${liveHref(host.code)}`;
    try {
      if (navigator.share) await navigator.share({ title: "Golf Buddy Live", text: "Tune in to our round. The announcers call every hole:", url });
      else {
        await navigator.clipboard.writeText(url);
        setStatus({ tone: "ok", text: "Link copied." });
      }
    } catch {}
  };

  const stylePicker = (current: Commentary, pick: (s: Commentary) => void) => (
    <div className={styles.field} role="group" aria-label="Commentary style">
      <span>Who's on the mic?</span>
      <div className={styles.chips} style={{ margin: 0 }}>
        {COMMENTARY_KEYS.map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={current === key}
            className={`${styles.chip} ${current === key ? styles.chipOn : ""}`}
            onClick={() => pick(key)}
          >
            {COMMENTARY[key].label}
          </button>
        ))}
      </div>
      <small className={styles.muted}>{COMMENTARY[current].blurb}</small>
    </div>
  );

  const statusColor = status?.tone === "warn" ? "#991b1b" : status?.tone === "busy" ? "var(--muted)" : "var(--green)";

  const open = openChoice ?? Boolean(host);
  const panel = (
    // The key keeps the player running when the scorecard moves between playing and review.
    <section key="broadcast" className={styles.card}>
      <div className={styles.holeHead}>
        <h2 className={styles.foldTitle}>📣 Broadcast {host && !host.ended ? <span style={{ color: "#dc2626", fontSize: "0.9rem" }}>● LIVE</span> : null}</h2>
        <button type="button" className={styles.textButton} aria-expanded={open} aria-label={open ? "Hide broadcast" : "Open broadcast"} onClick={() => setOpen(!open)}>
          {open ? "Hide" : "Open"}
        </button>
      </div>
      {open && !host && (
        <>
          <p className={styles.muted}>
            AI announcers call every hole on everyone's phone, over their music. Go live, have the group scan the code, and keep scoring as usual.
          </p>
          {stylePicker(style, setStyle)}
          <label className={styles.field}>
            <span>Broadcast title (optional)</span>
            <input className={styles.input} maxLength={120} value={title} placeholder={`${opts.format === "wolf" ? "Wolf" : "Dots"} at ${opts.courseName}`} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span>Music stream link for everyone (optional)</span>
            <input className={styles.input} type="url" inputMode="url" value={musicUrl} placeholder="https://… (each phone can also pick its own songs)" onChange={(e) => setMusicUrl(e.target.value)} />
          </label>
          <Visibility isPublic={isPublic} onChange={setPublic} />
          <button type="button" className={`button ${styles.greenButton}`} onClick={goLive} disabled={starting}>
            {starting ? "Going live…" : "🔴 Go live"}
          </button>
        </>
      )}
      {open && host && (
        <>
          <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            {qr && <img src={qr} alt={`QR code to join broadcast ${host.code}`} width={150} height={150} style={{ borderRadius: 12, background: "#fff" }} />}
            <div>
              <p className={styles.holeMeta} style={{ margin: 0 }}>Scan, or go to {SITE_URL.replace(/^https?:\/\//, "")}/golf/live and enter:</p>
              <p style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "0.15em", margin: "4px 0" }}>{host.code}</p>
              <button type="button" className={styles.textButton} onClick={share} disabled={cardWait}>
                {cardWait ? "Getting the share card ready…" : "Share the link"}
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-pressed={listenHere}
            className={`${styles.chip} ${listenHere ? styles.chipOn : ""}`}
            style={{ marginTop: 12 }}
            onClick={(e) => {
              e.nativeEvent.stopImmediatePropagation(); // this tap decides, not the any-tap restart above
              setSound(!listenHere);
            }}
          >
            {listenHere ? "🔊 Announcers are on for this phone" : "🔇 Turn on the announcers on this phone"}
          </button>
          {status && (
            <p role="status" style={{ color: statusColor, margin: "12px 0 0" }}>
              {status.text}
            </p>
          )}
          {!host.ended && (
            <>
              <div style={{ marginTop: 14 }}>{stylePicker(toCommentary(host.style), (s) => update({ ...host, style: s }))}</div>
              <label className={styles.field}>
                <span>Say something on air</span>
                <textarea
                  className={styles.textarea}
                  maxLength={500}
                  value={shout}
                  placeholder="Beer cart's coming! · Marc just sank a 40-footer · Pressing the bet on 14"
                  onChange={(e) => setShout(e.target.value)}
                />
              </label>
              <div className={styles.chips}>
                <button type="button" className={styles.chip} onClick={sendShout} disabled={!shout.trim()}>
                  🎙️ Send to the booth
                </button>
                <button type="button" className={styles.chip} onClick={sendWrap}>
                  🏆 Send the final wrap
                </button>
              </div>
              <label className={styles.ruleRow}>
                <span>AI announcers (off = plain calls)</span>
                <input type="checkbox" checked={host.ai} onChange={(e) => update({ ...host, ai: e.target.checked })} />
              </label>
              <p className={styles.holeMeta}>Each finished hole goes on air when you tap Next hole. Fixing a hole later sends a correction. A new voice on the mic starts with the next call.</p>
            </>
          )}
          {host.ended && <p className={styles.holeMeta}>Broadcast over. Listeners can still read every call.</p>}
          <p style={{ margin: "10px 0 0" }}>
            <a className={styles.textButton} href={liveHref(host.code)} target="_blank" rel="noreferrer">
              Open the listener page
            </a>
            {" · "}
            <button
              type="button"
              className={styles.textButton}
              onClick={() => {
                if (confirm("Stop broadcasting from this phone? Listeners keep the calls so far.")) update(null);
              }}
            >
              Leave broadcast
            </button>
          </p>
        </>
      )}
      {/* Outside the part that hides, so "Hide" doesn't silence the announcers. */}
      {host && listenHere && (
        <div style={{ marginTop: 14, display: open ? undefined : "none" }}>
          <LivePlayer key={host.code} code={host.code} compact autoJoin />
        </div>
      )}
    </section>
  );

  return { live: Boolean(host && !host.ended), holeDone, panel };
}
