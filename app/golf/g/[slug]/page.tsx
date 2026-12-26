import type { Metadata } from "next";
import { golfRpc, type GolfSettings } from "../../lib/api";
import { currentGroup, isSlug } from "../../lib/group";
import GroupFacts from "../../GroupFacts";
import PickGroup from "../../PickGroup";
import styles from "../../golf.module.css";

type Props = { params: Promise<{ slug: string }> };

async function getGroup(params: Props["params"]) {
  const slug = (await params).slug.toLowerCase();
  if (!isSlug(slug)) return null;
  const s = await golfRpc<Partial<GolfSettings> | null>("golf_settings", {}, undefined, slug).catch(() => null);
  return s?.group ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const group = await getGroup(params);
  const title = group ? `Join ${group.name}` : "Open your group";
  const description = group?.details?.about ?? "Scorecards, a live scoreboard and every past round, on your phone.";
  return { title, description, robots: { index: false }, openGraph: { title, description, siteName: "Golf Buddy" } };
}

export default async function InvitePage({ params }: Props) {
  const group = await getGroup(params);
  if (!group) return <PickGroup stale />;
  const here = await currentGroup();
  const other = here && here !== "-" && here !== group.slug ? await golfRpc<Partial<GolfSettings> | null>("golf_settings").catch(() => null) : null;
  return (
    <div className={styles.wrap}>
      <div className={styles.scorecard}>
        <section className={styles.card}>
          <p className="eyebrow">You&apos;re invited</p>
          <h2>{group.name}</h2>
          <p className={styles.muted}>{group.details?.about ?? "Follow every round, check the leaderboard and keep the card. Free for players."}</p>
          <GroupFacts group={group} />
          {other?.group && <p className={styles.waiting}>This phone is in {other.group.name} now. Opening {group.name} signs you out there.</p>}
          <form method="post" action="/golf/open">
            <input type="hidden" name="group" value={group.slug} />
            <button type="submit" className={`button ${styles.greenButton}`}>
              Open {group.name}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
