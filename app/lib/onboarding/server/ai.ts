// Server-only: the Claude client settings shared by the onboarding agents. Reads ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";

export const ONBOARDING_MODEL = process.env.ONBOARDING_AI_MODEL || "claude-opus-5-5";

export const aiConfigured = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

export class AiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

/** One streamed request with the house defaults (adaptive thinking, server-side refusal fallback, prompt caching). */
export async function callClaude(params: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  tools?: Anthropic.Beta.BetaToolUnion[];
  effort: "low" | "medium" | "high";
  format?: Record<string, unknown>;
  maxTokens?: number;
}): Promise<Anthropic.Beta.BetaMessage> {
  const client = new Anthropic({ timeout: 110_000, maxRetries: 1 });
  try {
    return await client.beta.messages
      .stream({
        model: ONBOARDING_MODEL,
        max_tokens: params.maxTokens ?? 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: params.effort, ...(params.format ? { format: { type: "json_schema", schema: params.format } } : {}) },
        cache_control: { type: "ephemeral" },
        system: [{ type: "text", text: params.system }],
        ...(params.tools ? { tools: params.tools } : {}),
        messages: params.messages,
      })
      .finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("The AI key on the server is invalid.", 503);
    if (e instanceof Anthropic.RateLimitError) throw new AiError("The AI service is busy. Try again in a minute.", 429);
    if (e instanceof Anthropic.BadRequestError) throw new AiError(`The AI request was rejected: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new AiError(`The AI service returned an error (${e.status ?? "network"}).`);
    throw e;
  }
}

export const textOf = (m: Anthropic.Beta.BetaMessage) =>
  m.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n").trim();

/** Per-instance rate limiter (onboarding is public and free). */
export function rateLimiter(limitPerHour: number) {
  const hits = new Map<string, number[]>();
  return (req: Request) => {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    const now = Date.now();
    const list = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
    if (list.length >= limitPerHour) return false;
    list.push(now);
    hits.set(ip, list);
    if (hits.size > 5000) hits.clear();
    return true;
  };
}
