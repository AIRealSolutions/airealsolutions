// Builds the instant-preview Site Spec (template, no AI) for a recycling facility from its wizard answers.
// The result is run through sanitizeSiteSpec, the same cleaner the Factory preview renderer uses, so what is saved is
// exactly what the preview draws.

import type { Answers } from "./answers";
import { MATERIALS, NEVER_ACCEPTED, SERVICES, TONES, labelOf, materialOf, type Material } from "./recycling";
import { sanitizeSiteSpec, type SiteSection, type SiteSpec } from "../site-spec";

const item = (title: string, body = "", value = "", points: string[] = []) => ({ title, body, value, points });
const section = (s: Partial<SiteSection> & Pick<SiteSection, "type">): SiteSection => ({
  heading: "", body: "", items: [], form: "", entity: "", cta_label: "", cta_route: "", ...s,
});

const unitLabel = (m: Material) => (m.unit === "lb" ? "per lb" : m.unit === "ton" ? "per ton" : "each");

export function buildRecyclingSiteSpec(a: Answers, upsells: string[]): SiteSpec {
  const name = (a.brandName || a.businessName).trim() || "Your recycling center";
  const place = [a.city.trim(), a.state.trim()].filter(Boolean).join(", ");
  const taken = a.materials.map(materialOf).filter((m): m is Material => !!m);
  const groups = [...new Set(taken.map((m) => m.group))];
  const hasContainers = a.services.includes("containers");
  const hasAlerts = upsells.includes("price_alerts");
  const review = a.siteReview;
  const street = review?.business.street ?? "";
  const contactLine = [a.phone && `Call ${a.phone}`, a.hours && `Open ${a.hours}`].filter(Boolean).join(" · ");

  const home: SiteSection[] = [
    section({
      type: "hero",
      heading: a.tagline.trim() || `Top prices for scrap${place ? ` in ${place}` : ""}`,
      body: `${name} buys ${groups.slice(0, 3).join(", ").toLowerCase() || "scrap metal"}${groups.length > 3 ? " and more" : ""}. Check today's prices, see what to bring, and get paid${a.hours ? ` — open ${a.hours}` : ""}.`,
      cta_label: "See today's prices",
      cta_route: "/prices",
    }),
    section({
      type: "stats",
      items: [
        item("Materials we buy", "", String(taken.length)),
        ...(a.locations && Number(a.locations) > 1 ? [item("Locations", "", a.locations)] : []),
        item("Prices updated", "", "Daily"),
        ...(hasContainers ? [item("Container sizes", "", "Many")] : []),
      ],
    }),
    section({
      type: "steps",
      heading: "How selling to us works",
      items: [
        item("Check today's price", "Prices are posted online and updated by our staff."),
        item("Prep your load", "Use our \"What we take\" guide so nothing gets turned away or downgraded."),
        item("Bring a photo ID", "State law requires ID for every scrap sale."),
        item("Weigh in and get paid", "Fast, certified scales."),
      ],
    }),
  ];
  const services = a.services.map((s) => labelOf(SERVICES, s));
  if (services.length) {
    home.push(section({
      type: "features",
      heading: "Services",
      items: services.slice(0, 8).map((s) => item(s, s === "Roll-off / container service" ? "Free container placement for qualifying jobs — request one online." : "")),
    }));
  }
  home.push(section({
    type: "cta",
    heading: hasAlerts ? "Get a text when prices go up" : "Questions before you load up?",
    body: contactLine,
    cta_label: hasAlerts ? "Sign up for price alerts" : "Contact us",
    cta_route: hasAlerts ? "/price-alerts" : "/contact",
  }));

  const pages: SiteSpec["pages"] = [
    { route: "/", title: name, nav_label: "Home", sections: home },
    {
      route: "/prices",
      title: "Today's prices",
      nav_label: "Prices",
      sections: [
        section({
          type: "text",
          heading: "Today's prices",
          body: "Demo prices for this preview. Your staff will update real prices from a phone in seconds.\nPrices are for clean, prepared material and can change with the market. Call to confirm large loads.",
        }),
        section({ type: "table", heading: "Price board", entity: "prices" }),
        section({ type: "cta", heading: "Not sure how to prep it?", cta_label: "What we take", cta_route: "/what-we-take" }),
      ],
    },
    {
      route: "/what-we-take",
      title: "What we take",
      nav_label: "What we take",
      sections: [
        section({
          type: "faq",
          heading: "Can I recycle this?",
          items: taken.slice(0, 12).map((m) => item(`${m.label}?`, `Yes. ${m.prep}`)),
        }),
        ...(review && review.other_materials.length
          ? [section({ type: "text", heading: "We also take", body: review.other_materials.map((x) => `• ${x}`).join("\n") })]
          : []),
        ...(review && review.rules.conditions.length
          ? [section({ type: "text", heading: "Accepted only when prepared", body: review.rules.conditions.map((x) => `• ${x}`).join("\n") })]
          : []),
        section({
          type: "text",
          heading: "We can't accept",
          body: (review && review.rules.never.length ? review.rules.never : NEVER_ACCEPTED).map((x) => `• ${x}`).join("\n"),
        }),
      ],
    },
  ];

  if (hasContainers) {
    pages.push({
      route: "/containers",
      title: "Container service",
      nav_label: "Containers",
      sections: [
        section({
          type: "features",
          heading: "Containers for jobs of any size",
          items: [
            item("One-time cleanouts", "Demolition, renovation and estate cleanouts."),
            item("Ongoing service", "We swap containers when they're full."),
            item("Paid for your metal", "Metal in the container is weighed and paid at our posted prices."),
          ],
        }),
        section({ type: "form", heading: "Request a container", form: "container_request" }),
      ],
    });
  }
  if (hasAlerts) {
    pages.push({
      route: "/price-alerts",
      title: "Price alerts",
      nav_label: "Alerts",
      sections: [section({ type: "form", heading: "Text me when prices move", form: "price_alert" })],
    });
  }
  pages.push({
    route: "/contact",
    title: "Contact",
    nav_label: "Contact",
    sections: [
      section({ type: "text", heading: `Visit ${name}`, body: [street, place, contactLine].filter(Boolean).join("\n") }),
      section({ type: "form", heading: "Send us a message", form: "contact" }),
    ],
  });
  if (review) {
    // Everything worth keeping from the old site lands here or on the page it maps to, so nothing is lost.
    const preserved = review.pages
      .filter((p) => p.keep.length)
      .slice(0, 9)
      .map((p) => section({ type: "text", heading: p.title || "From our previous website", body: p.keep.map((k) => `• ${k}`).join("\n") }));
    const story = [review.about, review.business.founded && `In business: ${review.business.founded}.`].filter(Boolean).join("\n\n");
    pages.push({
      route: "/about",
      title: `About ${name}`,
      nav_label: "About",
      sections: [
        ...(story ? [section({ type: "text", heading: `About ${name}`, body: story })] : []),
        ...preserved,
        section({ type: "cta", heading: "Have a question?", cta_label: "Contact us", cta_route: "/contact" }),
      ],
    });
  }
  pages.push({
    route: "/staff",
    title: "Staff dashboard",
    nav_label: "Staff",
    sections: [
      section({ type: "text", heading: "Staff dashboard", body: "In the live system only signed-in staff see this page." }),
      section({ type: "table", heading: "Messages", entity: "leads" }),
      ...(hasContainers ? [section({ type: "table", heading: "Container requests", entity: "container_requests" })] : []),
      ...(hasAlerts ? [section({ type: "table", heading: "Price alert sign-ups", entity: "price_alert_signups" })] : []),
    ],
  });

  const entities: SiteSpec["entities"] = [
    {
      key: "prices", label: "Prices",
      fields: [
        { key: "material", label: "Material", type: "text", required: true, options: [] },
        { key: "category", label: "Category", type: "text", required: false, options: [] },
        { key: "price", label: "Price", type: "text", required: true, options: [] },
        { key: "unit", label: "Unit", type: "select", required: true, options: ["per lb", "per ton", "each"] },
        { key: "prep", label: "How to prep", type: "textarea", required: false, options: [] },
      ],
    },
    {
      key: "leads", label: "Messages",
      fields: [
        { key: "name", label: "Name", type: "text", required: true, options: [] },
        { key: "phone", label: "Phone", type: "phone", required: false, options: [] },
        { key: "email", label: "Email", type: "email", required: false, options: [] },
        { key: "message", label: "Message", type: "textarea", required: true, options: [] },
      ],
    },
  ];
  if (hasContainers) {
    entities.push({
      key: "container_requests", label: "Container requests",
      fields: [
        { key: "name", label: "Name", type: "text", required: true, options: [] },
        { key: "company", label: "Company", type: "text", required: false, options: [] },
        { key: "phone", label: "Phone", type: "phone", required: true, options: [] },
        { key: "email", label: "Email", type: "email", required: false, options: [] },
        { key: "address", label: "Job site address", type: "text", required: true, options: [] },
        { key: "size", label: "Container size", type: "select", required: true, options: ["10 yard", "20 yard", "30 yard", "40 yard", "Not sure"] },
        { key: "service", label: "Service", type: "select", required: true, options: ["One-time", "Ongoing"] },
        { key: "needed_by", label: "Needed by", type: "date", required: false, options: [] },
        { key: "material", label: "What's going in it", type: "textarea", required: false, options: [] },
      ],
    });
  }
  if (hasAlerts) {
    entities.push({
      key: "price_alert_signups", label: "Price alert sign-ups",
      fields: [
        { key: "name", label: "Name", type: "text", required: false, options: [] },
        { key: "phone", label: "Mobile number", type: "phone", required: false, options: [] },
        { key: "email", label: "Email", type: "email", required: false, options: [] },
        { key: "grades", label: "Which materials?", type: "textarea", required: true, options: [] },
      ],
    });
  }

  const forms: SiteSpec["forms"] = [
    { key: "contact", entity: "leads", title: "Send us a message", submit_label: "Send", success_message: "Thanks — we'll get back to you during business hours.", fields: ["name", "phone", "email", "message"] },
  ];
  if (hasContainers) {
    forms.push({ key: "container_request", entity: "container_requests", title: "Request a container", submit_label: "Request container", success_message: "Got it. Dispatch will call to confirm delivery.", fields: ["name", "company", "phone", "email", "address", "size", "service", "needed_by", "material"] });
  }
  if (hasAlerts) {
    forms.push({ key: "price_alert", entity: "price_alert_signups", title: "Price alerts", submit_label: "Sign me up", success_message: "You're on the list. Reply STOP to any text to opt out.", fields: ["name", "phone", "email", "grades"] });
  }

  const automations: SiteSpec["automations"] = [
    { trigger: "New message from the contact form", action: "Email the owner and add the person to the CRM", needs_approval: false },
  ];
  if (hasContainers) automations.push({ trigger: "New container request", action: "Text dispatch and add the job to the dispatch board", needs_approval: false });
  if (upsells.includes("social_autopilot")) automations.push({ trigger: "Staff change a price", action: "Draft a Facebook and Google post with the new price", needs_approval: true });
  if (hasAlerts) automations.push({ trigger: "A price goes up", action: "Text sellers signed up for that material", needs_approval: true });
  if (upsells.includes("price_watch")) automations.push({ trigger: "Market moves against a grade", action: "Alert the owner with a suggested new buy price", needs_approval: true });
  automations.push({ trigger: "Every Monday", action: "Send the market price research report", needs_approval: false });

  const demoPrices = (taken.length ? taken : MATERIALS.slice(0, 8)).slice(0, 8).map((m) => ({
    material: m.label, category: m.group, price: m.demoPrice, unit: unitLabel(m), prep: m.prep,
  }));
  const demo_data: SiteSpec["demo_data"] = [
    { entity: "prices", rows: demoPrices },
    { entity: "leads", rows: [
      { name: "Demo: Jordan Lee", phone: "910-555-0142", email: "jordan@example.com", message: "Do you take old water heaters? About 6 of them." },
      { name: "Demo: Sam Ortiz", phone: "910-555-0188", email: "", message: "What's #2 copper today? I have about 200 lbs." },
    ] },
  ];
  if (hasContainers) {
    demo_data.push({ entity: "container_requests", rows: [
      { name: "Demo: Pat Rivera", company: "Coastal Demo LLC", phone: "910-555-0110", email: "pat@example.com", address: "123 Market St", size: "30 yard", service: "One-time", needed_by: "", material: "Steel framing and ductwork" },
    ] });
  }

  const tone = labelOf(TONES, a.tone);
  return sanitizeSiteSpec(
    {
      brand: { name, tagline: a.tagline.trim() || `Recycling${place ? ` in ${place}` : ""}`, primary_color: a.primaryColor, accent_color: a.accentColor, tone },
      pages,
      entities,
      forms,
      automations,
      demo_data,
    },
    name,
  );
}
