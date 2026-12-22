import type { Metadata } from "next";
import { redirect } from "next/navigation";
import styles from "../golf.module.css";

export const metadata: Metadata = {
  title: "Join a team card",
  description: "Enter the scorekeeper's code to keep your own team's score.",
};

async function go(formData: FormData) {
  "use server";
  const code = String(formData.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  redirect(code.length === 6 ? `/golf/team/${code}` : "/golf/team");
}

export default function JoinTeamPage() {
  return (
    <div className={styles.wrap}>
      <section className={styles.card} style={{ maxWidth: 520, margin: "0 auto" }}>
        <p className="eyebrow">Dots</p>
        <h2>Keep your team&apos;s score</h2>
        <p className={styles.muted}>The other team&apos;s scorekeeper taps &ldquo;Split the scoring&rdquo; on their card to get a 6-character code.</p>
        <form action={go}>
          <label className={styles.field}>
            <span>Team card code</span>
            <input className={styles.input} name="code" autoComplete="off" autoCapitalize="characters" maxLength={8} required />
          </label>
          <button type="submit" className={`button ${styles.greenButton}`}>
            Open the card
          </button>
        </form>
      </section>
    </div>
  );
}
