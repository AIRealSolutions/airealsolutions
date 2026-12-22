"use client";

// Keeps two phones on one Dots card in step: saves my team's holes, reads the other team's.
import { useEffect, useRef, useState } from "react";
import type { Team } from "../lib/points";
import { getTeamCard, saveTeamHole, TeamCardError, unsavedHoles, type HoleEntry, type Split, type TeamCard } from "../lib/teamcard";

const POLL_MS = 4000;
const HIDDEN_POLL_MS = 15000;
const EDIT_DELAY_MS = 900;

export type SyncState = "connecting" | "ok" | "offline" | "stopped" | "closed";

export function useTeamSync(opts: {
  split: Split | null;
  holes: HoleEntry[];
  teams: Team[];
  pin: string;
  onSaved: (code: string, hole: number, text: string) => void;
  onCard: (code: string, card: TeamCard) => void;
}) {
  const [state, setState] = useState<SyncState>("connecting");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(opts);
  latest.current = opts;
  const kick = useRef<() => void>(() => {});
  const code = opts.split?.code ?? null;

  useEffect(() => {
    if (!code) return;
    let stop = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState("connecting");
    setError("");
    const later = (ms: number) => {
      clearTimeout(timer);
      if (!stop) timer = setTimeout(tick, ms);
    };
    const finish = (s: SyncState) => {
      stop = true;
      setState(s);
    };
    async function tick() {
      if (running || stop) return;
      running = true;
      try {
        const { split, holes, teams, pin } = latest.current;
        if (split?.code !== code) return;
        for (const u of unsavedHoles(holes, teams, split!)) {
          const r = await saveTeamHole(pin, code!, split!.mine, u.hole, u.side);
          if (stop) return;
          if (r.closed) return finish("closed");
          latest.current.onSaved(code!, u.hole, u.text);
        }
        const card = await getTeamCard(pin, code!);
        if (stop) return;
        latest.current.onCard(code!, card);
        if (card.closed) return finish("closed");
        setState("ok");
      } catch (e) {
        if (stop) return;
        // A bad PIN or code won't fix itself, and repeated wrong PINs would lock the whole group out.
        if (e instanceof TeamCardError && e.stop) {
          setError(e.message);
          return finish("stopped");
        }
        setState("offline");
      } finally {
        running = false;
        later(document.hidden ? HIDDEN_POLL_MS : POLL_MS);
      }
    }
    kick.current = () => later(EDIT_DELAY_MS);
    const onVisible = () => !document.hidden && later(0);
    document.addEventListener("visibilitychange", onVisible);
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
      kick.current = () => {};
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [code, attempt]);

  // Send edits soon after they are made.
  const unsaved = opts.split ? unsavedHoles(opts.holes, opts.teams, opts.split).length : 0;
  useEffect(() => {
    if (unsaved) kick.current();
  }, [unsaved, opts.holes]);

  return { state, error, unsaved, retry: () => setAttempt((n) => n + 1) };
}
