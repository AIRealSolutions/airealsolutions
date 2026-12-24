// GET /golf/photo/:name?v=… → a player's photo, for people who are past the group PIN.
// `v` changes when the photo does, so a phone can keep its copy.
import { golfRpc } from "../../lib/api";
import { getPin } from "../../lib/pin";

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name.trim().slice(0, 40);
  const fail = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const photo = await golfRpc<string | null>("golf_photo_of", { p_name: name, p_pin: await getPin() });
    if (!photo) return fail(404);
    return new Response(Buffer.from(photo, "base64"), {
      headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=604800" },
    });
  } catch {
    return fail(502);
  }
}
