import { NextResponse } from "next/server";
import { golfRpc, type GolfSettings } from "../lib/api";
import { isSlug } from "../lib/group";
import { setGroup } from "../lib/group-cookie";

/** Opens a group on this device. Form target of the invite page and the "Open your group" box (link or code). */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const raw = String((await request.formData()).get("group") ?? "").trim().toLowerCase();
  const slug = raw.replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop() ?? "";
  const found = isSlug(slug) && (await golfRpc<Partial<GolfSettings> | null>("golf_settings", {}, undefined, slug).catch(() => null))?.group;
  if (!found) return NextResponse.redirect(new URL("/golf/g/not-found", url), 303);
  const response = NextResponse.redirect(new URL("/golf/home", url), 303);
  await setGroup(response, url, found.slug);
  return response;
}
