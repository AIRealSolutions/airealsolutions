import type { Metadata } from "next";
import { getSettings, golfRead, type Course } from "../../lib/api";
import { getPin } from "../../lib/pin";
import { getTeamCard, TeamCardError, type TeamCard } from "../../lib/teamcard";
import { getSponsors } from "../../lib/sponsors";
import PointsScorecard from "../../points/PointsScorecard";
import styles from "../../golf.module.css";

export const metadata: Metadata = {
  title: "Team card",
  description: "Keep your own team's score in a Dots round.",
};

export default async function TeamCardPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const pin = await getPin();
  const [courses, settings, sponsors] = await Promise.all([golfRead<Course[]>("golf_courses", { p_pin: pin }, [], 60), getSettings(), getSponsors()]);
  let card: TeamCard | null = null;
  let error = "";
  try {
    card = await getTeamCard(pin, code);
  } catch (e) {
    error = e instanceof TeamCardError ? e.message : "The team card could not be loaded. Try again in a minute.";
  }
  return (
    <div className={styles.wrap}>
      {card ? (
        <PointsScorecard courses={courses} settings={settings} roster={[]} sponsors={sponsors} pin={pin} guest={{ code, setup: card.setup }} />
      ) : (
        <section className={styles.card} style={{ maxWidth: 520, margin: "0 auto" }}>
          <h2>That card won&apos;t open</h2>
          <p className={styles.muted}>{error} Check the code with the scorekeeper; cards stay open for two days.</p>
          <a className="button button-secondary" href="/golf/team">
            Enter a code
          </a>
        </section>
      )}
    </div>
  );
}
