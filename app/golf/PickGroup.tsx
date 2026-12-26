import styles from "./golf.module.css";

/** Shown instead of a group's pages when no group is open on this device. */
export default function PickGroup({ stale }: { stale?: boolean }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.scorecard}>
        <section className={styles.card}>
          <h2>Open your group</h2>
          <p className={styles.muted}>
            Tap the invite link your organizer texted you, or paste it here. This phone will remember your group.
          </p>
          {stale && <p className={styles.error}>That group won&apos;t open. Check the link with your organizer, or try again in a minute.</p>}
          <form method="post" action="/golf/open">
            <label className={styles.field}>
              <span>Invite link or group code</span>
              <input className={styles.input} name="group" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} required />
            </label>
            <button type="submit" className={`button ${styles.greenButton}`}>
              Open my group
            </button>
          </form>
          <p style={{ margin: "18px 0 0" }}>
            <a className={styles.playerLink} href="/golf-recover">
              Lost the link? Get back in with your email
            </a>
          </p>
        </section>
        <section className={styles.card}>
          <h2>New here?</h2>
          <p className={styles.muted}>Start a group of your own. It&apos;s free for players.</p>
          <a className="button button-secondary" href="/golf/new">
            Start a group
          </a>
        </section>
      </div>
    </div>
  );
}
