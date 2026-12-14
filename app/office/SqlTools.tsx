"use client";
// SQL made easy to move: every SQL block gets "Copy" and "Open in <database>" (copies, then opens that project's
// Supabase SQL editor, pre-filled when the SQL is short enough to fit in the link). The repository's docs/*.sql
// references can be browsed and sent the same way. Nothing here runs SQL: the owner pastes and presses Run.
import { useEffect, useMemo, useState } from "react";
import styles from "./office.module.css";
import { api } from "../factory/connections/session";
import { SUPABASE_URL } from "./lib/client";
import { LinkedText } from "./LinkedText";

export type DbTarget = { label: string; ref: string; keys: string[] };

const PLATFORM_REF = SUPABASE_URL.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] || "xqdsmbyealtammgmpsqe";
/** The one database behind the Office, the Factory and Golf Buddy (every docs/*.sql file was written for it). */
export const PLATFORM_DB: DbTarget = { label: "AI Real Solutions platform (Office, Factory, Golf Buddy)", ref: PLATFORM_REF, keys: ["office", "platform", "factory", "golf", "golfbuddy", "airealsolutions", PLATFORM_REF] };

const RISKY = /\b(drop\s+(table|schema|function|policy|view|column|index|trigger|type)|truncate|delete\s+from|alter\s+table\s+\S+\s+drop|revoke|disable\s+row\s+level\s+security)\b/i;
const URL_LIMIT = 7000;
const editorUrl = (ref: string, sql?: string) => {
  const base = `https://supabase.com/dashboard/project/${ref}/sql/new`;
  if (!sql) return base;
  const enc = encodeURIComponent(sql);
  return enc.length <= URL_LIMIT ? `${base}?content=${enc}` : base;
};

/** A "-- database: x" or "-- project: <ref>" line at the top of the SQL picks the target. */
function pickTarget(sql: string, targets: DbTarget[]): number {
  const m = sql.match(/^\s*--\s*(?:database|db|project|target)\s*:\s*([^\n]+)/im);
  if (!m) return 0;
  const want = m[1].trim().toLowerCase();
  const i = targets.findIndex((t) => t.keys.some((k) => want.includes(k.toLowerCase())) || want.includes(t.label.toLowerCase()));
  return i < 0 ? 0 : i;
}

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
  try {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch { return false; }
}

export function SqlBlock({ sql, title, about, targets = [PLATFORM_DB] }: { sql: string; title?: string; about?: string; targets?: DbTarget[] }) {
  const list = targets.length ? targets : [PLATFORM_DB];
  const listKey = list.map((t) => t.ref).join(",");
  const [target, setTarget] = useState(() => pickTarget(sql, list));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-pick only when the SQL or the set of databases changes
  useEffect(() => setTarget(pickTarget(sql, list)), [sql, listKey]);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(sql.length < 1500);
  const db = list[Math.min(target, list.length - 1)];
  const risky = RISKY.test(sql);
  const fits = encodeURIComponent(sql).length <= URL_LIMIT;
  const lines = sql.split("\n").length;

  const doCopy = async () => setMsg((await copy(sql)) ? "Copied. Paste it with Ctrl+V (⌘V on a Mac)." : "Could not copy: select the SQL and copy it by hand.");
  const doOpen = async () => {
    const ok = await copy(sql);
    window.open(editorUrl(db.ref, sql), "_blank", "noopener,noreferrer");
    setMsg(fits
      ? `Opened the SQL editor for ${db.label}. The SQL should be filled in${ok ? "; if the editor is empty, click in it and paste with Ctrl+V (⌘V) — it's copied" : ""}. Read it, then press Run.`
      : `Opened the SQL editor for ${db.label}. ${ok ? "The SQL is copied: click in the editor, paste with Ctrl+V (⌘V), then press Run." : "Copy the SQL by hand and paste it there."}`);
  };

  return (
    <div className={styles.sqlBlock}>
      <div className={styles.sqlHead}>
        <strong>🗄 {title || "SQL"}</strong>
        <small className={styles.muted}>{lines} line{lines === 1 ? "" : "s"}</small>
        {risky && <span className={styles.sqlRisk} title="Contains DROP, DELETE, TRUNCATE or similar">⚠ Changes or removes data — read before running</span>}
      </div>
      {about && <small className={styles.muted}>{about}</small>}
      <pre className={styles.sqlCode} style={open ? undefined : { maxHeight: 110 }} onClick={() => setOpen(true)}>{sql}</pre>
      {!open && <button type="button" className={styles.linkButton} onClick={() => setOpen(true)}>Show all {lines} lines</button>}
      <div className={styles.sqlActions}>
        {list.length > 1 ? (
          <label className={styles.sqlTarget}>Database
            <select value={target} onChange={(e) => setTarget(Number(e.target.value))}>{list.map((t, i) => <option key={t.ref + i} value={i}>{t.label}</option>)}</select>
          </label>
        ) : <small className={styles.muted}>Database: {db.label}</small>}
        <button type="button" className="button button-secondary" onClick={doCopy}>Copy SQL</button>
        <button type="button" className="button button-primary" onClick={doOpen}>Open in SQL editor ↗</button>
      </div>
      {msg && <small className={styles.sqlMsg} role="status">{msg}</small>}
    </div>
  );
}

/** A docs/<file>.sql reference: a chip that loads the file into a SqlBlock. */
export function SqlRef({ file, targets }: { file: string; targets?: DbTarget[] }) {
  const [doc, setDoc] = useState<{ sql: string; about: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (doc) { setDoc(null); return; }
    setBusy(true); setErr("");
    try { setDoc(await api<{ sql: string; about: string }>(`/api/office/sql-docs?file=${encodeURIComponent(file)}`)); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not load it."); }
    finally { setBusy(false); }
  };
  return (
    <>
      <button type="button" className={styles.sqlChip} onClick={load} disabled={busy} title="Show this SQL with Copy and Open buttons">📄 docs/{file}{busy ? " …" : doc ? " ▴" : " ▾"}</button>
      {err && <small className={styles.overdue}> {err}</small>}
      {doc && <SqlBlock sql={doc.sql} title={`docs/${file}`} about={doc.about} targets={targets} />}
    </>
  );
}

// ---- text with SQL in it ------------------------------------------------------------------------------------

const FENCE = /```([\w-]*)[^\S\n]*\n([\s\S]*?)```/g;
const SQLISH = /^\s*(--|select|insert|update|delete|create|alter|drop|grant|revoke|with|begin|truncate|comment on|do \$\$)/i;
const DOC_REF = /\bdocs\/([\w.-]+\.sql)\b/g;

function TextWithRefs({ text, targets }: { text: string; targets?: DbTarget[] }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(DOC_REF)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<LinkedText key={`t${at}`} text={text.slice(last, at)} />);
    out.push(<SqlRef key={`r${at}`} file={m[1]} targets={targets} />);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(<LinkedText key="end" text={text.slice(last)} />);
  return <>{out}</>;
}

/** Agent replies and notes: links clickable, ```sql blocks and docs/*.sql references ready to copy and open. */
export function RichText({ text, targets }: { text: string; targets?: DbTarget[] }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(FENCE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<TextWithRefs key={`t${at}`} text={text.slice(last, at)} targets={targets} />);
    const lang = m[1].toLowerCase();
    const body = m[2].replace(/\n$/, "");
    if (["sql", "pgsql", "postgres", "postgresql", "psql", "plpgsql"].includes(lang) || (!lang && SQLISH.test(body))) out.push(<SqlBlock key={`s${at}`} sql={body} targets={targets} />);
    else out.push(<pre key={`c${at}`} className={styles.sqlCode}>{body}</pre>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(<TextWithRefs key="end" text={text.slice(last)} targets={targets} />);
  return <>{out}</>;
}

/** Every ```sql block in a piece of text. */
export function findSql(text: string): string[] {
  return [...text.matchAll(FENCE)].filter((m) => ["sql", "pgsql", "postgres", "postgresql", "psql", "plpgsql"].includes(m[1].toLowerCase()) || (!m[1] && SQLISH.test(m[2]))).map((m) => m[2].replace(/\n$/, ""));
}

// ---- the library of docs/*.sql ------------------------------------------------------------------------------

type DocFile = { name: string; about: string; group: string; bytes: number };

export function SqlLibrary({ targets, suggest = "" }: { targets?: DbTarget[]; suggest?: string }) {
  const [files, setFiles] = useState<DocFile[] | null>(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("");
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!shown || files) return;
    api<{ files: DocFile[] }>("/api/office/sql-docs").then((d) => setFiles(d.files), (e) => setErr(e instanceof Error ? e.message : "Could not load the SQL library."));
  }, [shown, files]);
  // Files whose name shares a word with the item come first.
  const words = useMemo(() => suggest.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3), [suggest]);
  const list = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const rows = (files || []).filter((x) => !f || x.name.includes(f) || x.about.toLowerCase().includes(f));
    const score = (x: DocFile) => words.filter((w) => x.name.includes(w) || x.about.toLowerCase().includes(w)).length;
    return [...rows].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  }, [files, filter, words]);

  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <h2>SQL library</h2>
        <button type="button" className={styles.linkButton} onClick={() => setShown((v) => !v)}>{shown ? "Hide" : "Show"}</button>
      </div>
      <p className={styles.muted}>The SQL scripts in your repo (<code>docs/*.sql</code>). Open one, check the database, then Copy or Open in SQL editor and press Run there.</p>
      {shown && (
        <>
          {err && <div className={styles.alert} role="alert">{err}</div>}
          <input className={styles.sqlFilter} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter: office, golfbuddy, reminder…" aria-label="Filter SQL files" />
          {files == null && !err && <p className={styles.muted}>Loading…</p>}
          {files && !list.length && <p className={styles.muted}>No file matches.</p>}
          <ul className={styles.sqlList}>
            {list.map((f) => (
              <li key={f.name}>
                <SqlRef file={f.name} targets={targets} />
                <small className={styles.muted}>{f.group} · {(f.bytes / 1024).toFixed(1)} KB{f.about ? ` · ${f.about.slice(0, 140)}${f.about.length > 140 ? "…" : ""}` : ""}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
