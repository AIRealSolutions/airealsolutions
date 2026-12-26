import AdminPanel from "../admin/AdminPanel";
import styles from "../golf.module.css";

export const metadata = {
  title: "Group setup",
  robots: { index: false, follow: false },
};

/** The control panel, opened at the group's name and details. */
export default function SetupPage() {
  return (
    <div className={styles.wrap}>
      <AdminPanel start="setup" />
    </div>
  );
}
