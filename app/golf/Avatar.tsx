import { golfRpc } from "./lib/api";
import { keyOf } from "./lib/skill";
import styles from "./golf.module.css";

export type Photos = Record<string, number>;

/** Who has a photo (by name key), and its version. Empty when photos aren't set up or can't be read. */
export async function getPhotos(pin: string): Promise<Photos> {
  try {
    return (await golfRpc<Photos | null>("golf_photo_list", { p_pin: pin })) ?? {};
  } catch {
    return {};
  }
}

/** A player's photo, or their initial. Decorative: the name is always next to it. */
export default function Avatar({ name, photos, size = 40 }: { name: string; photos: Photos; size?: number }) {
  const version = photos[keyOf(name)];
  const box = { width: size, height: size };
  return version ? (
    <img className={styles.avatar} src={`/golf/photo/${encodeURIComponent(name.trim())}?v=${version}`} alt="" {...box} style={box} />
  ) : (
    <span className={styles.avatar} style={{ ...box, fontSize: size * 0.42 }} aria-hidden="true">
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}
