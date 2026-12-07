// An agent's portrait (public/agents/<name>.webp), falling back to the first letter for any agent without one.
// Plain component: usable from server and client components.

const PORTRAITS = new Set([
  "cicero", "vesta", "moneta", "salus", "vulcan", "vitruvius", "felix", "janus",
  "aurora", "pia", "mercury", "iris", "marco", "fortuna", "copia",
]);

export function agentPortrait(name: string): string | null {
  const key = name.trim().toLowerCase();
  return PORTRAITS.has(key) ? `/agents/${key}.webp` : null;
}

export default function AgentFace({ name }: { name: string }) {
  const src = agentPortrait(name);
  if (!src) return <>{name[0]}</>;
  return <img className="agent-face" src={src} alt="" width={256} height={256} loading="lazy" decoding="async" />;
}
