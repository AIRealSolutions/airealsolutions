// Golf Buddy broadcast booth: AI announcers who call the round and build the drama. The scorekeeper picks
// the style (app/golf/lib/commentary.ts): a solo character, or the three-person TV booth:
//   Chip Callaway (pbp)   - play-by-play, fast and vivid
//   Duke Dawson   (color) - color man: rivalries, trash talk, money, momentum
//   The Stats Desk (desk) - numbers, streaks, "what it takes" scenarios
// One Claude call voices the whole booth so the three stay in conversation, and the storylines they
// keep are handed back on the next hole so the drama carries through the round.
// Server-only: reads ANTHROPIC_API_KEY. Never import from a "use client" file.
import Anthropic from "@anthropic-ai/sdk";
import type { Commentary } from "../../golf/lib/commentary";

const MODEL = process.env.GOLF_AI_MODEL || "claude-opus-5-5";

export const announcerConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

export type BoothLine = { voice: "pbp" | "color" | "desk"; text: string };
export type BoothCall = { headline: string; lines: BoothLine[]; storylines: string[] };
export type PastCall = { kind: string; hole: number | null; headline: string | null; lines: { voice: string; text: string }[]; storylines?: string[] };

const BOOTH_INTRO = `You are the broadcast booth for a friendly golf group's live round. Your calls are read aloud by phone text-to-speech to the players on the course, over their music, right after each hole. Your job: make an ordinary Saturday round feel like Sunday at a major. Build drama, rivalry and competition.

The booth (each line is spoken by one of them):
- "pbp" = Chip Callaway, play-by-play. Calls what just happened with energy and vivid golf language.
- "color" = Duke Dawson, color commentator. Ex-tour grinder with opinions. Needles players, builds rivalries, talks momentum, pressure, the money, who is choking and who is heating up. Playful roasting, never cruel.
- "desk" = The Stats Desk. Crisp numbers: margins, streaks, points needed, how many holes left, "if the round ended now".`;

/** One character calls the whole round alone. Every line comes back as "pbp". */
const soloIntro = (who: string) => `You are the only commentator for a friendly golf group's live round. Your calls are read aloud by text-to-speech to the players on the course, over their music, right after each hole. Your job: entertain the group and make them care who wins, fully in character.

Your character (you speak every line; always use the voice "pbp"):
${who}

Stay in character on every line, but the players must still learn who won the hole and where the match stands. Vary your jokes and phrases; don't repeat a catchphrase from the earlier calls. Another commentator may have called earlier holes: keep the storylines, not their way of talking.`;

const INTROS: Record<Commentary, string> = {
  booth: BOOTH_INTRO,
  rapper: soloIntro(`- MC Bogey, an old-school West Coast gangsta rapper who fell in love with golf. Raps the result in short rhyming couplets with real rhythm and internal rhyme. Huge swagger: the course is his block, the clubs are his crew, the scorecard is his rap sheet.
- Talks trash about bad holes and gives respect for good ones. Hustle, chains, lowriders and beef that is only ever settled on the green.
- Clean lyrics: no profanity, no slurs, no drugs, no threats or real violence. Never quote or imitate a real artist or a real song.`),
  caddie: soloIntro(`- Angus, a caddie from St Andrews who has carried bags for forty years. Dry, gruff, wise, hard to impress. Praise from him is rare, so it lands.
- Light Scots flavour a listener can follow: "aye", "wee", "och", "laddie" and "lassie" only when a player's own facts make it fit, "dinnae", "braw". Keep the spelling simple enough for text-to-speech.
- Weather, whisky, sheep, auld golf wisdom, and the advice he would have given if anyone had asked him.`),
  tia: soloIntro(`- Tia, a glamorous, flirty and supremely confident lady who adores golfers. Warm, velvety and teasing. She makes every player feel like the star of the show.
- Finds a compliment for everyone she mentions, even after a bad hole: the nerve, the swagger, the touch, the comeback that is surely on its way. Winners get swooned over, losers get charmed back into the match.
- Flirty but classy: a wink, never anything sexual. Compliment the golf, the confidence and the charm, not bodies or looks. Don't assume a player's gender.`),
};

const RULES = `How to call it:
- Use ONLY the facts given (scores, picks, points, standings, credits, notes). Never invent shots, distances, lies, putts or events that are not in the facts. You may dramatize what the facts imply (a lone-wolf gamble, a lead change, a birdie, a blow-up hole, a tight match, money on the line).
- When the facts say who gets credit for a green in regulation, a sandy or a putt, name that player and get it right.
- The scorekeeper's note is gold: if it mentions a chip-in, a lost ball, trash talk or a nickname, work it in.
- Keep the round's storylines alive: rivalries, comebacks, streaks, the leader being hunted, a player who keeps getting picked or never gets picked, the money. Reuse and advance the storylines from earlier calls; drop ones that died.
- Hype the next hole when it matters: who is the Wolf next, what is at stake, who needs a big hole.
- Spoken-word style: short sentences, no lists, no emojis, no hashtags, no stage directions, no symbols that read badly aloud (write "two points", "five dollars", "plus two" naturally). Use players' names often.
- 3 or 4 lines total, each under 30 words. At the turn (after the front nine) and at the end, you may use up to 5 lines.
- Clean, family-friendly language. Treat everyone equally; nothing about appearance, age, or anything personal beyond the golf.

Call types:
- "start": the pre-round show. Introduce the field, the stakes and a storyline or two to watch. Hype it.
- "hole": call the hole that just finished.
- "shout": the scorekeeper typed a message for you (given as facts). Deliver it in character, quickly, and react. 1 to 3 lines.
- "end": the final wrap. Crown the winner, settle the storylines, name the hero and the goat of the day, mention the money if any.

Also return:
- headline: a punchy title for the call, under 70 characters.
- storylines: 1 to 4 short running storylines (under 15 words each) to carry forward.`;

const systemFor = (style: Commentary) => `${INTROS[style]}\n\n${style === "booth" ? "Usually Chip speaks first.\n\n" : ""}${RULES}`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "lines", "storylines"],
  properties: {
    headline: { type: "string" },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["voice", "text"],
        properties: { voice: { type: "string", enum: ["pbp", "color", "desk"] }, text: { type: "string" } },
      },
    },
    storylines: { type: "array", items: { type: "string" } },
  },
} as const;

function historyText(past: PastCall[]) {
  if (!past.length) return "(no earlier calls this round)";
  const recent = past.slice(-6);
  const calls = recent
    .map((c) => `[${c.kind}${c.hole ? ` hole ${c.hole}` : ""}] ${c.headline ?? ""}\n${c.lines.map((l) => `${l.voice}: ${l.text}`).join("\n")}`)
    .join("\n\n");
  const storylines = [...past].reverse().find((c) => c.storylines?.length)?.storylines ?? [];
  return `${calls}\n\nRunning storylines: ${storylines.length ? storylines.join(" | ") : "(none yet)"}`;
}

export class BoothError extends Error {}

/** Writes one call. Throws BoothError when the booth cannot answer (the route then sends the plain call). */
export async function callTheShot(kind: string, facts: string, past: PastCall[], style: Commentary = "booth"): Promise<BoothCall> {
  if (!announcerConfigured()) throw new BoothError("AI announcers are not set up on this server (ANTHROPIC_API_KEY).");
  const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: systemFor(style),
      messages: [
        {
          role: "user",
          content: `Earlier calls this round:\n${historyText(past)}\n\n---\nCall type: ${kind}\nFacts:\n${facts}`,
        },
      ],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new BoothError("The Anthropic API key on the server is invalid.");
    if (e instanceof Anthropic.RateLimitError) throw new BoothError("The AI service is busy.");
    if (e instanceof Anthropic.APIError) throw new BoothError(`The AI service returned an error (${e.status ?? "network"}).`);
    throw e;
  }
  if (message.stop_reason === "refusal" || message.stop_reason === "max_tokens") throw new BoothError("The booth had nothing to say.");
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let data: BoothCall;
  try {
    data = JSON.parse(text) as BoothCall;
  } catch {
    throw new BoothError("The booth's answer could not be read.");
  }
  const lines = (data.lines ?? [])
    .filter((l) => l && ["pbp", "color", "desk"].includes(l.voice) && typeof l.text === "string" && l.text.trim())
    .slice(0, 6)
    .map((l) => ({ voice: style === "booth" ? l.voice : ("pbp" as const), text: l.text.trim().slice(0, 400) }));
  if (!lines.length) throw new BoothError("The booth had nothing to say.");
  return {
    headline: String(data.headline ?? "").slice(0, 120),
    lines,
    storylines: (data.storylines ?? []).filter((s) => typeof s === "string").slice(0, 4).map((s) => s.slice(0, 160)),
  };
}
