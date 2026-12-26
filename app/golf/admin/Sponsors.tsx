"use client";

// Control panel → Sponsors (the first group only): who is on the scorecard and on the air, where, and how often they were shown.
import { useEffect, useState } from "react";
import { golfRpc } from "../lib/api";
import type { Sponsor } from "../lib/sponsors";
import styles from "../golf.module.css";

type Count = { course: string; spot: "card" | "pin" | "air" | "click"; n: number; recent: number };
type Row = Sponsor & { starts: string | null; ends: string | null; active: boolean; counts: Count[] };
type Data = { sponsors: Row[]; courses: { id: number; name: string }[]; error?: string };

const SPOTS = [
  ["card", "On holes"],
  ["pin", "Closest to pin"],
  ["air", "On air"],
  ["click", "Taps"],
] as const;
const blank = { name: "", line: "", url: "", read: "", courses: null, holes: null, card: true, pin: false, air: false, starts: "", ends: "", active: true };

export default function Sponsors({ pin }: { pin: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [edit, setEdit] = useState<Row | typeof blank | null>(null);
  const [every, setEvery] = useState(true);
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (action: string, p: object = {}) => {
    setBusy(true);
    setError("");
    try {
      const r = await golfRpc<Data>("golf_sponsor_admin", { p_pin: pin, p_action: action, p });
      if (r.error) throw new Error(r.error);
      setData(r);
      setEdit(null);
    } catch (e) {
      setError(e instanceof TypeError ? "No connection. Try again." : (e as Error).message);
    }
    setBusy(false);
  };
  useEffect(() => {
    void call("get");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = (s: Row | typeof blank) => {
    setEdit(s);
    setError("");
    setEvery(!s.courses);
    setPicked(s.courses ?? []);
  };
  const courseNames = (ids: number[] | null) => (ids ? ids.map((id) => data?.courses.find((c) => c.id === id)?.name ?? "Removed course").join(", ") : "Every course");
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const on = (k: string) => f.get(k) === "on";
    if (!on("card") && !on("pin") && !on("air")) return setError("Pick at least one place to show this sponsor.");
    const holes = String(f.get("holes") ?? "").trim();
    if (holes && !/^\d{1,2}([\s,]+\d{1,2})*,?$/.test(holes)) return setError("Type hole numbers like 3, 7, 12.");
    void call("save", {
      id: edit && "id" in edit ? edit.id : null,
      ...Object.fromEntries(["name", "line", "url", "read", "starts", "ends"].map((k) => [k, f.get(k)])),
      card: on("card"), pin: on("pin"), air: on("air"), active: on("active"),
      courses: every ? null : picked,
      holes: holes ? holes.split(/[\s,]+/).filter(Boolean).map(Number) : null,
    });
  };

  const message = error && (
    <p className={styles.error} role="alert">
      {error}
    </p>
  );

  if (edit) {
    const input = (name: "name" | "line" | "url" | "starts" | "ends", label: string, max: number, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
      <label className={styles.field}>
        <span>{label}</span>
        <input className={styles.input} name={name} defaultValue={edit[name] ?? ""} maxLength={max} {...more} />
      </label>
    );
    const check = (name: "card" | "pin" | "air" | "active", label: string) => (
      <label className={styles.checkRow}>
        <input type="checkbox" name={name} defaultChecked={edit[name]} />
        <span>{label}</span>
      </label>
    );
    return (
      <section className={styles.card} style={{ maxWidth: 640 }}>
        <h2>{"id" in edit ? edit.name : "New sponsor"}</h2>
        <form onSubmit={submit}>
          {input("name", "Business name", 60, { required: true, minLength: 2 })}
          {input("line", "Short line under the name", 100)}
          {input("url", "Website", 200, { inputMode: "url", autoCapitalize: "none" })}
          <fieldset className={styles.betBox}>
            <legend>Courses</legend>
            <label className={styles.checkRow}>
              <input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} />
              <span>Every course, including ones added later</span>
            </label>
            {!every &&
              data?.courses.map((c) => (
                <label className={styles.checkRow} key={c.id}>
                  <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />
                  <span>{c.name}</span>
                </label>
              ))}
          </fieldset>
          <fieldset className={styles.betBox}>
            <legend>Where they show</legend>
            {check("card", "On the scorecard, hole by hole")}
            {check("pin", "Closest to the pin, on par 3s")}
            {check("air", "Read by the announcers in live rounds")}
          </fieldset>
          <label className={styles.field}>
            <span>Hole numbers</span>
            <input className={styles.input} name="holes" defaultValue={edit.holes?.join(", ") ?? ""} maxLength={80} inputMode="text" />
            <small className={styles.muted}>Leave empty to take turns on holes nobody has picked. Type 3, 7 to own those holes.</small>
          </label>
          <label className={styles.field}>
            <span>What the announcer says (one or two sentences)</span>
            <textarea className={styles.textarea} name="read" rows={3} maxLength={200} defaultValue={edit.read ?? ""} />
            <small className={styles.muted}>Said after &ldquo;Golf Buddy is brought to you by&rdquo; and the business name.</small>
          </label>
          <div className={styles.grid2} style={{ gap: "0 12px" }}>
            {input("starts", "First day (optional)", 10, { type: "date" })}
            {input("ends", "Last day (optional)", 10, { type: "date" })}
          </div>
          {check("active", "Running")}
          {message}
          <div className={styles.actions}>
            <button type="submit" className={`button ${styles.greenButton}`} disabled={busy}>
              {busy ? "Saving…" : "Save sponsor"}
            </button>
            <button type="button" className="button button-secondary" onClick={() => setEdit(null)}>
              Cancel
            </button>
            {"id" in edit && (
              <button
                type="button"
                className={styles.textButton}
                onClick={() => confirm(`Delete ${edit.name} and its counts? To pause it instead, untick Running.`) && void call("delete", { id: edit.id })}
              >
                Delete
              </button>
            )}
          </div>
        </form>
      </section>
    );
  }

  return (
    <div>
      <section className={styles.card}>
        <h2>Sponsors</h2>
        <p className={styles.muted}>
          These run for every group on Golf Buddy. Holes and closest to the pin count once per hole on a signed-in scorekeeper&apos;s phone. On air counts
          each announcer read.
        </p>
        {message}
        <button type="button" className={`button ${styles.greenButton}`} onClick={() => open(blank)} disabled={!data}>
          Add a sponsor
        </button>
      </section>
      {data?.sponsors.map((s) => {
        const sum = (spot: string, key: "n" | "recent", course?: string) => s.counts.filter((c) => c.spot === spot && (!course || c.course === course)).reduce((t, c) => t + c[key], 0);
        const courses = [...new Set(s.counts.map((c) => c.course))].sort();
        return (
          <section className={styles.card} key={s.id}>
            <div className={styles.holeHead}>
              <h2>{s.name}</h2>
              <button type="button" className={styles.textButton} aria-label={`Edit ${s.name}`} onClick={() => open(s)}>
                Edit
              </button>
            </div>
            <p className={styles.muted}>
              {!s.active && <strong>Paused. </strong>}
              {courseNames(s.courses)}. {s.holes ? `Holes ${s.holes.join(", ")}` : "Any open hole"}.
              {(s.starts || s.ends) && ` ${s.starts ? `From ${s.starts}` : ""}${s.ends ? `${s.starts ? " to" : "Until"} ${s.ends}` : ""}.`}
            </p>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Times shown</th>
                    {SPOTS.map(([k, label]) => (
                      <th key={k} className={styles.num}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "Last 30 days", get: (k: string) => sum(k, "recent") },
                    { label: "All time", get: (k: string) => sum(k, "n") },
                    ...courses.map((c) => ({ label: c, get: (k: string) => sum(k, "n", c) })),
                  ].map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      {SPOTS.map(([k]) => (
                        <td key={k} className={styles.num}>
                          {r.get(k)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
