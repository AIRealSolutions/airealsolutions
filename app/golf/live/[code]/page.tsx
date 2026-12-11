import type { Metadata } from "next";
import LivePlayer from "../LivePlayer";
import styles from "../../golf.module.css";

export const metadata: Metadata = {
  title: "Live broadcast",
  description: "Listen to the Golf Buddy announcers call the round live.",
};

export default async function LivePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = decodeURIComponent(code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return (
    <div className={styles.wrap}>
      <LivePlayer code={clean} />
    </div>
  );
}
