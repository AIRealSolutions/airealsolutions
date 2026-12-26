"use client";

import { useState } from "react";
import Visibility from "../../Visibility";
import styles from "../../golf.module.css";

export default function RoundVisibility({ id, initial }: { id: string; initial: boolean }) {
  const [isPublic, setPublic] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = async (v: boolean) => {
    if (v === isPublic) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/golf/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fn: "golf_round_visibility", p: { id, public: v } }),
      });
      const r = (await res.json()) as { error?: string };
      if (r.error) throw new Error(r.error);
      setPublic(v);
    } catch (e) {
      setError(e instanceof TypeError ? "No connection. Try again." : (e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div style={{ marginTop: 18 }}>
      <Visibility isPublic={isPublic} onChange={change} disabled={busy} />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
