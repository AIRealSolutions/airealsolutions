import type { Metadata } from "next";
import { redirect } from "next/navigation";
import styles from "../golf.module.css";

export const metadata: Metadata = {
  title: "Join a live broadcast",
  description: "Enter the scorekeeper's code to hear the round called live.",
};

async function go(formData: FormData) {
  "use server";
  const code = String(formData.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (code.length === 6) redirect(`/golf/live/${code}`);
  redirect("/golf/live");
}

export default function JoinLivePage() {
  return (
    <div className={styles.wrap}>
      <section className={styles.card} style={{ maxWidth: 520, margin: "0 auto" }}>
        <p className="eyebrow">Broadcast mode</p>
        <h2>Join a live round</h2>
        <p className={styles.muted}>Enter the 6-letter code on the scorekeeper's phone.</p>
        <form action={go}>
          <label className={styles.field}>
            <span>Broadcast code</span>
            <input className={styles.input} name="code" autoComplete="off" autoCapitalize="characters" maxLength={8} required />
          </label>
          <button type="submit" className={`button ${styles.greenButton}`}>
            Tune in
          </button>
        </form>
      </section>
    </div>
  );
}
