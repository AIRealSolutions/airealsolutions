// Which group this device is in. The golf_group cookie holds the group's link name and is set by
// opening a group's invite link, starting a group, or recovering a sign-in.
export const GROUP_COOKIE = "golf_group";
/** Sent when no group is open: the database then answers with nothing. */
export const NO_GROUP = "-";
export const groupHref = (slug: string) => `/golf/g/${slug}`;
export const isSlug = (v: string) => /^[a-z0-9-]{3,60}$/.test(v);

/**
 * The group's link name, or NO_GROUP. Phones that signed in before there were groups have no
 * group cookie: "" tells the database to use the first group. Works on the server and in the browser.
 */
export async function currentGroup(): Promise<string> {
  if (typeof window !== "undefined") {
    const m = /(?:^|; )golf_group=([a-z0-9-]+)/.exec(document.cookie);
    return m ? m[1] : NO_GROUP;
  }
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  const slug = jar.get(GROUP_COOKIE)?.value ?? "";
  if (slug) return isSlug(slug) ? slug : NO_GROUP;
  return jar.get("golf_player")?.value || jar.get("golf_pin")?.value ? "" : NO_GROUP;
}
