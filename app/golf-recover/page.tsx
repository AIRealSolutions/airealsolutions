import type { Metadata } from "next";
import { serif } from "../golf/font";
import styles from "../golf/golf.module.css";
import RecoverForm from "./RecoverForm";

// Outside /golf on purpose: someone who forgot a PIN must get here without the group PIN.
export const metadata: Metadata = {
  title: { absolute: "Forgot your PIN | Golf Buddy" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function RecoverPage() {
  return (
    <main className={`${styles.golf} ${serif.variable}`}>
      <header className="site-header">
        <a className="brand" href="/golf/home">
          <span className="brand-mark">
            <img src="/brand/lightbulb-ai.svg" alt="" width="64" height="64" />
          </span>
          <strong>Golf Buddy</strong>
        </a>
      </header>
      <div className={styles.wrap}>
        <div className={styles.scorecard}>
          <RecoverForm />
        </div>
      </div>
    </main>
  );
}
