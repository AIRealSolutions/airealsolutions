import type { Metadata } from "next";
import { getMe } from "../lib/me";
import ChatBox from "./ChatBox";
import styles from "../golf.module.css";

export const metadata: Metadata = {
  title: "Clubhouse chat",
  description: "Chat with the golf group. Sign in to read and post.",
};

export default async function ChatPage() {
  const me = await getMe();
  return (
    <div className={styles.wrap}>
      <div className={styles.scorecard}>
        <ChatBox room="group" title="Clubhouse chat" signedIn={Boolean(me)} back="/golf/chat" />
      </div>
    </div>
  );
}
