// Server-only: opens a group on this device.
import type { NextResponse } from "next/server";
import { golfRpc, type GolfSettings } from "./api";
import { currentGroup, GROUP_COOKIE } from "./group";
import { clearSession } from "./me";
import { PIN_COOKIE } from "./pin";

/** Not httpOnly: the scorecard and control panel read it in the browser. Changing groups signs the player out of the old one. */
export async function setGroup(res: NextResponse, url: URL, slug: string) {
  // "" = a phone from before there were groups, so it is in the first one.
  const open = (await currentGroup()) || (await golfRpc<Partial<GolfSettings> | null>("golf_settings").catch(() => null))?.group?.slug;
  if (open !== slug) {
    clearSession(res);
    res.cookies.delete({ name: PIN_COOKIE, path: "/golf" });
  }
  res.cookies.set(GROUP_COOKIE, slug, { secure: url.protocol === "https:", sameSite: "lax", path: "/golf", maxAge: 60 * 60 * 24 * 365 });
}
