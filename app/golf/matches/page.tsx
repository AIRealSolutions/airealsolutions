import type { Metadata } from "next";
import { formatDate, golfRead } from "../lib/api";
import { liveHref } from "../lib/broadcast";
import { TEAM_NAMES } from "../lib/points";
import styles from "../golf.module.css";

export const metadata: Metadata = {
  title: "Public matches",
  description: "Golf matches that groups chose to share with everyone. Listen live or open the scorecard.",
};

type Matches = {
  live: { code: string; title: string; course: string | null; group: string }[];
  rounds: { id: string; format: "wolf" | "points"; playedOn: string; course: string; group: string; black: number | null; white: number | null }[];
};

export default async function MatchesPage() {
  const { live, rounds } = await golfRead<Matches>("golf_public_matches", {}, { live: [], rounds: [] }, 0);
  return (
    <div className={styles.wrap}>
      <section className={styles.hero}>
        <h1>Public matches</h1>
        <p className={styles.lead}>Rounds that groups chose to share with everyone.</p>
      </section>
      {live.length > 0 && (
        <section className={styles.card}>
          <h2>On the course now</h2>
          <ul className={styles.list}>
            {live.map((m) => (
              <li key={m.code}>
                <a href={liveHref(m.code)}>
                  <strong>{m.title}</strong>
                  <small>{[m.group, m.course].filter(Boolean).join(" · ")}</small>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.card}>
        <h2>Finished rounds</h2>
        {rounds.length ? (
          <ul className={styles.list}>
            {rounds.map((r) => (
              <li key={r.id}>
                <a href={`/golf/rounds/${r.id}`}>
                  <strong>
                    {r.format === "points" ? `${TEAM_NAMES.black} ${r.black ?? 0}, ${TEAM_NAMES.white} ${r.white ?? 0}` : "Wolf"}
                  </strong>{" "}
                  at {r.course}
                  <small>
                    {r.group} · {formatDate(r.playedOn)}
                  </small>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>Nothing public yet. When a group makes a round public, it shows up here.</p>
        )}
      </section>
    </div>
  );
}
