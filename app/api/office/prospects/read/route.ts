// Prospect Scout: read a photo of a business into a prospect form. POST { image, mediaType, lat?, lng?, accuracy? }
// `image` is base64 (the browser shrinks photos to about 1600px first). With a GPS fix, the street address and the
// named businesses around it are looked up and given to the AI. Nothing is saved here; the owner checks the form.
import { officeAiConfigured, runProspectReader } from "../../../../lib/agents/office-agents";
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";
import { logged } from "../../../../lib/office/agent-log";
import { placeFor, validCoords, type PlaceGuess } from "../../../../lib/office/prospects";
import { INDUSTRIES } from "../../../../lib/onboarding/industries";

export const maxDuration = 60;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const body = await readJson<{ image?: string; mediaType?: string; lat?: number; lng?: number; accuracy?: number }>(request);
    const mediaType = String(body.mediaType || "");
    const image = String(body.image || "").replace(/^data:[^,]*,/, "");
    if (!TYPES.includes(mediaType)) throw new HttpError(415, "Use a JPEG, PNG, WebP or GIF photo.");
    if (!image || !/^[A-Za-z0-9+/=]+$/.test(image)) throw new HttpError(400, "The photo didn't come through. Try again.");
    if (image.length > 5_500_000) throw new HttpError(413, "That photo is too large (over 4 MB).");

    const place: PlaceGuess | null = validCoords(body.lat, body.lng) ? await placeFor(body.lat, body.lng as number, body.accuracy ?? null) : null;
    if (!officeAiConfigured()) {
      // Without AI the location still helps: hand back the address so the form isn't empty.
      return Response.json({ prospect: null, place, ai: false, error: "AI is not set up on the server (ANTHROPIC_API_KEY); fill the form by hand." });
    }
    const rest = asUser(user);
    const industries = INDUSTRIES.filter((d) => d.track === "business").map((d) => ({ code: d.code, name: d.name }));
    const { data, usage } = await logged(rest, "prospect-scout", () => runProspectReader({ mediaType, base64: image }, industries, place));
    if (!industries.some((d) => d.code === data.industry)) data.industry = "general";
    return Response.json({ prospect: data, place, ai: true, model: usage.model });
  } catch (e) {
    return errorResponse(e);
  }
}
