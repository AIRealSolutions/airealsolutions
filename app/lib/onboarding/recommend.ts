// Opportunity snapshot and add-on recommendations from the answers. Plain rules, browser-safe.

import type { Answers } from "./answers";
import { getIndustry } from "./industries";

export type Opportunity = { key: string; title: string; why: string; impact: "high" | "medium"; packages: string[] };

const has = (a: Answers, key: string, v: string) => {
  const x = a.industryAnswers[key];
  return Array.isArray(x) ? x.includes(v) : x === v;
};

export function opportunities(a: Answers): Opportunity[] {
  const out: Opportunity[] = [];
  const s = a.systems;
  const k = a.knowledge;
  const push = (o: Opportunity) => {
    if (!out.some((x) => x.key === o.key)) out.push(o);
  };

  // Shared, from the five systems
  if (s.scheduling.tool === "phone" || s.scheduling.improve.includes("online_booking") || a.goals.includes("no_missed_calls")) {
    push({ key: "answer_24_7", title: "Answer and book 24/7", why: "Calls, texts and chats after hours become booked appointments instead of voicemails.", impact: "high", packages: ["ai_receptionist", "sms_reminders"] });
  }
  if (s.scheduling.improve.includes("no_shows") || s.scheduling.improve.includes("reminders") || has(a, "noShows", "high") || has(a, "noShows", "medium")) {
    push({ key: "no_shows", title: "Cut no-shows", why: "Text reminders with one-tap confirm and reschedule fill the calendar.", impact: "high", packages: ["sms_reminders", "hc_no_show_reducer"] });
  }
  if (s.crm.tool === "none" || s.crm.tool === "spreadsheet" || s.crm.improve.includes("follow_ups")) {
    push({ key: "follow_up", title: "Never lose a lead", why: "One customer list with follow-up reminders means no lead falls through the cracks.", impact: "high", packages: ["re_lead_nurture_agent"] });
  }
  if (s.social.tool === "inactive" || s.social.tool === "occasional" || s.social.improve.includes("consistent")) {
    push({ key: "social", title: "Post consistently without the work", why: "Drafts in your voice every week, posted only when you approve.", impact: "medium", packages: ["social_autopilot"] });
  }
  if (a.goals.includes("reviews") || s.social.improve.includes("reviews") || (k && k.testimonials.length === 0)) {
    push({ key: "reviews", title: "More five-star reviews", why: "Ask happy customers at the right moment; reviews drive local search.", impact: "medium", packages: ["review_booster"] });
  }
  if (s.accounting.tool === "paper" || s.accounting.improve.includes("current_books") || a.goals.includes("clean_books")) {
    push({ key: "books", title: "Books that keep themselves current", why: "Bank transactions categorized and a monthly close ready for review.", impact: "medium", packages: ["bookkeeping_agent"] });
  }
  if (s.accounting.improve.includes("get_paid") || s.accounting.improve.includes("invoicing") || a.goals.includes("get_paid")) {
    push({ key: "payments", title: "Get paid faster", why: "Invoices with a pay button in the customer portal.", impact: "medium", packages: ["online_payments"] });
  }
  if (s.marketing.tool === "word_of_mouth" || s.marketing.improve.includes("repeat") || a.goals.includes("repeat")) {
    push({ key: "repeat", title: "Turn past customers into repeat business", why: "A monthly newsletter keeps you in front of everyone you've served.", impact: "medium", packages: ["email_newsletter"] });
  }

  // Industry-specific
  switch (a.industry) {
    case "real_estate":
      if (has(a, "specialties", "hud_reo") || has(a, "leadSources", "gov_listings")) push({ key: "gov_listings", title: "Win more HUD & government-owned deals", why: "Track bid periods and deadlines and alert matching buyers automatically.", impact: "high", packages: ["re_gov_listings_desk"] });
      if (has(a, "specialties", "sellers")) push({ key: "listings", title: "Launch every listing in minutes", why: "Property page, flyer, posts and emails from one form.", impact: "high", packages: ["re_listing_launch", "re_showing_desk"] });
      if (has(a, "transactionTools", "paper") || !a.industryAnswers.transactionTools) push({ key: "transactions", title: "No missed contract deadlines", why: "Due-diligence and closing dates tracked with reminders, visible to clients in the portal.", impact: "high", packages: ["re_transaction_tracker"] });
      if (has(a, "idx", "yes")) push({ key: "idx", title: "Keep buyers searching on your site", why: "IDX search with saved-search alerts in the client portal.", impact: "medium", packages: ["re_idx_search"] });
      break;
    case "financial_advising":
      push({ key: "review_prep", title: "Walk into every review prepared", why: "A one-page brief before every meeting from the CRM and open items.", impact: "high", packages: ["fa_review_prep"] });
      if (!has(a, "complianceReview", "none")) push({ key: "compliance", title: "Compliance without the bottleneck", why: "Route content to your reviewer and archive what's approved.", impact: "high", packages: ["fa_compliance_archive"] });
      if (has(a, "services", "retirement") || has(a, "clientSegments", "pre_retirees")) push({ key: "seminars", title: "Fill your workshops", why: "Event pages, registrations and reminders that bring prospects in.", impact: "medium", packages: ["fa_seminar_manager"] });
      push({ key: "onboarding", title: "Paperless new-client onboarding", why: "Risk questionnaire, data gathering and e-signatures in the portal.", impact: "medium", packages: ["fa_onboarding_esign"] });
      break;
    case "health_care":
      push({ key: "intake", title: "No more clipboards", why: "Intake and consent done in the portal before the visit.", impact: "high", packages: ["hc_digital_intake"] });
      if (has(a, "payer", "insurance") || has(a, "payer", "both")) push({ key: "insurance", title: "Fewer insurance surprises", why: "Cards collected and eligibility flagged before the visit.", impact: "medium", packages: ["hc_insurance_check"] });
      if (has(a, "visitTypes", "telehealth")) push({ key: "telehealth", title: "Telehealth from the portal", why: "Patients join video visits with one tap.", impact: "medium", packages: ["hc_telehealth"] });
      push({ key: "recalls", title: "Bring overdue patients back", why: "Recall lists and personal invitations to book.", impact: "medium", packages: ["hc_recall_agent"] });
      break;
    case "home_repair":
      if (has(a, "emergency", "24_7") || has(a, "emergency", "extended")) push({ key: "after_hours", title: "Capture emergency calls at night", why: "Triage emergencies to on-call and book the rest automatically.", impact: "high", packages: ["hr_after_hours_agent"] });
      push({ key: "dispatch", title: "Dispatch from one board", why: "See every tech, job and route; customers get arrival alerts.", impact: "high", packages: ["hr_dispatch_board", "hr_tech_app"] });
      push({ key: "quotes", title: "Close more estimates", why: "Good-better-best options customers approve online.", impact: "medium", packages: ["hr_instant_quote"] });
      if (has(a, "trades", "hvac") || has(a, "trades", "plumbing") || has(a, "trades", "pest")) push({ key: "memberships", title: "Recurring revenue from maintenance plans", why: "Memberships with automatic visit scheduling.", impact: "high", packages: ["hr_maintenance_plans"] });
      break;
    case "construction":
      push({ key: "change_orders", title: "Signed change orders, every time", why: "Priced, signed and added to the schedule before work proceeds.", impact: "high", packages: ["cn_change_orders"] });
      push({ key: "client_updates", title: "Clients see progress without calling", why: "Daily logs and photos become weekly updates in the portal.", impact: "high", packages: ["cn_daily_logs"] });
      push({ key: "bids", title: "Win more bids", why: "A bid calendar and follow-ups until every bid has a decision.", impact: "medium", packages: ["cn_bid_manager"] });
      if (has(a, "billing", "draws") || has(a, "billing", "cost_plus")) push({ key: "draws", title: "Faster draws", why: "Lender-ready draw requests and retainage tracking.", impact: "medium", packages: ["cn_draw_billing"] });
      push({ key: "subs", title: "Subs and paperwork under control", why: "Certificates of insurance and lien waivers tracked before you pay.", impact: "medium", packages: ["cn_sub_portal"] });
      break;
    case "general":
      if (a.special.trim()) push({ key: "custom", title: "Your custom feature, scoped", why: "We'll design and price what you described before any work starts.", impact: "high", packages: ["gb_custom_feature"] });
      break;
  }
  if (k && k.issues.length) {
    push({ key: "site_gaps", title: "Fix what your current site is missing", why: k.issues.slice(0, 2).join(" "), impact: "medium", packages: [] });
  }
  return out.sort((x, y) => (x.impact === y.impact ? 0 : x.impact === "high" ? -1 : 1));
}

/** Add-on codes the snapshot recommends that exist in this catalog. */
export function recommendedAddons(list: Opportunity[], available: string[]): string[] {
  return [...new Set(list.filter((o) => o.impact === "high").flatMap((o) => o.packages))].filter((c) => available.includes(c));
}

/** One-line description for the Factory project summary. */
export function summaryLine(a: Answers): string {
  const def = getIndustry(a.industry);
  const place = a.serviceArea || [a.city, a.state].filter(Boolean).join(", ");
  return `${def.name}${place ? ` in ${place}` : ""}. Goals: ${a.goals.join(", ").replace(/_/g, " ") || "not set"}.${a.special ? ` Special request: ${a.special}` : ""}`.slice(0, 1900);
}
