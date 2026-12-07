// POST /api/onboarding/agent { answers, step, messages: [{ role, text }] } → { reply, updates, step, method }
// Registered builds only: Authorization: Bearer <customer token> and x-onboarding-build: <build id>.
// The onboarding agent. Answers are re-validated here (restoreAnswers) and every update the agent makes is validated
// (applyUpdates); the browser applies the returned updates with the same function.

import { restoreAnswers, STEPS } from "../../../lib/onboarding/answers";
import { agentTurn, basicReply, type ChatTurn } from "../../../lib/onboarding/server/agent";
import { AiError, rateLimiter } from "../../../lib/onboarding/server/ai";
import { notRegistered, verifyBuild } from "../../../lib/onboarding/server/registration";

export const runtime = "nodejs";
export const maxDuration = 120;

const allow = rateLimiter(80);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { answers?: unknown; step?: unknown; messages?: unknown };
  const answers = restoreAnswers(body.answers);
  const step = Number.isInteger(body.step) ? Math.min(Math.max(body.step as number, 0), STEPS.length - 1) : 0;
  const messages: ChatTurn[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m): m is { role: string; text: string } => !!m && typeof m === "object" && typeof (m as ChatTurn).text === "string")
    .map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), text: m.text.slice(0, 4000) }))
    .slice(-24);
  if (!messages.length || messages[messages.length - 1].role !== "user") return Response.json({ error: "Send a message." }, { status: 400 });
  if (!(await verifyBuild(req, "agent", { step }))) return notRegistered();
  if (!allow(req)) return Response.json({ error: "You've sent a lot of messages. Take a short break and try again." }, { status: 429 });

  try {
    return Response.json(await agentTurn(answers, step, messages));
  } catch (e) {
    console.error("onboarding agent failed", e);
    // Keep onboarding moving: fall back to the rule-based helper and say the AI is unavailable.
    const r = basicReply(answers, step, messages);
    const note = e instanceof AiError && e.status === 429 ? "The AI helper is busy right now. " : "The AI helper is unavailable right now. ";
    return Response.json({ ...r, reply: note + r.reply });
  }
}
