import styles from "../office.module.css";
import OnboardingBuilds from "./OnboardingBuilds";

export const metadata = { title: "Onboarding builds" };

export default function OnboardingBuildsPage() {
  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={styles.pageHeader}>
        <span className="product-tag">Factory</span>
        <h1>Onboarding builds</h1>
        <p>Every build started in industry onboarding: who registered, which industry and path, how far they got, how much they used the AI agents, and the project it became.</p>
      </header>
      <OnboardingBuilds />
    </section>
  );
}
