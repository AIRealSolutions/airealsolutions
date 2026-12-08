// Stations on the project workspace tell each other when they change the project (approve a synthesis, save an
// architecture, draft a site spec...), so buttons that depend on earlier stations unlock without a page reload.
import { useEffect, useRef } from "react";

const EVENT = "factory:project-changed";

export function notifyProjectChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** Calls `reload` when another station changes the project, and when the tab regains focus. */
export function useProjectChanged(reload: () => void) {
  const ref = useRef(reload);
  ref.current = reload;
  useEffect(() => {
    const run = () => ref.current();
    const onVisible = () => { if (document.visibilityState === "visible") run(); };
    window.addEventListener(EVENT, run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(EVENT, run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
