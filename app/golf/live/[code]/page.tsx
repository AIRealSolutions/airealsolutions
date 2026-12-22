import type { Metadata } from "next";
import ChatBox from "../../chat/ChatBox";
import { getMe } from "../../lib/me";
import LivePlayer from "../LivePlayer";
import styles from "../../golf.module.css";

export const metadata: Metadata = {
  title: "Live broadcast",
  description: "Listen to the Golf Buddy announcers call the round live.",
};

export default async function LivePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = decodeURIComponent(code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const me = await getMe();
  return (
    <div className={styles.wrap}>
      <LivePlayer code={clean} />
      {/^[A-Z0-9]{6}$/.test(clean) && (
        <div className={styles.scorecard} style={{ marginTop: 20 }}>
          <ChatBox room={`live:${clean}`} title="Chat about this round" signedIn={Boolean(me)} back={`/golf/live/${clean}`} />
        </div>
      )}
    </div>
  );
}
