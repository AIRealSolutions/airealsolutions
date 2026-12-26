"use client";

// Control panel → Add a course. Snap the scorecard, the AI reads it, you check the numbers, save.
// 27-hole clubs: pick which nines are played together; each pair becomes its own 18-hole course.
import { useState } from "react";
import { golfRpc } from "../lib/api";
import { currentGroup } from "../lib/group";
import {
  SLOTS,
  combo,
  defaultPairs,
  eighteen,
  guessTeeMap,
  nine,
  problems,
  ratingTee,
  type CardReading,
  type CourseDraft,
  type TeeMap,
} from "../lib/card";
import styles from "../golf.module.css";

type Photo = { preview: string; data: string };
type Saved = { name: string; id?: number; error?: string; exists?: boolean; updated?: boolean };

const MAX_SIDE = 1800;

/** Shrinks a photo to a JPEG the server and the AI handle well. */
async function shrink(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("That photo could not be opened. Try taking it again."));
      el.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/jpeg", 0.85);
    return { preview, data: preview.split(",")[1] };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const SLOT_LABEL = { black: "Black", blue: "Blue", white: "White" } as const;

export default function ScanCard({ pin }: { pin: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [reading, setReading] = useState<CardReading | null>(null);
  const [map, setMap] = useState<TeeMap>({ black: "", blue: "", white: "" });
  const [mode, setMode] = useState<"18" | "nines">("18");
  const [pairs, setPairs] = useState<string[]>([]); // "a|b" section indexes
  const [singleNines, setSingleNines] = useState<number[]>([]);
  const [rating, setRating] = useState("");
  const [slope, setSlope] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [replace, setReplace] = useState(false);
  // 27-hole clubs rate each pair of nines on its own; blank = the rating above.
  const [perCourse, setPerCourse] = useState<Record<string, { rating: string; slope: string }>>({});
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved[]>([]);

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    try {
      const shrunk = await Promise.all(Array.from(files).slice(0, 4 - photos.length).map(shrink));
      setPhotos((p) => [...p, ...shrunk].slice(0, 4));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const read = async () => {
    setBusy("read");
    setError(null);
    setSaved([]);
    try {
      const res = await fetch("/api/golf/scan-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, group: await currentGroup(), images: photos.map((p) => ({ mediaType: "image/jpeg", data: p.data })) }),
      });
      const body = (await res.json().catch(() => ({}))) as { reading?: CardReading; error?: string };
      if (!res.ok || !body.reading) throw new Error(body.error || "The card could not be read.");
      const r = body.reading;
      if (!r.sections?.length) throw new Error("No holes were found in these photos. Try a closer, flatter photo of the hole rows.");
      const m = guessTeeMap(r.tees ?? []);
      const rt = ratingTee(r.tees ?? [], m);
      setReading(r);
      setMap(m);
      setCity(r.city ?? "");
      setState(r.state ?? "");
      setRating(rt?.rating ? String(rt.rating) : "");
      setSlope(rt?.slope ? String(rt.slope) : "");
      const nines = r.sections.length >= 3 || (r.sections.length === 2 && r.sections.every((s) => s.holes[0]?.number === 1));
      setMode(nines ? "nines" : "18");
      setPairs(defaultPairs(r.sections).map(([a, b]) => `${a}|${b}`));
      setSingleNines([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  /* ---------- Edits to the reading ---------- */
  const editHole = (si: number, hi: number, field: "par" | "handicap", value: string) =>
    setReading((r) => {
      if (!r) return r;
      const sections = r.sections.map((s, i) =>
        i !== si ? s : { ...s, holes: s.holes.map((h, j) => (j !== hi ? h : { ...h, [field]: Number(value) || 0 })) },
      );
      return { ...r, sections };
    });
  const editYards = (si: number, hi: number, tee: string, value: string) =>
    setReading((r) => {
      if (!r) return r;
      const sections = r.sections.map((s, i) =>
        i !== si
          ? s
          : {
              ...s,
              holes: s.holes.map((h, j) => {
                if (j !== hi) return h;
                const others = h.yards.filter((y) => y.tee !== tee);
                return { ...h, yards: [...others, { tee, yards: Number(value) || 0 }] };
              }),
            },
      );
      return { ...r, sections };
    });

  const courses: CourseDraft[] = !reading
    ? []
    : mode === "18"
      ? [eighteen(reading, map)]
      : [
          ...pairs.map((p) => {
            const [a, b] = p.split("|").map(Number);
            return combo(reading, reading.sections[a], reading.sections[b], map);
          }),
          ...singleNines.map((i) => nine(reading, reading.sections[i], map)),
        ];

  const save = async () => {
    if (!reading) return;
    const blocked = courses.flatMap((c) => problems(c).map((p) => `${c.name}: ${p}`));
    if (!courses.length) return setError("Pick at least one course to save.");
    if (blocked.length) return setError(blocked.slice(0, 6).join(" "));
    setBusy("save");
    setError(null);
    const results: Saved[] = [];
    for (const c of courses) {
      try {
        const r = await golfRpc<{ id?: number; error?: string; exists?: boolean; updated?: boolean }>("golf_admin_save_course", {
          p_pin: pin,
          p: {
            name: c.name,
            location: reading.courseName,
            city,
            state,
            rating: perCourse[c.key]?.rating.trim() || rating,
            slope: perCourse[c.key]?.slope.trim() || slope,
            replace,
            holes: c.holes,
          },
        });
        results.push({ name: c.name, ...r });
      } catch (e) {
        results.push({ name: c.name, error: (e as Error).message });
      }
    }
    setSaved(results);
    setBusy(null);
  };

  const teeNames = (reading?.tees ?? []).map((t) => t.name);
  const shownTees = teeNames.filter((t) => Object.values(map).includes(t));

  return (
    <>
      <section className={styles.card}>
        <h2>Add a course from its scorecard</h2>
        <p className={styles.muted}>
          Take a photo of each side of the card (flat, in good light, hole rows in focus). The AI reads the pars, handicaps and yardages; you check them before anything is saved.
        </p>
        <div className={styles.chips}>
          <label className={styles.chip} style={{ display: "inline-flex", alignItems: "center" }}>
            📷 Take a photo
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => addPhotos(e.target.files)} />
          </label>
          <label className={styles.chip} style={{ display: "inline-flex", alignItems: "center" }}>
            🖼️ Choose photos
            <input type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
          </label>
        </div>
        {photos.length > 0 && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            {photos.map((p, i) => (
              <div key={i} style={{ position: "relative" }}>
                <img src={p.preview} alt={`Scorecard photo ${i + 1}`} style={{ width: 120, height: 90, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)" }} />
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label={`Remove photo ${i + 1}`}
                  style={{ position: "absolute", top: 2, right: 2 }}
                  onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {error && <p className={styles.error}>{error}</p>}
        <button type="button" className={`button ${styles.greenButton}`} disabled={!photos.length || busy !== null} onClick={read}>
          {busy === "read" ? "Reading the card… (up to a minute)" : reading ? "Read it again" : "Read the card"}
        </button>
      </section>

      {reading && (
        <section className={styles.card}>
          <h2>Check what was read</h2>
          {reading.notes && <p className={styles.waiting}>⚠️ {reading.notes}</p>}
          <label className={styles.field}>
            <span>Course name</span>
            <input className={styles.input} value={reading.courseName} maxLength={200} onChange={(e) => setReading({ ...reading, courseName: e.target.value })} />
          </label>
          <div className={styles.grid2} style={{ gap: 12 }}>
            <label className={styles.field}>
              <span>City</span>
              <input className={styles.input} value={city} maxLength={100} onChange={(e) => setCity(e.target.value)} />
            </label>
            <label className={styles.field}>
              <span>State</span>
              <input className={styles.input} value={state} maxLength={50} onChange={(e) => setState(e.target.value)} />
            </label>
          </div>

          <h3 style={{ marginTop: 16 }}>Tees</h3>
          <p className={styles.muted} style={{ marginTop: 0 }}>The app keeps three yardage columns. Match them to the card's tees.</p>
          {SLOTS.map((slot) => (
            <label className={styles.ruleRow} key={slot}>
              <span>{SLOT_LABEL[slot]} column</span>
              <select className={styles.select} value={map[slot]} onChange={(e) => setMap({ ...map, [slot]: e.target.value })}>
                <option value="">(none)</option>
                {teeNames.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className={styles.grid2} style={{ gap: 12, marginTop: 8 }}>
            <label className={styles.field}>
              <span>Course rating</span>
              <input className={styles.input} inputMode="decimal" value={rating} onChange={(e) => setRating(e.target.value)} placeholder="e.g. 71.2" />
            </label>
            <label className={styles.field}>
              <span>Slope</span>
              <input className={styles.input} inputMode="numeric" value={slope} onChange={(e) => setSlope(e.target.value)} placeholder="e.g. 128" />
            </label>
          </div>
          {reading.tees.length > 0 && (
            <p className={styles.holeMeta}>
              On the card: {reading.tees.map((t) => `${t.name}${t.rating ? ` ${t.rating}/${t.slope}` : ""}${t.totalYards ? ` (${t.totalYards} yds)` : ""}`).join(" · ")}
            </p>
          )}

          <h3 style={{ marginTop: 16 }}>Holes</h3>
          <p className={styles.muted} style={{ marginTop: 0 }}>Tap a number to fix it. Handicap = the men's stroke index.</p>
          {reading.sections.map((s, si) => (
            <div key={si} style={{ marginBottom: 14 }}>
              <strong>{s.name || `Nine ${si + 1}`}</strong>
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <tbody>
                    <tr>
                      <th>Hole</th>
                      {s.holes.map((h, hi) => (
                        <th key={hi} className={styles.num}>
                          {h.number}
                        </th>
                      ))}
                    </tr>
                    {(["par", "handicap"] as const).map((field) => (
                      <tr key={field}>
                        <td>{field === "par" ? "Par" : "HCP"}</td>
                        {s.holes.map((h, hi) => (
                          <td key={hi} className={styles.num}>
                            <input
                              aria-label={`${s.name} hole ${h.number} ${field}`}
                              inputMode="numeric"
                              value={h[field] || ""}
                              onChange={(e) => editHole(si, hi, field, e.target.value.replace(/\D/g, "").slice(0, 2))}
                              style={{ width: 34, textAlign: "center", border: h[field] ? "1px solid var(--line)" : "2px solid #dc2626", borderRadius: 6 }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                    {shownTees.map((tee) => (
                      <tr key={tee}>
                        <td>{tee}</td>
                        {s.holes.map((h, hi) => (
                          <td key={hi} className={styles.num}>
                            <input
                              aria-label={`${s.name} hole ${h.number} ${tee} yards`}
                              inputMode="numeric"
                              value={h.yards.find((y) => y.tee === tee)?.yards || ""}
                              onChange={(e) => editYards(si, hi, tee, e.target.value.replace(/\D/g, "").slice(0, 3))}
                              style={{ width: 42, textAlign: "center", border: "1px solid var(--line)", borderRadius: 6 }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr>
                      <td>Total par</td>
                      <td colSpan={s.holes.length} className={styles.num}>
                        {s.holes.reduce((a, h) => a + (h.par || 0), 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          <h3 style={{ marginTop: 16 }}>What to save</h3>
          <div className={styles.chips}>
            <button type="button" className={`${styles.chip} ${mode === "18" ? styles.chipOn : ""}`} onClick={() => setMode("18")}>
              One 18-hole course
            </button>
            <button type="button" className={`${styles.chip} ${mode === "nines" ? styles.chipOn : ""}`} onClick={() => setMode("nines")}>
              Nines played in pairs (27-hole club)
            </button>
          </div>
          {mode === "nines" && (
            <>
              <p className={styles.muted} style={{ marginTop: 0 }}>Each pair becomes its own course, first nine on holes 1-9. Pick the ones you play.</p>
              <div className={styles.chips}>
                {reading.sections.flatMap((a, ai) =>
                  reading.sections.map((b, bi) => {
                    if (ai === bi) return null;
                    const key = `${ai}|${bi}`;
                    const on = pairs.includes(key);
                    return (
                      <button
                        type="button"
                        key={key}
                        className={`${styles.chip} ${on ? styles.chipOn : ""}`}
                        onClick={() => setPairs(on ? pairs.filter((p) => p !== key) : [...pairs, key])}
                      >
                        {a.name}/{b.name}
                      </button>
                    );
                  }),
                )}
                {reading.sections.map((s, i) => {
                  const on = singleNines.includes(i);
                  return (
                    <button
                      type="button"
                      key={`9-${i}`}
                      className={`${styles.chip} ${on ? styles.chipOn : ""}`}
                      onClick={() => setSingleNines(on ? singleNines.filter((x) => x !== i) : [...singleNines, i])}
                    >
                      {s.name} only (9)
                    </button>
                  );
                })}
              </div>
              <p className={styles.holeMeta}>
                Handicaps for a pair: each nine's holes are ranked 1-9; the first nine gets the odd numbers and the second the even ones. Edit a course afterwards if the club allocates them differently.
              </p>
            </>
          )}

          {courses.map((c) => {
            const issues = problems(c);
            const par = c.holes.reduce((a, h) => a + h.par, 0);
            return (
              <div key={c.key} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
                <strong>{c.name || "(no name)"}</strong>
                <span className={styles.muted}>
                  {" "}
                  · {c.holes.length} holes · par {par}
                  {c.holes.some((h) => h.blue) ? ` · ${c.holes.reduce((a, h) => a + (h.blue ?? 0), 0)} yds blue` : ""}
                </span>
                <div className={styles.holeMeta}>
                  HCP: {c.holes.map((h) => h.handicap ?? "–").join(" ")}
                </div>
                {c.handicapNote && <p className={styles.holeMeta}>{c.handicapNote}</p>}
                {mode === "nines" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                    {(["rating", "slope"] as const).map((f) => (
                      <input
                        key={f}
                        className={styles.input}
                        style={{ maxWidth: 130 }}
                        inputMode={f === "rating" ? "decimal" : "numeric"}
                        aria-label={`${c.name} ${f}`}
                        placeholder={`${f === "rating" ? "Rating" : "Slope"} ${(f === "rating" ? rating : slope) || ""}`.trim()}
                        value={perCourse[c.key]?.[f] ?? ""}
                        onChange={(e) =>
                          setPerCourse({ ...perCourse, [c.key]: { ...(perCourse[c.key] ?? { rating: "", slope: "" }), [f]: e.target.value } })
                        }
                      />
                    ))}
                  </div>
                )}
                {issues.length > 0 && <p className={styles.error}>{issues.join(" ")}</p>}
              </div>
            );
          })}

          <label className={styles.ruleRow}>
            <span>Replace a course that already has this name</span>
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="button" className={`button ${styles.greenButton}`} disabled={busy !== null || !courses.length} onClick={save}>
            {busy === "save" ? "Saving…" : `Save ${courses.length === 1 ? "the course" : `${courses.length} courses`}`}
          </button>
          {saved.length > 0 && (
            <ul className={styles.list} style={{ marginTop: 12 }}>
              {saved.map((s) => (
                <li key={s.name}>
                  {s.id ? (
                    <>
                      ✅ <strong>{s.name}</strong> {s.updated ? "updated" : "added"}.{" "}
                      <a className="text-link" href="/golf/points">
                        Start a Dots round
                      </a>
                    </>
                  ) : (
                    <>
                      ❌ <strong>{s.name}</strong>: {s.error}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {saved.some((s) => s.id) && (
            <p className={styles.holeMeta}>New courses show up in the scorecards' course list within a minute.</p>
          )}
        </section>
      )}
    </>
  );
}
