// Opportunity snapshot: rules that turn a facility's answers into concrete business opportunities and the packages
// that address them. Deterministic and free, so it can run in the browser before anyone signs in.

import type { Answers } from "./answers";

export type Opportunity = {
  key: string;
  title: string;
  why: string;
  impact: "high" | "medium";
  packages: string[]; // vertical package codes that deliver it
};

const has = (list: string[], ...v: string[]) => v.some((x) => list.includes(x));

export function opportunities(a: Answers): Opportunity[] {
  const out: Opportunity[] = [];
  const add = (o: Opportunity) => out.push(o);

  if (a.websiteStatus !== "good") {
    add({
      key: "post_prices",
      title: "Post today's prices online",
      why: "Most sellers compare yards on their phone before they load the truck. A price board that staff update in seconds brings them to you and cuts \"what's copper today?\" calls.",
      impact: "high",
      packages: ["website"],
    });
  }
  if (has(a.headaches, "phone_calls")) {
    add({
      key: "answer_24_7",
      title: "Answer the same questions 24/7",
      why: "An assistant that knows your prices, hours and prep rules answers on your site and Facebook, and hands off to staff when it is unsure.",
      impact: "high",
      packages: ["yard_assistant"],
    });
  }
  if (has(a.headaches, "turned_away")) {
    add({
      key: "prep_checker",
      title: "Stop turning loads away at the gate",
      why: "A \"Can I recycle this?\" checker with prep rules (drained tanks, evacuated refrigerant, tires on rims) means customers arrive ready.",
      impact: "medium",
      packages: ["website"],
    });
  }
  if (has(a.services, "containers") || has(a.goals, "container_growth")) {
    add({
      key: "containers",
      title: "Grow container service",
      why: "Online container requests and a dispatch board make it easy for contractors to order and for you to keep every container working.",
      impact: "high",
      packages: ["container_dispatch", "crm"],
    });
  }
  if (has(a.goals, "commercial_accounts") || has(a.services, "commercial_accounts", "demolition")) {
    add({
      key: "commercial",
      title: "Win more commercial and contractor accounts",
      why: "A pipeline of contractors, demolition crews and manufacturers with follow-ups turns one-time loads into steady volume.",
      impact: "high",
      packages: ["crm", "social"],
    });
  }
  if (a.outputs.length > 0 || has(a.goals, "better_buyers") || has(a.headaches, "buyer_prices")) {
    add({
      key: "buyers",
      title: "Get better prices for what you ship",
      why: "Comparing more mills, foundries, brokers and exporters for each grade — and asking for quotes per load — is often worth more than any change on the buy side.",
      impact: "high",
      packages: ["buyer_research", "buyer_outreach"],
    });
  }
  if (has(a.headaches, "margins")) {
    add({
      key: "margins",
      title: "Protect margins when markets move",
      why: "A daily check of market indicators against your buy prices flags a squeezed grade before a week of buying at the wrong price.",
      impact: "high",
      packages: ["price_research", "price_watch"],
    });
  }
  if (has(a.headaches, "scale_lines", "paperwork")) {
    add({
      key: "scale",
      title: "Shorten scale-house lines",
      why: "Sellers who register ID and vehicle before arriving move faster, and your records are complete for state reporting.",
      impact: "medium",
      packages: ["scale_checkin"],
    });
  }
  if (a.social.length <= 1 || has(a.goals, "community")) {
    add({
      key: "social",
      title: "Show up where locals look",
      why: "Regular price posts and \"what we take\" tips on Facebook and Google keep you top of mind without hours of work.",
      impact: "medium",
      packages: ["social", "social_autopilot"],
    });
  }
  if (has(a.goals, "more_walk_ins") || has(a.headaches, "slow_season")) {
    add({
      key: "alerts",
      title: "Bring sellers back when prices rise",
      why: "Sellers who opt in get a text when their grades move — a reason to bring in the load sitting in their garage.",
      impact: "medium",
      packages: ["price_alerts"],
    });
  }
  if (a.accounting === "paper" || has(a.headaches, "books") || has(a.goals, "clean_books")) {
    add({
      key: "books",
      title: "Know your margin by grade",
      why: "Books set up for scrap — purchases, cash payouts, sales by buyer — show which grades and buyers actually make money.",
      impact: "medium",
      packages: ["accounting"],
    });
  }
  if (a.materials.includes("catalytic_converters")) {
    add({
      key: "compliance",
      title: "Keep catalytic converter purchases compliant",
      why: "Converters carry extra seller-ID and record rules in many states. Pre-check-in captures what you need before the seller reaches the window.",
      impact: "medium",
      packages: ["scale_checkin"],
    });
  }

  return out.sort((x, y) => (x.impact === y.impact ? 0 : x.impact === "high" ? -1 : 1));
}

/** Upsell codes suggested by the snapshot (base packages are always included, so they are not listed). */
export function recommendedUpsells(list: Opportunity[], upsellCodes: string[]): string[] {
  const set = new Set<string>();
  for (const o of list) for (const p of o.packages) if (upsellCodes.includes(p)) set.add(p);
  return [...set];
}
