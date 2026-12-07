// Share copy for start pages (link previews, the share box, the share image).
// Business pages promote AI Real Solutions and what it builds for that industry; the agent is introduced as the
// specialist in that industry — never as a professional in it (e.g. Moneta knows advisory practices; she is not an advisor).

import type { IndustryDef } from "./industries";

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export type ShareCopy = {
  /** <title> and og:title */
  title: string;
  /** meta description and og:description */
  description: string;
  /** text sent with the link from the share box */
  text: string;
  /** big line on the share image */
  headline: string;
  /** smaller line on the share image */
  sub: string;
  /** agent line on the share image */
  agentLine: string;
};

export function shareCopy(d: IndustryDef): ShareCopy {
  const agent = d.agent.name;
  if (d.track === "personal") {
    const role = `${d.agent.title.toLowerCase().replace(/\s*specialist$/, "")} agent`; // "stock research agent"
    return {
      title: `${agent}, your personal AI ${role} | AI Real Solutions`,
      description: `${d.tagline} ${agent} is a personal AI agent from AI Real Solutions. ${d.agent.bio}`,
      text: `Meet ${agent}, a personal AI ${role} from AI Real Solutions: ${d.tagline}`,
      headline: d.tagline,
      sub: `A personal AI agent from AI Real Solutions for ${lowerFirst(d.who)}.`,
      agentLine: `${agent} · personal ${role}`,
    };
  }
  const general = d.code === "general";
  const field = general ? "small businesses" : d.name;
  const specialty = general ? "setting up service businesses" : `the ${d.short.toLowerCase()} industry`;
  return {
    title: `AI Real Solutions for ${field} — ${d.tagline}`,
    description: `AI Real Solutions builds the website, CRM, scheduling, marketing and automation for ${lowerFirst(d.who)}. Your build is designed by ${agent}, our AI agent who specializes in ${specialty}. See a free preview before you pay.`,
    text: `AI Real Solutions builds business systems for ${general ? "small businesses" : d.name.toLowerCase()}: ${d.tagline} Their AI agent ${agent} specializes in ${specialty}. Free preview before you pay.`,
    headline: `AI Real Solutions for ${field}`,
    sub: d.tagline,
    agentLine: `Designed with ${agent}, our ${general ? "small business" : d.short.toLowerCase()} industry specialist`,
  };
}
