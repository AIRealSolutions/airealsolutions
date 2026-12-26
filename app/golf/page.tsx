import { redirect } from "next/navigation";
import { pageMetadata } from "../lib/seo";
import LeadForm from "./LeadForm";
import Scoreboard from "./Scoreboard";
import { currentGroup, NO_GROUP } from "./lib/group";
import styles from "./golf.module.css";

export const metadata = pageMetadata({
  title: "Golf Buddy | Run your group's golf tournament from a phone",
  absoluteTitle: true,
  description: "Phone scorecards, a live scoreboard and announcers who call every hole. For golf groups, golf courses and local sponsors.",
  path: "/golf",
});

const PARS = [4, 4, 3, 5, 4, 4, 3, 4, 5];
const SAMPLE = [
  { key: "a", name: "Black Belt", strokes: [4, 3, 3, 5, 4, 4, 2, 4, 4] },
  { key: "b", name: "White Belt", strokes: [4, 4, 3, 4, 5, 4, 3, 4, 5] },
];

export default async function GolfFront({ searchParams }: { searchParams: Promise<{ about?: string }> }) {
  // Players already in a group go to their group's page; ?about=1 shows them this one.
  if ((await searchParams).about === undefined && (await currentGroup()) !== NO_GROUP) redirect("/golf/home");

  return (
    <div className={styles.wrap}>
      <section className={styles.frontHero}>
        <div>
          <h1>
            Run your group&apos;s golf tournament <span>from a phone.</span>
          </h1>
          <p className={styles.lead}>
            Keep the card on the course, put every hole on the scoreboard, and let the announcers call it live for everyone who couldn&apos;t make it.
          </p>
          <div className={styles.actions}>
            <a className={`button ${styles.greenButton}`} href="/golf/new">
              Start my group
            </a>
            <a className="button button-secondary" href="#courses">
              I run a golf course
            </a>
          </div>
          <p className={styles.muted} style={{ margin: "18px 0 0" }}>
            Already playing?{" "}
            <a className={styles.playerLink} href="/golf/home">
              Open your group
            </a>{" "}
            or{" "}
            <a className={styles.playerLink} href="/golf/matches">
              see public matches
            </a>
          </p>
        </div>
        <figure className={styles.onAir}>
          <figcaption>Hole 7, on the call</figcaption>
          <blockquote>&ldquo;Tee shot stops four feet away. That&apos;s the greenie for Black Belt, and the birdie putt to come!&rdquo;</blockquote>
          <p>
            Closest to the pin, brought to you by <strong>Your Business Here</strong>
          </p>
        </figure>
      </section>

      <Scoreboard holes={PARS.map((par, i) => ({ number: i + 1, par }))} rows={SAMPLE} />
      <p className={styles.muted} style={{ textAlign: "center", marginTop: -8 }}>
        Sample round
      </p>

      <section className={styles.frontSection} id="groups">
        <h2>For groups</h2>
        <p className={styles.lead}>One person keeps the card, or each team keeps its own. Everyone else can watch, listen and argue about it later.</p>
        <dl className={styles.frontList}>
          <div>
            <dt>Team games that score themselves</dt>
            <dd>Dots (Black Belt vs White Belt), captain&apos;s choice and Wolf, with birdies, greenies and sandies counted for you.</dd>
          </div>
          <div>
            <dt>A live show</dt>
            <dd>Text one link. Friends hear each hole called by the announcers you pick, from classic broadcast booth to Scottish caddie.</dd>
          </div>
          <div>
            <dt>A season to play for</dt>
            <dd>Leaderboard, player profiles with photos, skill levels, stats and every past round.</dd>
          </div>
          <div>
            <dt>Yardage and shot maps</dt>
            <dd>On courses we&apos;ve mapped, see the distance to the green and track your longest drives.</dd>
          </div>
        </dl>
        <p className={styles.muted}>
          Free for players. Each match is private or public, your choice, and you can share a link to either. A game holds up to 8 players today.{" "}
          <a className={styles.playerLink} href="#start-group">
            Planning a bigger event? Tell us the date.
          </a>
        </p>
      </section>

      <section className={styles.frontBand} id="courses">
        <div>
          <h2>For golf courses</h2>
          <p>
            Give your regulars, leagues and outings something the course down the road doesn&apos;t have. We load your scorecard and map your holes. You put the
            link in the pro shop and on the carts.
          </p>
          <p>We&apos;re looking for our first partner courses now, so you&apos;d help decide how it works.</p>
          <a className={`button ${styles.goldButton}`} href="#start-course">
            Talk about my course
          </a>
        </div>
      </section>

      <section className={styles.frontSection} id="sponsors">
        <h2>For sponsors</h2>
        <p className={styles.lead}>Four hours with local golfers, as part of the round instead of on top of it. These are the spots we&apos;re planning with our first sponsors.</p>
        <div className={styles.spots}>
          {[
            { where: "On the scorecard", line: "Hole 7 is brought to you by", note: "Your name with the hole while players enter their scores." },
            { where: "Closest to the pin", line: "Today's greenies, presented by", note: "Your name on the prize everyone is playing for." },
            { where: "On the air", line: "Back after a word from", note: "A short line from the announcers between holes." },
          ].map((s) => (
            <div key={s.where}>
              <div className={styles.spotCard}>
                <small>{s.line}</small>
                <strong>Your Business Here</strong>
              </div>
              <h3>{s.where}</h3>
              <p>{s.note}</p>
            </div>
          ))}
        </div>
        <p>
          <a className={styles.playerLink} href="#start-sponsor">
            Ask about sponsoring a round
          </a>
        </p>
      </section>

      <section className={styles.card} id="start" style={{ maxWidth: 760, margin: "0 auto 20px", scrollMarginTop: 20 }}>
        <h2>Let&apos;s get you on the board</h2>
        <p className={styles.muted}>Tell us who you are and we&apos;ll get back to you.</p>
        <LeadForm />
      </section>
    </div>
  );
}
