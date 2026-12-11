// Golf Buddy scorecard reader: Claude reads photos of a course's scorecard and returns the holes,
// tees and ratings as data for the control panel to review and save.
// Server-only: reads ANTHROPIC_API_KEY. Never import from a "use client" file.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.GOLF_AI_MODEL || "claude-opus-5-5";

import type { CardReading } from "../../golf/lib/card";

export type { CardReading };
export class CardError extends Error {}

const int = { type: "integer" } as const;
const num = { type: "number" } as const;
const str = { type: "string" } as const;
const obj = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const SCHEMA = obj({
  courseName: str,
  city: str,
  state: str,
  tees: { type: "array", items: obj({ name: str, rating: num, slope: int, totalYards: int }) },
  sections: {
    type: "array",
    items: obj({
      name: str,
      holes: { type: "array", items: obj({ number: int, par: int, handicap: int, yards: { type: "array", items: obj({ tee: str, yards: int }) } }) },
    }),
  },
  notes: str,
});

const SYSTEM = `You read golf course scorecards from photos and transcribe them exactly. The result is saved as the course's official data and used to score real rounds, so accuracy matters more than completeness.

Rules:
- Transcribe only what is printed. Never guess or fill in a number you cannot read; use 0 for any number that is missing or unreadable, and say which ones in notes.
- courseName: the club/course name as printed (no "Golf Club" suffix needed if it isn't there). city/state: only if printed (state as the 2-letter code); otherwise "".
- tees: every tee row with yardages, top to bottom as printed, named as printed (e.g. "Black", "Blue", "White", "Gold", "Red", or "Championship"). rating and slope from the card's rating/slope table for the MEN's rating of that tee; 0 if not printed. totalYards is the printed 18-hole (or 9-hole) total for that tee, 0 if not printed.
- sections: one per nine as printed. An 18-hole card has two sections, usually "Front" (holes 1-9) and "Back" (holes 10-18). A 27-hole facility prints separate nines with their names (e.g. "Sand", "Piper", "Bay"); give each its own section with its name and its holes numbered as printed (often 1-9 for every nine).
- For every hole: number as printed, par, the MEN's handicap (stroke index) as printed (use the men's row when there are men's and ladies' rows; 0 if none), and the yardage for every tee row (tee name must match a name in tees).
- If the same nine appears in more than one photo, include it once. If photos show different courses, transcribe the main one and say so in notes.
- If the card rates each combination of nines separately (e.g. "Sand/Piper 70.2/125"), put the first combination's numbers in tees and list every combination's rating/slope in notes.
- notes: short plain sentences about anything unclear: glare, cut-off rows, a total that doesn't match the holes, unreadable digits. "" if all clear.`;

/** images: base64 JPEG/PNG/WebP data without the data: prefix. */
export async function readScorecard(images: { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string }[]): Promise<CardReading> {
  if (!process.env.ANTHROPIC_API_KEY) throw new CardError("The card reader is not set up on this server yet (ANTHROPIC_API_KEY).");
  const client = new Anthropic({ timeout: 110_000, maxRetries: 1 });
  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            ...images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.data } })),
            { type: "text" as const, text: `Transcribe this scorecard (${images.length} photo${images.length > 1 ? "s" : ""}).` },
          ],
        },
      ],
    });
    message = await stream.finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new CardError("The Anthropic API key on the server is invalid.");
    if (e instanceof Anthropic.RateLimitError) throw new CardError("The AI service is busy. Try again in a minute.");
    if (e instanceof Anthropic.BadRequestError) throw new CardError(`The photos were rejected: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new CardError(`The AI service returned an error (${e.status ?? "network"}).`);
    throw e;
  }
  if (message.stop_reason === "refusal") throw new CardError("The AI declined to read these photos.");
  if (message.stop_reason === "max_tokens") throw new CardError("The card was too big to read in one go. Try one side at a time.");
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return JSON.parse(text) as CardReading;
  } catch {
    throw new CardError("The card could not be read. Try a sharper photo.");
  }
}
