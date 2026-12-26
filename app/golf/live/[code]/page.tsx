import type { Metadata } from "next";
import ChatBox from "../../chat/ChatBox";
import { golfRpc } from "../../lib/api";
import { cleanCode, getLiveCard } from "../../lib/livecard";
import { getMe } from "../../lib/me";
import LivePlayer from "../LivePlayer";
import styles from "../../golf.module.css";

/** The link preview's words. Its picture is opengraph-image.tsx, next to this file. */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const card = await getLiveCard(cleanCode(decodeURIComponent((await params).code)));
  const title = card ? `${card.title} (live)` : "Live broadcast";
  const who = card?.sides.map((s) => s.players.join(", ")).join(" vs ");
  const description = who ? `${who}. Tune in and hear every hole called live.` : "Listen to the Golf Buddy announcers call the round live.";
  return {
    title,
    description,
    robots: { index: false }, // names and photos: for people with the link, not search engines
    openGraph: { title, description, type: "website", siteName: "Golf Buddy" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function LivePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = cleanCode(decodeURIComponent(code));
  // The chat is for the group that's playing; everyone else just listens.
  const [me, mine] = await Promise.all([getMe(), golfRpc<boolean>("golf_broadcast_mine", { p_code: clean }).catch(() => false)]);
  return (
    <div className={styles.wrap}>
      <LivePlayer code={clean} />
      {clean && mine && (
        <div className={styles.scorecard} style={{ marginTop: 20 }}>
          <ChatBox room={`live:${clean}`} title="Chat about this round" signedIn={Boolean(me)} back={`/golf/live/${clean}`} />
        </div>
      )}
    </div>
  );
}
