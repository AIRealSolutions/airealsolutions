"use client";

import { useEffect, useState } from "react";
import styles from "../golf/golf.module.css";

type Info = { admin: boolean; players: { id: number; name: string }[] };

async function post<T>(body: object): Promise<T> {
  const res = await fetch("/golf/me/recover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again in a minute.");
  return data as T;
}

export default function RecoverForm() {
  const [token, setToken] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [pinSaved, setPinSaved] = useState(false);
  const [player, setPlayer] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // The emailed link comes back with its token after the #. Take it out of the address bar right away.
  useEffect(() => {
    const read = () => {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const access = hash.get("access_token");
      const failed = hash.get("error_description");
      if (access || failed) window.history.replaceState(null, "", window.location.pathname);
      void run(async () => {
        if (failed) throw new Error("That link has expired or was already used. Send yourself a new one.");
        if (!access) return;
        setInfo(await post<Info>({ action: "info", token: access }));
        setToken(access);
      });
    };
    read();
  }, []);

  const signIn = (id: number) =>
    run(async () => {
      await post({ action: "player", token, player: id });
      window.location.assign("/golf/me");
    });

  const message = error && (
    <p className={styles.error} role="alert">
      {error}
    </p>
  );

  if (info) {
    return (
      <>
        {message}
        {info.admin && (
          <section className={styles.card}>
            <p className="eyebrow">Site owner</p>
            <h2>Set a new admin PIN</h2>
            {pinSaved ? (
              <>
                <p className={styles.notice} role="status">
                  Your new admin PIN is saved.
                </p>
                <a className={`button ${styles.greenButton}`} href="/golf/admin">
                  Open control panel
                </a>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (pin !== again) return setError("The two PINs don't match.");
                  void run(async () => {
                    await post({ action: "admin_pin", token, pin });
                    setPinSaved(true);
                  });
                }}
              >
                {[
                  { label: "New admin PIN (4 to 8 digits)", value: pin, set: setPin },
                  { label: "Type it again", value: again, set: setAgain },
                ].map((f) => (
                  <label key={f.label} className={styles.field}>
                    <span>{f.label}</span>
                    <input
                      className={styles.input}
                      type="password"
                      inputMode="numeric"
                      autoComplete="new-password"
                      minLength={4}
                      maxLength={8}
                      required
                      value={f.value}
                      onChange={(e) => f.set(e.target.value.replace(/\D/g, ""))}
                    />
                  </label>
                ))}
                <button type="submit" className={`button ${styles.greenButton}`} disabled={busy}>
                  Save admin PIN
                </button>
              </form>
            )}
          </section>
        )}
        {info.players.length > 0 ? (
          <section className={styles.card}>
            <p className="eyebrow">Player sign-in</p>
            <h2>{info.players.length === 1 ? `Welcome back, ${info.players[0].name}` : "Which player are you?"}</h2>
            <p className={styles.muted}>You&apos;ll be signed in, then you can choose a new PIN.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void signIn(info.players.length === 1 ? info.players[0].id : Number(player));
              }}
            >
              {info.players.length > 1 && (
                <label className={styles.field}>
                  <span>Your name</span>
                  <select className={styles.select} required value={player} onChange={(e) => setPlayer(e.target.value)}>
                    <option value="" disabled>
                      Pick your name
                    </option>
                    {info.players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button type="submit" className={`button ${styles.greenButton}`} disabled={busy}>
                Sign me in
              </button>
            </form>
          </section>
        ) : (
          !info.admin && (
            <section className={styles.card}>
              <h2>No player uses this email</h2>
              <p className={styles.muted}>Ask the organizer to add it to your player details, or to text you a sign-in code.</p>
            </section>
          )
        )}
      </>
    );
  }

  return (
    <section className={styles.card}>
      <p className="eyebrow">Golf Buddy</p>
      <h2>Forgot your PIN?</h2>
      {message}
      {sentTo ? (
        <>
          <p className={styles.notice} role="status">
            If {sentTo} is on file, a sign-in link is on its way.
          </p>
          <p className={styles.muted}>
            Open it on this phone. Nothing after a few minutes? Check your spam folder. If it still isn&apos;t there, your email may not be on your
            player details: ask the organizer for a sign-in code.
          </p>
          <button type="button" className={styles.textButton} onClick={() => setSentTo("")}>
            Use a different email
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await post({ action: "send", email });
              setSentTo(email.trim());
            });
          }}
        >
          <p className={styles.muted}>
            Enter the email on your player details and we&apos;ll send you a link to get back in. Forgot the admin PIN? Use the email you sign in to AI
            Real Solutions with.
          </p>
          <label className={styles.field}>
            <span>Email</span>
            <input className={styles.input} type="email" autoComplete="email" maxLength={120} required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button type="submit" className={`button ${styles.greenButton}`} disabled={busy}>
            {busy ? "One moment…" : "Email me a link"}
          </button>
        </form>
      )}
      <p style={{ margin: "18px 0 0" }}>
        <a className={styles.textButton} href="/golf/me">
          Back to sign in
        </a>
      </p>
    </section>
  );
}
