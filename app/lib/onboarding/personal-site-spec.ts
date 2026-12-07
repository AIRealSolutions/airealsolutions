// Instant preview for PERSONAL agents (privacy, scheduling, family care, news, email, travel, stocks, shopping, legal,
// security, home automation, and the Personal Assistant bundle, whose preview shows every area it covers).
// A personal agent is not a business website: the preview is the person's own dashboard — what the agent is doing for
// them, with forms that really work (report a scam, request a removal, add a family member, ask the agent).
// Run through sanitizeSiteSpec like every preview.

import type { Answers } from "./answers";
import { getIndustry } from "./industries";
import type { SystemCode } from "./systems";
import { sanitizeSiteSpec, type SiteSection, type SiteSpec } from "../site-spec";

type Field = SiteSpec["entities"][number]["fields"][number];
type Module = {
  route: string;
  nav: string;
  title: string;
  intro: string;
  checklist?: { heading: string; items: [string, string][] };
  entity: { key: string; label: string; fields: Field[]; demo: Record<string, string>[] };
  form?: { key: string; heading: string; title: string; submit: string; success: string; fields: string[] };
  automations: { trigger: string; action: string; needs_approval: boolean }[];
};

const item = (title: string, body = "", value = "", points: string[] = []) => ({ title, body, value, points });
const section = (s: Partial<SiteSection> & Pick<SiteSection, "type">): SiteSection => ({
  heading: "", body: "", items: [], form: "", entity: "", cta_label: "", cta_route: "", ...s,
});
const f = (key: string, label: string, type: Field["type"] = "text", required = false, options: string[] = []): Field => ({ key, label, type, required, options });

function modules(agent: string): Partial<Record<SystemCode, Module[]>> {
  return {
    privacy: [
      {
        route: "/exposures", nav: "Exposures", title: "Where your information is exposed",
        intro: `${agent} scans people-search and data-broker sites for your name, address and phone, files removal requests, and checks again every month in case you're re-listed. Demo results below.`,
        entity: {
          key: "exposures", label: "Exposures",
          fields: [f("site", "Site", "text", true), f("found", "What's listed"), f("status", "Status", "select", true, ["Found", "Removal requested", "Removed", "Re-listed"]), f("checked", "Last checked", "date")],
          demo: [
            { site: "Demo: people-search site A", found: "Name, home address, phone, relatives", status: "Removal requested" },
            { site: "Demo: people-search site B", found: "Name, age, past addresses", status: "Removed" },
            { site: "Demo: data broker C", found: "Name, email, phone", status: "Found" },
            { site: "Demo: background-check site D", found: "Name, address", status: "Re-listed" },
          ],
        },
        form: { key: "removal_request", heading: "Found yourself somewhere else?", title: "Ask for a removal", submit: "Send to " + agent, success: `Thanks — ${agent} will file the removal and show its status here.`, fields: ["site", "found"] },
        automations: [
          { trigger: "Monthly", action: "Scan data-broker and people-search sites and file removals", needs_approval: false },
          { trigger: "A removed listing comes back", action: "Re-file the removal and tell you", needs_approval: false },
        ],
      },
      {
        route: "/alerts", nav: "Alerts", title: "Breach and scam alerts",
        intro: `${agent} watches for your email and phone in new data breaches and helps you spot scams. Report a suspicious call, text or email and ${agent} tells you what it is and what to do.`,
        entity: {
          key: "scam_reports", label: "Scam reports",
          fields: [f("kind", "What was it?", "select", true, ["Phone call", "Text message", "Email", "Social media", "Other"]), f("from", "From (number, email or name)"), f("message", "What did it say?", "textarea", true), f("date", "When", "date"), f("verdict", "Janus's verdict", "select", false, ["Checking", "Scam — ignore and block", "Looks legitimate", "Act now — see steps"])],
          demo: [
            { kind: "Text message", from: "Demo: +1 (555) 010-2000", message: "Your package is held — pay $1.99 redelivery fee at this link", verdict: "Scam — ignore and block" },
            { kind: "Email", from: "Demo: security@bank-alerts.example", message: "Unusual sign-in. Confirm your account.", verdict: "Scam — ignore and block" },
          ],
        },
        form: { key: "report_scam", heading: "Got something suspicious?", title: "Report it", submit: "Check it for me", success: `${agent} is checking it. You'll see the verdict here — never reply to or click the original.`, fields: ["kind", "from", "message", "date"] },
        automations: [
          { trigger: "Your email or phone appears in a new breach", action: "Alert you with exactly what leaked and what to change", needs_approval: false },
          { trigger: "You report a suspicious message", action: "Check it and reply with a verdict and next steps", needs_approval: false },
        ],
      },
      {
        route: "/devices", nav: "Devices", title: "Device & account check-up",
        intro: `A short, plain-English checklist for every phone, computer and account in the house. ${agent} never asks for your passwords.`,
        checklist: {
          heading: "Your check-up",
          items: [
            ["Two-step sign-in on email and bank", "The single biggest protection for your accounts."],
            ["A password manager", "One strong, unique password per site — you only remember one."],
            ["Phones and computers updated", "Turn on automatic updates."],
            ["Wi-Fi router password changed", "Replace the default password on the sticker."],
            ["Credit freeze", "Free at all three bureaus; stops new accounts in your name."],
            ["Kids' devices", "Age-appropriate settings and app approvals."],
          ],
        },
        entity: {
          key: "devices", label: "Devices",
          fields: [f("device", "Device", "text", true), f("owner", "Whose is it?"), f("status", "Status", "select", false, ["Not started", "In progress", "Done"])],
          demo: [{ device: "Demo: iPhone", owner: "Me", status: "Done" }, { device: "Demo: family laptop", owner: "Everyone", status: "In progress" }],
        },
        form: { key: "add_device", heading: "Add a device", title: "Add a device", submit: "Add device", success: `Added. ${agent} will walk you through its check-up.`, fields: ["device", "owner"] },
        automations: [{ trigger: "A device check-up item is due", action: "Send a step-by-step guide", needs_approval: false }],
      },
    ],
    inbox: [{
      route: "/inbox", nav: "Inbox", title: "Your inbox, handled",
      intro: `${agent} sorts the mail that matters to the top, summarizes the rest in a daily digest, and drafts replies you approve. Nothing is sent without your OK.`,
      entity: { key: "digest", label: "Today's digest", fields: [f("from", "From", "text", true), f("subject", "Subject", "text", true), f("action", "Suggested action", "select", false, ["Reply", "Pay", "Schedule", "Read later", "Unsubscribe"])], demo: [{ from: "Demo: Dentist's office", subject: "Appointment reminder", action: "Schedule" }, { from: "Demo: Utility company", subject: "Your bill is ready", action: "Pay" }] },
      automations: [{ trigger: "Every morning", action: "Send your inbox digest", needs_approval: false }, { trigger: "A reply is drafted", action: "Wait for your approval before sending", needs_approval: true }],
    }],
    calendar: [{
      route: "/calendar", nav: "Calendar", title: "One calendar for everything",
      intro: `${agent} keeps one calendar for you and the family, sends a plan every morning, and reminds people before things start.`,
      entity: { key: "events", label: "Coming up", fields: [f("what", "What", "text", true), f("when", "When", "date", true), f("who", "Who")], demo: [{ what: "Demo: Soccer practice", who: "Kids" }, { what: "Demo: Doctor's appointment", who: "Me" }] },
      form: { key: "add_event", heading: "Add something", title: "Add to the calendar", submit: "Add", success: "Added — reminders are set.", fields: ["what", "when", "who"] },
      automations: [{ trigger: "Every morning", action: "Send today's plan", needs_approval: false }],
    }],
    care: [{
      route: "/care", nav: "Care", title: "Care, shared by the family",
      intro: `${agent} keeps appointments, medications and updates in one place so the whole family knows what's happening.`,
      entity: { key: "care_log", label: "Care updates", fields: [f("update", "Update", "textarea", true), f("by", "From"), f("date", "Date", "date")], demo: [{ update: "Demo: Mom's checkup went well; next visit in 3 months.", by: "Sarah" }] },
      form: { key: "care_update", heading: "Share an update", title: "Post an update", submit: "Share with the family", success: "Shared with everyone on the care team.", fields: ["update", "by"] },
      automations: [{ trigger: "Medication time", action: "Remind and confirm it was taken", needs_approval: false }],
    }],
    news: [{
      route: "/briefing", nav: "Briefing", title: "Your daily briefing",
      intro: `${agent} brings you the stories you follow from sources you trust, with links, and opinion labeled as opinion.`,
      entity: { key: "topics", label: "Topics you follow", fields: [f("topic", "Topic", "text", true), f("alerts", "Alerts", "select", false, ["Daily briefing", "Breaking only", "Weekly"])], demo: [{ topic: "Demo: Local schools", alerts: "Daily briefing" }, { topic: "Demo: NC housing bills", alerts: "Breaking only" }] },
      form: { key: "add_topic", heading: "Follow a topic", title: "Follow a topic", submit: "Follow", success: "Added to your briefing.", fields: ["topic", "alerts"] },
      automations: [{ trigger: "Every morning", action: "Send your briefing", needs_approval: false }],
    }],
    travel: [{
      route: "/trips", nav: "Trips", title: "Your trips",
      intro: `${agent} plans trips around how you like to travel, watches prices and keeps the itinerary in one place. Nothing is booked without your approval.`,
      entity: { key: "trips", label: "Trips", fields: [f("destination", "Where", "text", true), f("dates", "When"), f("budget", "Budget"), f("status", "Status", "select", false, ["Planning", "Watching prices", "Booked"])], demo: [{ destination: "Demo: Charleston, SC", dates: "Spring", status: "Watching prices" }] },
      form: { key: "plan_trip", heading: "Plan a trip", title: "Plan a trip", submit: "Start planning", success: `${agent} is on it — options will show up here.`, fields: ["destination", "dates", "budget"] },
      automations: [{ trigger: "A watched price drops", action: "Alert you with the option to book", needs_approval: true }],
    }],
    investing: [{
      route: "/watchlist", nav: "Watchlist", title: "Your watchlist",
      intro: `${agent} explains what's moving the companies you follow, in plain English. Research and alerts only — not financial advice, and no trading.`,
      entity: { key: "watchlist", label: "Watchlist", fields: [f("symbol", "Symbol", "text", true), f("why", "Why you follow it")], demo: [{ symbol: "Demo: AAPL", why: "Own shares" }, { symbol: "Demo: VTI", why: "Retirement" }] },
      form: { key: "add_symbol", heading: "Add to your watchlist", title: "Add a symbol", submit: "Add", success: "Added — you'll get alerts when it moves or reports.", fields: ["symbol", "why"] },
      automations: [{ trigger: "Earnings or a big move", action: "Send a plain-English recap", needs_approval: false }],
    }],
    legal: [{
      route: "/documents", nav: "Documents", title: "Your legal documents & deadlines",
      intro: `${agent} keeps your leases, contracts, notices and estate papers in one place, explains each in plain English and tracks every deadline. Legal information, not legal advice — for advice, ${agent} points you to a licensed attorney.`,
      checklist: { heading: "Before you sign anything", items: [["Read the summary", "What it says, what you're agreeing to and the key dates."], ["Check the flagged terms", "Unusual or one-sided clauses are highlighted."], ["Ask a lawyer if it matters", "Bring the questions list to a licensed attorney."]] },
      entity: { key: "documents", label: "Documents", fields: [f("document", "Document", "text", true), f("kind", "Type", "select", false, ["Lease", "Contract", "Court or legal notice", "Will & estate", "Other"]), f("deadline", "Next deadline", "date"), f("status", "Status", "select", false, ["To review", "Explained", "With my lawyer", "Done"])], demo: [{ document: "Demo: Apartment lease renewal", kind: "Lease", status: "Explained" }, { document: "Demo: Small claims hearing notice", kind: "Court or legal notice", status: "To review" }] },
      form: { key: "add_document", heading: "Add a document or deadline", title: "Add a document", submit: "Add it", success: `Added — ${agent} will summarize it and remind you before the deadline.`, fields: ["document", "kind", "deadline"] },
      automations: [{ trigger: "A deadline or court date is 14 days away", action: "Remind you and list the next steps", needs_approval: false }, { trigger: "A document needs legal advice", action: "Suggest the right kind of NC attorney", needs_approval: false }],
    }],
    security: [{
      route: "/alerts", nav: "Alerts", title: "Your home, watched",
      intro: `${agent} brings every camera, doorbell, lock and alarm into one feed, filters the false alarms and tells you only what matters. Nothing is unlocked or disarmed without you — and emergencies go to 911.`,
      entity: { key: "alerts", label: "Recent alerts", fields: [f("what", "What happened", "text", true), f("where", "Where"), f("level", "Level", "select", false, ["Info", "Check this", "Urgent"])], demo: [{ what: "Demo: Package delivered", where: "Front door", level: "Info" }, { what: "Demo: Back gate opened at 2:14 a.m.", where: "Backyard", level: "Check this" }] },
      automations: [{ trigger: "An unusual alert", action: "Text you with the clip and what it likely is", needs_approval: false }],
    }, {
      route: "/codes", nav: "Codes", title: "Codes & keys",
      intro: `Who has a key or code to your home, and temporary codes for guests and contractors that expire on their own.`,
      entity: { key: "codes", label: "Codes & keys", fields: [f("person", "Person", "text", true), f("access", "Access", "select", false, ["Key", "Permanent code", "Temporary code"]), f("expires", "Expires", "date")], demo: [{ person: "Demo: Dog walker", access: "Temporary code" }, { person: "Demo: Neighbor", access: "Key" }] },
      form: { key: "add_code", heading: "Give someone access", title: "Request a code", submit: "Request", success: `${agent} will set it up for your approval.`, fields: ["person", "access", "expires"] },
      automations: [{ trigger: "A temporary code is requested", action: "Create it after you approve", needs_approval: true }],
    }],
    home: [{
      route: "/automations", nav: "Automations", title: "Your automations",
      intro: `${agent} runs your house on Home Assistant. Describe a routine in plain English; he writes it and shows it to you before it runs.`,
      entity: { key: "automations", label: "Automations", fields: [f("name", "Automation", "text", true), f("when", "When"), f("status", "Status", "select", false, ["Proposed", "On", "Paused"])], demo: [{ name: "Demo: Porch lights at sunset", when: "Every evening", status: "On" }, { name: "Demo: Leak under the sink", when: "Sensor gets wet", status: "On" }] },
      form: { key: "new_automation", heading: "Describe an automation", title: "New automation", submit: "Send to Daedalus", success: "Got it — you'll see the automation to approve before it turns on.", fields: ["name", "when"] },
      automations: [{ trigger: "A new automation is written", action: "Show it to you for approval before enabling", needs_approval: true }, { trigger: "A device goes offline or a battery runs low", action: "Alert you", needs_approval: false }],
    }],
    shopping: [{
      route: "/list", nav: "List", title: "Your shopping list",
      intro: `${agent} compares prices, watches for deals and checks reviews for the things on your list. Nothing is bought without your OK.`,
      entity: { key: "wishlist", label: "Watching", fields: [f("item", "Item", "text", true), f("target", "Target price"), f("status", "Status", "select", false, ["Watching", "Deal found", "Bought"])], demo: [{ item: "Demo: Robot vacuum", target: "$250", status: "Watching" }] },
      form: { key: "add_item", heading: "Add something to watch", title: "Add an item", submit: "Watch it", success: `${agent} will tell you when it hits your price.`, fields: ["item", "target"] },
      automations: [{ trigger: "Price drops below your target", action: "Alert you with the best place to buy", needs_approval: true }],
    }],
  };
}

export function buildPersonalSiteSpec(a: Answers): SiteSpec {
  const def = getIndustry(a.industry);
  const agent = def.agent.name;
  const name = (a.brandName || a.businessName).trim() || "My";
  const owner = /family|household/i.test(name) ? name : `${name}`;
  const all = modules(agent);
  // Only the agent's own area (its first system); other systems are shared plumbing, not pages.
  // A bundle (the Personal Assistant) shows every area it covers.
  const areas = (def.bundle ? def.systems ?? [] : [def.systems?.[0] ?? ""]) as SystemCode[];
  const mods = areas.flatMap((c) => all[c] ?? []).slice(0, 5);
  const family = a.addons.some((c) => /family/.test(c));

  const home: SiteSection[] = [
    section({
      type: "hero",
      heading: a.tagline.trim() || def.tagline,
      body: `${agent} is your personal ${def.agent.title.toLowerCase().replace(/\s*specialist$/, "")} agent, working for ${owner}. Here's what ${def.agent.pronoun === "she" ? "she's" : def.agent.pronoun === "he" ? "he's" : "they're"} doing for you.`,
      cta_label: mods[0] ? `See ${mods[0].nav.toLowerCase()}` : `Ask ${agent}`,
      cta_route: mods[0]?.route ?? "/ask",
    }),
    section({ type: "features", heading: `What ${agent} does for you`, items: def.agent.skills.slice(0, 6).map((s) => item(s)) }),
    section({
      type: "steps",
      heading: "How it works",
      items: [
        item(`Tell ${agent} what to watch`, "Your name, email, phone — whatever this agent needs, and nothing more."),
        item(`${agent} works in the background`, "Checks, alerts and summaries arrive on their own."),
        item("You stay in charge", "Anything that sends, buys, books or shares waits for your OK."),
      ],
    }),
    section({ type: "cta", heading: "Questions or something to add?", cta_label: `Ask ${agent}`, cta_route: "/ask" }),
  ];

  const pages: SiteSpec["pages"] = [{ route: "/", title: owner, nav_label: "Home", sections: home }];
  const entities: SiteSpec["entities"] = [];
  const forms: SiteSpec["forms"] = [];
  const demo_data: SiteSpec["demo_data"] = [];
  const automations: SiteSpec["automations"] = [];

  for (const m of mods) {
    pages.push({
      route: m.route, title: m.title, nav_label: m.nav,
      sections: [
        section({ type: "text", heading: m.title, body: m.intro }),
        ...(m.checklist ? [section({ type: "features", heading: m.checklist.heading, items: m.checklist.items.map(([t, b]) => item(t, b)) })] : []),
        section({ type: "table", heading: m.entity.label, entity: m.entity.key }),
        ...(m.form ? [section({ type: "form", heading: m.form.heading, form: m.form.key })] : []),
      ],
    });
    entities.push({ key: m.entity.key, label: m.entity.label, fields: m.entity.fields });
    demo_data.push({ entity: m.entity.key, rows: m.entity.demo });
    if (m.form) forms.push({ key: m.form.key, entity: m.entity.key, title: m.form.title, submit_label: m.form.submit, success_message: m.form.success, fields: m.form.fields });
    automations.push(...m.automations);
  }

  if (family) {
    pages.push({
      route: "/family", title: "Family", nav_label: "Family",
      sections: [
        section({ type: "text", heading: "Your family", body: `Add the people ${agent} looks after. Each person gets their own alerts; you see everything in one place.` }),
        section({ type: "table", heading: "Family members", entity: "family" }),
        section({ type: "form", heading: "Add someone", form: "add_family" }),
      ],
    });
    entities.push({ key: "family", label: "Family members", fields: [f("name", "Name", "text", true), f("relationship", "Relationship", "select", false, ["Spouse / partner", "Child", "Parent", "Other"]), f("email", "Email (for their own alerts)", "email")] });
    forms.push({ key: "add_family", entity: "family", title: "Add a family member", submit_label: "Add", success_message: `Added. ${agent} will start looking after them too.`, fields: ["name", "relationship", "email"] });
    demo_data.push({ entity: "family", rows: [{ name: "Demo: Alex", relationship: "Spouse / partner" }] });
  }

  pages.push({
    route: "/ask", title: `Ask ${agent}`, nav_label: `Ask ${agent}`,
    sections: [
      section({ type: "text", heading: `Ask ${agent}`, body: `Ask a question or tell ${agent} something to take care of. ${def.code === "privacy_tools" ? `${agent} never asks for your passwords.` : ""}`.trim() }),
      section({ type: "form", heading: "Your message", form: "ask" }),
    ],
  });
  entities.push({ key: "questions", label: "Questions", fields: [f("question", "Your question or request", "textarea", true), f("email", "Where should we reply?", "email", true)] });
  forms.push({ key: "ask", entity: "questions", title: `Ask ${agent}`, submit_label: "Send", success_message: `${agent} got it and will reply by email.`, fields: ["question", "email"] });
  automations.push({ trigger: "You send a question", action: `${agent} replies by email; anything that sends, buys or shares waits for your OK`, needs_approval: false });

  return sanitizeSiteSpec(
    {
      brand: { name: owner, tagline: a.tagline.trim() || def.tagline, primary_color: a.primaryColor, accent_color: a.accentColor, tone: a.tone },
      pages, entities, forms, automations, demo_data,
    },
    owner,
  );
}
