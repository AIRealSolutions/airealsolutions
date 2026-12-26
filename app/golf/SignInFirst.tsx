import styles from "./golf.module.css";

/** Shown instead of a scorecard until a player signs in on this device. */
export default function SignInFirst({ next }: { next: "/golf/points" | "/golf/wolf" }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.scorecard}>
        <section className={styles.card}>
          <p className="eyebrow">{next === "/golf/wolf" ? "Wolf" : "Dots"}</p>
          <h2>Sign in to start a game</h2>
          <p className={styles.muted}>
            Only players in the group can keep a card, and only the scorekeeper has to sign in. If you have a round in progress on this phone, it&apos;s
            saved and will be here once you&apos;re in.
          </p>
          <div className={styles.actions}>
            <a className={`button ${styles.greenButton}`} href={`/golf/me?next=${encodeURIComponent(next)}`}>
              Sign in
            </a>
            <a className="button button-secondary" href="/golf-recover">
              Forgot your PIN?
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
