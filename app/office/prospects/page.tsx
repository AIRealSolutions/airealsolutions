import ProspectScout from "./ProspectScout";
import styles from "../office.module.css";

export const metadata = { title: "Prospect onboarding" };

export default function ProspectsPage() {
  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <span className="product-tag">Onboarding tool</span>
        <h1>Prospect onboarding</h1>
        <p>Snap a photo of a business you come across. The AI reads it into a prospect form, your location fills in the address, a website scan finds what they&apos;re missing, and the products that fit go straight onto a CRM deal with their onboarding link.</p>
      </header>
      <ProspectScout />
    </section>
  );
}
