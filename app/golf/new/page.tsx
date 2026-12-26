import type { Metadata } from "next";
import NewGroupForm from "./NewGroupForm";
import styles from "../golf.module.css";

export const metadata: Metadata = {
  title: "Start a group",
  description: "Set up your golf group on Golf Buddy: scorecards, a live scoreboard and a season leaderboard. Free for players.",
};

export default function NewGroupPage() {
  return (
    <div className={styles.wrap}>
      <div className={styles.scorecard}>
        <section className={styles.card}>
          <h1 className={styles.formTitle}>Start your group</h1>
          <p className={styles.muted}>Free for players. You&apos;ll be the organizer, and ready to keep a card in about a minute.</p>
          <NewGroupForm />
        </section>
        <p className={styles.muted} style={{ textAlign: "center" }}>
          Joining a group that&apos;s already set up?{" "}
          <a className={styles.playerLink} href="/golf/home">
            Open your group
          </a>
        </p>
      </div>
    </div>
  );
}
