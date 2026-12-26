"use client";

import { useState } from "react";
import { SITE_URL } from "./lib/api";
import { groupHref } from "./lib/group";
import styles from "./golf.module.css";

export default function InviteLink({ slug, name }: { slug: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${SITE_URL}${groupHref(slug)}`;
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: name, text: `Join ${name} on Golf Buddy:`, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <div className={styles.invite}>
      <code>{url.replace(/^https?:\/\//, "")}</code>
      <button type="button" className={`button ${styles.greenButton}`} onClick={share}>
        {copied ? "Link copied" : "Share invite link"}
      </button>
    </div>
  );
}
