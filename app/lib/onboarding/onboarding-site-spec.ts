// Builds the instant-preview Site Spec (template, no AI) from onboarding answers: the public site plus the customer
// portal (requests, messages, schedule changes), whose forms really work in the Factory preview. The result is run
// through sanitizeSiteSpec, the same cleaner the preview renderer uses, so what is saved is exactly what is drawn.

import type { Answers } from "./answers";
import { getIndustry } from "./industries";
import { labelOf, NOTICE_HOURS, PORTAL_CHANNELS, RESCHEDULE_RULES } from "./systems";
import { sanitizeSiteSpec, type SiteSection, type SiteSpec } from "../site-spec";
import { buildPersonalSiteSpec } from "./personal-site-spec";

const item = (title: string, body = "", value = "", points: string[] = []) => ({ title, body, value, points });
const section = (s: Partial<SiteSection> & Pick<SiteSection, "type">): SiteSection => ({
  heading: "", body: "", items: [], form: "", entity: "", cta_label: "", cta_route: "", ...s,
});
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function buildOnboardingSiteSpec(a: Answers): SiteSpec {
  const def = getIndustry(a.industry);
  // Personal agents get a personal dashboard, not a business website.
  if (def.track === "personal") return buildPersonalSiteSpec(a);
  const k = a.knowledge;
  const name = (a.brandName || a.businessName).trim() || `Your ${def.short.toLowerCase()} business`;
  const place = a.serviceArea.trim() || [a.city.trim(), a.state.trim()].filter(Boolean).join(", ");
  const P = def.portal;
  const schedule = P.scheduleNoun;
  const client = P.clientNoun;
  const requestLabels = a.portalRequests.map((r) => labelOf(P.requestTypes, r));
  const featureLabels = a.portalFeatures.map((f) => labelOf(P.features, f));
  const bookingLabels = a.bookingTypes.map((t) => labelOf(def.scheduling.types, t));
  const services = (k?.services.length ? k.services : def.industryAddons.length && def.code !== "general" ? def.focus : [String(a.industryAnswers.offerings || "Our services")]).slice(0, 9);
  const rule = a.rescheduleRule;
  const notice = labelOf(NOTICE_HOURS, a.noticeHours);
  const contactLine = [a.phone && `Call ${a.phone}`, a.hours && `Open ${a.hours}`].filter(Boolean).join(" · ");

  const home: SiteSection[] = [
    section({
      type: "hero",
      heading: a.tagline.trim() || `${name}${place ? ` — serving ${place}` : ""}`,
      body: k?.about ? k.about.slice(0, 260) : `${def.tagline} Book online, send a request, and follow everything in your ${client} portal.`,
      cta_label: `Book a ${schedule}`,
      cta_route: "/book",
    }),
    section({
      type: "features",
      heading: "What we do",
      items: services.map((s) => item(s)),
    }),
    section({
      type: "steps",
      heading: "How it works",
      items: [
        item(`Book a ${schedule}`, "Pick a time online that works for you."),
        item("Use your portal", `Send requests, message us and see status in your ${client} portal.`),
        item("Change plans easily", rule === "staff_only" ? "Message us and we'll move things for you." : `Reschedule or cancel online up to ${notice} ahead.`),
      ],
    }),
  ];
  if (k?.testimonials.length) {
    home.push(section({ type: "testimonials", heading: "What people say", items: k.testimonials.slice(0, 4).map((t) => item(t.who || "A happy " + client, t.quote)) }));
  }
  if (k?.credentials.length) {
    home.push(section({ type: "features", heading: "Credentials", items: k.credentials.slice(0, 6).map((c) => item(c)) }));
  }
  home.push(section({ type: "cta", heading: "Already working with us?", body: `Open your ${client} portal to send a request, message us or change a ${schedule}.`, cta_label: "Open the portal", cta_route: "/portal" }));

  const portalSections: SiteSection[] = [
    section({
      type: "text",
      heading: `Your ${client} portal`,
      body: `Everything in one place: send a request, message our team, and ${rule === "staff_only" ? "ask us to change" : rule === "request" ? "request a change to" : "change"} a ${schedule}.\n` +
        `We answer by ${a.portalChannels.map((c) => labelOf(PORTAL_CHANNELS, c).toLowerCase()).join(", ")}.`,
    }),
    section({ type: "features", heading: "In your portal", items: [...featureLabels.map((f) => item(f)), ...(a.portalExtra.trim() ? [item(a.portalExtra.trim().slice(0, 80))] : [])].slice(0, 12) }),
    section({ type: "table", heading: "Your requests", entity: "requests" }),
    section({ type: "form", heading: "Send a request", form: "request" }),
    section({ type: "table", heading: `Upcoming ${schedule}s`, entity: "appointments" }),
    section({
      type: "form",
      heading: rule === "self_serve" ? `Reschedule or cancel a ${schedule}` : `Request a change to a ${schedule}`,
      body: `${labelOf(RESCHEDULE_RULES, rule)}. Changes need at least ${notice} notice.`,
      form: "schedule_change",
    }),
    section({ type: "form", heading: "Message our team", form: "message" }),
  ];

  const pages: SiteSpec["pages"] = [
    { route: "/", title: name, nav_label: "Home", sections: home },
    {
      route: "/book",
      title: `Book a ${schedule}`,
      nav_label: "Book",
      sections: [
        section({ type: "text", heading: `Book a ${schedule}`, body: `Choose the type of ${schedule} and a time that suits you. You'll get a confirmation and reminders.` }),
        section({ type: "form", heading: "Request a time", form: "booking" }),
      ],
    },
    { route: "/portal", title: `${cap(client)} portal`, nav_label: "Portal", sections: portalSections },
  ];
  if (k?.faqs.length) {
    pages.push({ route: "/faq", title: "Questions", nav_label: "FAQ", sections: [section({ type: "faq", heading: "Frequently asked questions", items: k.faqs.slice(0, 12).map((f) => item(f.q, f.a)) })] });
  }
  pages.push({
    route: "/about",
    title: "About us",
    nav_label: "About",
    sections: [
      section({ type: "text", heading: `About ${name}`, body: k?.about || `${name} serves ${place || "our community"}. ${def.tagline}` }),
      ...(k?.team.length ? [section({ type: "features", heading: "Our team", items: k.team.slice(0, 9).map((t) => item(t.name, t.role)) })] : []),
      ...(k?.policies.length ? [section({ type: "text", heading: "Our policies", body: k.policies.slice(0, 8).map((p) => `• ${p}`).join("\n") })] : []),
    ],
  });
  pages.push({
    route: "/contact",
    title: "Contact",
    nav_label: "Contact",
    sections: [section({ type: "text", heading: "Get in touch", body: [contactLine, k?.business.street && `${k.business.street}, ${k.business.city} ${k.business.state} ${k.business.zip}`].filter(Boolean).join("\n") || "We'd love to hear from you." }), section({ type: "form", heading: "Send us a note", form: "contact" })],
  });

  const today = new Date();
  const day = (n: number) => new Date(today.getTime() + n * 86400000).toISOString().slice(0, 10);
  const spec = {
    brand: { name, tagline: a.tagline.trim() || def.tagline, primary_color: a.primaryColor, accent_color: a.accentColor, tone: a.tone },
    pages,
    entities: [
      {
        key: "appointments", label: `${cap(schedule)}s`,
        fields: [
          { key: "name", label: "Your name", type: "text", required: true, options: [] },
          { key: "email", label: "Email", type: "email", required: true, options: [] },
          { key: "phone", label: "Phone", type: "phone", required: false, options: [] },
          { key: "type", label: `Type of ${schedule}`, type: "select", required: true, options: bookingLabels.length ? bookingLabels : [cap(schedule)] },
          { key: "date", label: "Preferred date", type: "date", required: true, options: [] },
          { key: "time", label: "Preferred time", type: "select", required: false, options: ["Morning", "Midday", "Afternoon", "Evening"] },
          { key: "notes", label: "Anything we should know?", type: "textarea", required: false, options: [] },
        ],
      },
      {
        key: "requests", label: "Requests",
        fields: [
          { key: "name", label: "Your name", type: "text", required: true, options: [] },
          { key: "email", label: "Email", type: "email", required: true, options: [] },
          { key: "type", label: "Request type", type: "select", required: true, options: requestLabels.length ? requestLabels : ["Question"] },
          { key: "details", label: "Details", type: "textarea", required: true, options: [] },
          { key: "status", label: "Status", type: "select", required: false, options: ["New", "In progress", "Waiting on you", "Done"] },
        ],
      },
      {
        key: "schedule_changes", label: "Schedule changes",
        fields: [
          { key: "name", label: "Your name", type: "text", required: true, options: [] },
          { key: "email", label: "Email", type: "email", required: true, options: [] },
          { key: "change", label: "What would you like to do?", type: "select", required: true, options: ["Reschedule", "Cancel"] },
          { key: "current_date", label: `Current ${schedule} date`, type: "date", required: true, options: [] },
          { key: "new_date", label: "New date (if rescheduling)", type: "date", required: false, options: [] },
          { key: "reason", label: "Reason (optional)", type: "textarea", required: false, options: [] },
        ],
      },
      {
        key: "messages", label: "Messages",
        fields: [
          { key: "name", label: "Your name", type: "text", required: true, options: [] },
          { key: "email", label: "Email", type: "email", required: true, options: [] },
          { key: "reply_by", label: "Reply by", type: "select", required: false, options: a.portalChannels.map((c) => labelOf(PORTAL_CHANNELS, c)) },
          { key: "message", label: "Message", type: "textarea", required: true, options: [] },
        ],
      },
      {
        key: "contacts", label: "Contacts",
        fields: [
          { key: "name", label: "Name", type: "text", required: true, options: [] },
          { key: "email", label: "Email", type: "email", required: true, options: [] },
          { key: "phone", label: "Phone", type: "phone", required: false, options: [] },
          { key: "message", label: "How can we help?", type: "textarea", required: true, options: [] },
        ],
      },
    ],
    forms: [
      { key: "booking", entity: "appointments", title: `Book a ${schedule}`, submit_label: "Request this time", success_message: `Thanks! We'll confirm your ${schedule} shortly.`, fields: [] },
      { key: "request", entity: "requests", title: "Send a request", submit_label: "Send request", success_message: "Got it. You'll see updates on this request in your portal.", fields: ["name", "email", "type", "details"] },
      { key: "schedule_change", entity: "schedule_changes", title: `Change a ${schedule}`, submit_label: rule === "self_serve" ? "Confirm change" : "Request change", success_message: rule === "self_serve" ? "Done. Your updated confirmation is on its way." : "Thanks. We'll confirm the change shortly.", fields: [] },
      { key: "message", entity: "messages", title: "Message our team", submit_label: "Send message", success_message: "Message sent. We'll reply soon.", fields: [] },
      { key: "contact", entity: "contacts", title: "Contact us", submit_label: "Send", success_message: "Thanks! We'll be in touch.", fields: [] },
    ],
    automations: [
      { trigger: `New ${schedule} request`, action: `Confirm by ${a.portalChannels.includes("sms") ? "text and email" : "email"} and add it to the calendar`, needs_approval: false },
      { trigger: `24 hours before a ${schedule}`, action: "Send a reminder with reschedule and cancel links", needs_approval: false },
      { trigger: "New portal request", action: "Create a CRM task for the team and acknowledge the request", needs_approval: false },
      { trigger: "Schedule change submitted", action: rule === "self_serve" ? `Update the calendar if it's more than ${notice} ahead, otherwise ask staff` : "Send to staff to approve, then notify the " + client, needs_approval: rule !== "self_serve" },
      { trigger: "Portal message received", action: "Notify the assigned team member and log it on the customer record", needs_approval: false },
      ...(a.addons.includes("review_booster") ? [{ trigger: "Request marked Done", action: "Ask for a review two days later", needs_approval: true }] : []),
      ...(a.addons.includes("ai_receptionist") ? [{ trigger: "After-hours chat or missed call", action: "AI receptionist answers from the knowledge base and offers times", needs_approval: false }] : []),
    ],
    demo_data: [
      {
        entity: "appointments",
        rows: [
          { name: "Jordan Lee", email: "jordan@example.com", type: bookingLabels[0] || cap(schedule), date: day(2), time: "Morning" },
          { name: "Sam Rivera", email: "sam@example.com", type: bookingLabels[1] || bookingLabels[0] || cap(schedule), date: day(5), time: "Afternoon" },
        ],
      },
      {
        entity: "requests",
        rows: [
          { name: "Jordan Lee", email: "jordan@example.com", type: requestLabels[0] || "Question", details: "Demo request for this preview.", status: "In progress" },
          { name: "Jordan Lee", email: "jordan@example.com", type: requestLabels[1] || "Question", details: "Another demo request.", status: "Done" },
        ],
      },
    ],
  };
  return sanitizeSiteSpec(spec, name);
}
