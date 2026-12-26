import { getPlayerStats, getRoster, getSettings, golfRead, type Course } from "../lib/api";
import { signedIn } from "../lib/me";
import { getPin } from "../lib/pin";
import { getSponsors } from "../lib/sponsors";
import SignInFirst from "../SignInFirst";
import PointsScorecard from "./PointsScorecard";
import styles from "../golf.module.css";

export const metadata = {
  title: "Dots scorecard",
  description: "Black Belt vs White Belt: best ball, birdies, sandies and greenies.",
};

export default async function PointsPage() {
  if (!(await signedIn())) return <SignInFirst next="/golf/points" />;
  const pin = await getPin();
  const [courses, settings, roster, stats, sponsors] = await Promise.all([
    golfRead<Course[]>("golf_courses", { p_pin: pin }, [], 60),
    getSettings(),
    getRoster(pin),
    getPlayerStats(pin),
    getSponsors(),
  ]);
  return (
    <div className={styles.wrap}>
      {!settings.games.points.enabled && (
        <p className={styles.error} style={{ maxWidth: 640, margin: "0 auto 16px" }}>
          This game is turned off right now. You can still finish and post a card you already started.
        </p>
      )}
      <PointsScorecard courses={courses} settings={settings} roster={roster} stats={stats} sponsors={sponsors} pin={pin} />
    </div>
  );
}
