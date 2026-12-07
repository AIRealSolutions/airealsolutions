"use client";

import { useState } from "react";

const SITE = "https://airealsolutions.com";

/** Share a start page with a group: copy the link (with a ref tag) or send it by email, text, Facebook or LinkedIn. */
export default function ShareBox({ path, title, text }: { path: string; title: string; text: string }) {
  const [group, setGroup] = useState("");
  const [copied, setCopied] = useState(false);
  const ref = group.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const url = `${SITE}${path}${ref ? `?ref=${ref}&utm_source=${ref}&utm_medium=share` : ""}`;
  const e = encodeURIComponent;
  const links = [
    { label: "Email", href: `mailto:?subject=${e(title)}&body=${e(`${text}\n\n${url}`)}` },
    { label: "Text", href: `sms:?&body=${e(`${text} ${url}`)}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${e(url)}` },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <div className="share-box">
      <strong>Share this page with your group</strong>
      <label className="field">
        Group name <small>Optional — tags sign-ups from this group, e.g. &quot;Cape Fear Realtors&quot;</small>
        <input value={group} onChange={(ev) => setGroup(ev.target.value)} placeholder="Your association, club or group" />
      </label>
      <div className="share-url"><code>{url}</code></div>
      <div className="chips">
        <button type="button" className="btn btn-small" onClick={copy}>{copied ? "Copied ✓" : "Copy link"}</button>
        {links.map((l) => (
          <a key={l.label} className="btn btn-small btn-ghost" href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{l.label}</a>
        ))}
      </div>
    </div>
  );
}
