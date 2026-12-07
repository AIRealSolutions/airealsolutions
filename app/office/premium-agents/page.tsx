import styles from "../office.module.css";
import PremiumAgents from "./PremiumAgents";

export const metadata = { title: "Premium agents" };

export default function PremiumAgentsPage() {
  return (
    <section className={`${styles.page} ${styles.pageWide}`}>
      <header className={styles.pageHeader}>
        <span className="product-tag">Factory</span>
        <h1>Premium agents</h1>
        <p>Add specialist AI agents to any project as a monthly premium service. Adding one turns on the matching Factory agent for the project and is logged in its history.</p>
      </header>
      <PremiumAgents />
    </section>
  );
}
