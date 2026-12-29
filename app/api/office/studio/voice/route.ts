// The Content Studio's voice. GET says whether it is set up; POST { text, voice } returns that line as an MP3.
import { errorResponse, HttpError, readJson } from "../../../../lib/integrations/server";
import { asUser, requireOffice, WORK } from "../../../../lib/office/server";
import { checkBudget } from "../../../../lib/office/agent-log";

export const maxDuration = 60;
const VOICES = ["ash", "coral", "onyx", "sage", "nova", "verse"];

export async function GET(request: Request) {
  try {
    await requireOffice(request, WORK);
    return Response.json({ configured: Boolean(process.env.OPENAI_API_KEY) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireOffice(request, WORK);
    const { text, voice } = await readJson<{ text?: string; voice?: string }>(request);
    const input = String(text || "").trim();
    if (!input) throw new HttpError(400, "text is required.");
    if (input.length > 4000) throw new HttpError(400, "One scene can have up to 4,000 spoken characters. Split it into more scenes.");
    if (!voice || !VOICES.includes(voice)) throw new HttpError(400, "Pick a voice.");
    if (!process.env.OPENAI_API_KEY) throw new HttpError(503, "The voice is not set up on the server (OPENAI_API_KEY). Choose No voice to make the video with captions and music.");
    await checkBudget(asUser(user));
    const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const r = await fetch(`${base}/audio/speech`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.STUDIO_TTS_MODEL || "gpt-4o-mini-tts", voice, input, response_format: "mp3",
        instructions: "Narrate a short business video. Natural, warm and confident, like a knowledgeable friend. Brisk but clear pacing, light emphasis on key words, no announcer voice.",
      }),
      signal: AbortSignal.timeout(50_000),
    });
    if (!r.ok) {
      console.error("studio voice: OpenAI speech failed", r.status, (await r.text().catch(() => "")).slice(0, 300));
      throw new HttpError(r.status === 429 ? 429 : 502, r.status === 429 ? "The voice service is busy or out of credit. Try again in a minute." : "The voice service could not record this line.");
    }
    return new Response(await r.arrayBuffer(), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
