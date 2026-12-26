import styles from "./golf.module.css";

type BoardHole = { number: number; par: number };
export type BoardRow = { key: string | number; name: string; strokes: (number | null | undefined)[] };

const sum = (list: (number | null | undefined)[]) => list.reduce<number>((t, n) => t + (n ?? 0), 0);

/** The big white board: holes across the top, one row per side, under-par holes in red. */
export default function Scoreboard({ holes, rows }: { holes: BoardHole[]; rows: BoardRow[] }) {
  const at = holes.map((h, i) => ({ ...h, i }));
  const front = at.filter((h) => h.number <= 9);
  const back = at.filter((h) => h.number > 9);
  const split = front.length > 0 && back.length > 0;
  const groups = split ? [{ label: "Out", holes: front }, { label: "In", holes: back }] : [{ label: "", holes: at }];
  const cells = (value: (h: (typeof at)[number]) => React.ReactNode, total: (list: typeof at) => React.ReactNode, className?: (h: (typeof at)[number]) => string | undefined) =>
    groups.flatMap((g) => [
      ...g.holes.map((h) => (
        <td key={h.number} className={className?.(h)}>
          {value(h)}
        </td>
      )),
      ...(split ? [<td key={g.label} className={styles.boardSum}>{total(g.holes)}</td>] : []),
    ]);
  const tone = (n: number | null | undefined, par: number) => (!n || n === par ? undefined : n < par ? styles.boardUnder : styles.boardOver);

  return (
    <div className={styles.board}>
      <p className={styles.boardTitle}>Scoreboard</p>
      <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Scoreboard, scrolls sideways">
        <table>
          <thead>
            <tr>
              <th scope="col">Hole</th>
              {groups.flatMap((g) => [
                ...g.holes.map((h) => (
                  <th scope="col" key={h.number}>
                    {h.number}
                  </th>
                )),
                ...(split ? [<th scope="col" key={g.label} className={styles.boardSum}>{g.label}</th>] : []),
              ])}
              <th scope="col" className={styles.boardSum}>Total</th>
            </tr>
            <tr className={styles.boardPar}>
              <th scope="row">Par</th>
              {cells((h) => h.par, (list) => sum(list.map((h) => h.par)))}
              <td className={styles.boardSum}>{sum(holes.map((h) => h.par))}</td>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.name}</th>
                {cells((h) => r.strokes[h.i] || "", (list) => sum(list.map((h) => r.strokes[h.i])), (h) => tone(r.strokes[h.i], h.par))}
                <td className={styles.boardSum}>{sum(r.strokes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
