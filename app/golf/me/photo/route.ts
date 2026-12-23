// The signed-in player's own photo. Sits under /golf/me because that is where the sign-in cookie is sent.
import { golfRpc } from "../../lib/api";
import { getPlayerToken } from "../../lib/me";

/** Width and height from a JPEG's header, or null when it isn't a readable one. */
function jpegSize(b: Buffer) {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 < b.length; ) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker >= 0xc0 && marker <= 0xc2) return { height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
    at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}
/** Only what PhotoPicker makes: a small, square JPEG. */
const isPhoto = (v: unknown): v is string => {
  if (typeof v !== "string" || v.length > 130000 || !/^[A-Za-z0-9+/]+=*$/.test(v)) return false;
  const size = jpegSize(Buffer.from(v, "base64"));
  return Boolean(size && size.width === size.height && size.width >= 32 && size.width <= 1000);
};

export async function POST(request: Request) {
  const token = await getPlayerToken();
  if (!token) return Response.json({ error: "You were signed out. Sign in again." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { photo?: unknown };
  const { photo } = body;
  // null removes it
  if (photo !== null && !isPhoto(photo)) {
    return Response.json({ error: "That photo could not be read. Try another one." }, { status: 400 });
  }
  try {
    const r = await golfRpc<{ error?: string }>("golf_photo_save", { p_token: token, p_jpeg: photo });
    if (r?.error === "signed_out") return Response.json({ error: "You were signed out. Sign in again." }, { status: 401 });
    return Response.json(r, { status: r?.error ? 400 : 200 });
  } catch (e) {
    console.error("golf photo: save failed", e);
    return Response.json({ error: "Photos are not available right now." }, { status: 502 });
  }
}
