import { formatDate, type Group } from "./lib/api";
import styles from "./golf.module.css";

const clock = (t: string) => new Date(`2000-01-01T${t}:00`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Where, when and the house rules, as the organizer entered them on the setup page. */
export default function GroupFacts({ group }: { group: Group }) {
  const d = group.details ?? {};
  // An event stays up through its own day everywhere in the US.
  const coming = d.date && Date.now() < Date.parse(`${d.date}T00:00:00Z`) + 36 * 3600_000;
  const facts = [
    coming && { label: group.kind === "tournament" ? "When" : "Next event", value: formatDate(d.date!) + (d.time ? `, ${clock(d.time)}` : "") },
    d.course && { label: group.kind === "tournament" ? "Course" : "Home course", value: d.course },
    d.place && { label: "Where", value: d.place },
  ].filter((f) => !!f);
  if (!facts.length && !d.website && !d.notes) return null;
  return (
    <div className={styles.facts}>
      {facts.length > 0 && (
        <dl>
          {facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {d.notes && <p className={styles.notes}>{d.notes}</p>}
      {d.website && (
        <p>
          <a className={styles.playerLink} href={d.website} target="_blank" rel="noopener noreferrer nofollow">
            {d.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}
          </a>
        </p>
      )}
    </div>
  );
}
