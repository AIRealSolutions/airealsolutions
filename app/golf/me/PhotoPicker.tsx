"use client";

// Pick a photo; the phone crops it to a small square before sending. Redrawing it also drops
// anything hidden in the file, such as where it was taken.
import { useRef, useState } from "react";
import styles from "../golf.module.css";

const SIZE = 360;

async function squareJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, SIZE, SIZE);
    // Tall photos: crop a little above the middle, where faces usually are.
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) * 0.35, side, side, 0, 0, SIZE, SIZE);
    return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

const saveMine = async (photo: string | null) => {
  const res = await fetch("/golf/me/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photo }) });
  const r = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(r.error || "Could not save the photo. Try again.");
};

/** Saves the signed-in player's own photo, unless `store` says otherwise (the control panel). */
export default function PhotoPicker({
  initial,
  name,
  store = saveMine,
  hint = "Shown on the picture people see when a live round you're playing in is shared. Anyone with that link can see it.",
}: {
  initial: string | null;
  name: string;
  store?: (photo: string | null) => Promise<void>;
  hint?: string;
}) {
  const [photo, setPhoto] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const save = async (next: string | null) => {
    await store(next);
    setPhoto(next);
    setNote({ text: next ? "Photo saved." : "Photo removed." });
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await work();
    } catch (e) {
      setNote({ error: true, text: e instanceof TypeError ? "No connection. Try again." : (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const pick = (file: File) =>
    run(async () => {
      const next = await squareJpeg(file).catch(() => {
        throw new Error("That photo could not be read. Try another one.");
      });
      await save(next);
    });

  return (
    <div className={styles.photoRow}>
      {photo ? (
        <img src={`data:image/jpeg;base64,${photo}`} alt={`Photo of ${name}`} width={84} height={84} />
      ) : (
        <span className={styles.photoBlank} aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          aria-label="Choose a photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void pick(file);
          }}
        />
        <button type="button" className={styles.chip} disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Saving…" : photo ? "Change photo" : "Add a photo"}
        </button>
        {photo && !busy && (
          <button type="button" className={styles.textButton} style={{ marginLeft: 12 }} onClick={() => void run(() => save(null))}>
            Remove
          </button>
        )}
        <small className={styles.muted} style={{ display: "block", marginTop: 6 }}>
          {hint}
        </small>
        {note && (
          <p className={note.error ? styles.error : styles.notice} role="status" style={{ margin: "8px 0 0" }}>
            {note.text}
          </p>
        )}
      </div>
    </div>
  );
}
