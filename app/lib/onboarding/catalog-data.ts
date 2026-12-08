// Industry onboarding and personal agentic services: every onboarding, its named agent, its questions, its customer-portal defaults and its packages (with prices).
// This file is the single source of truth. The app reads it directly, and `scripts/onboarding-catalog-sql.mts`
// turns the packages into the Factory database seed (docs/factory-industry-onboarding.sql), so prices in the wizard
// and in the database always match. Keep it dependency-free (no imports): the SQL script runs it with plain Node.

export type Option = { value: string; label: string; hint?: string; kw?: string };

export type Question = {
  key: string; // stored as industry_<key> in the Factory intake
  label: string;
  hint?: string;
  type: "chips" | "choice" | "text" | "textarea";
  options?: Option[];
  placeholder?: string;
  /** Knowledge-base text that pre-selects options (chips/choice): matched against option.kw, else the label. */
  fromKnowledge?: boolean;
};

/** Every personal service runs on the Basic tier (factory_plans `personal_basic`, docs/factory-tiers.sql):
 * $49/mo for the CRM plus up to 5 tools. Household ($149) and Personal Max ($499) are upgrades on the same tools. */
export const PERSONAL_PLAN = { code: "personal_basic", name: "Basic", monthly_price_cents: 4900, included_credits: 10000 };

export type PackageKind = "base" | "addon" | "industry" | "usage";

export type PackageDef = {
  code: string;
  kind: PackageKind;
  name: string;
  summary: string;
  details: string[];
  addon_code: string | null; // factory_addons.code
  agent_codes: string[];
  monthly_price_cents: number;
  setup_credits: number;
  monthly_credits: number;
  needs_approval: boolean;
  sort_order: number;
};

/** A Factory add-on (factory_addons) that a package maps to. Only new ones are listed; existing codes are reused. */
export type AddonDef = {
  code: string;
  name: string;
  category: string;
  description: string;
  setup_credit_estimate: number;
  monthly_credit_estimate: number;
  external_cost_notes: string | null;
  billing_mode: "credits" | "subscription" | "usage" | "hybrid" | "included";
};

export type PortalDefaults = {
  requestTypes: Option[]; // what clients can ask for in the portal
  features: Option[]; // extra portal sections for this industry
  defaultRequests: string[];
  defaultFeatures: string[];
  scheduleNoun: string; // "showing", "appointment", "service visit", "site meeting"…
  clientNoun: string; // "client", "patient", "homeowner"…
};

/** The named specialist who runs an onboarding and works in that field afterwards. */
export type AgentPersona = {
  name: string;
  pronoun: "she" | "he";
  title: string; // "Real estate specialist"
  bio: string; // one or two sentences, in the third person
  skills: string[];
};

/** Business onboardings improve the five business systems; personal services build a personal agentic tool. */
export type Track = "business" | "personal";

export type IndustryDef = {
  code: string; // factory_verticals.code
  track: Track;
  agent: AgentPersona;
  /** Systems the Systems step asks about (codes from systems.ts). Defaults to the five business systems. */
  systems?: string[];
  /** Goals for this onboarding (defaults to the business goals in systems.ts). */
  goals?: Option[];
  /** Bundles several personal helpers (the Max plan): the preview shows every area. */
  bundle?: boolean;
  /** Personal services list their own included packages instead of the business base. */
  basePackages?: PackageDef[];
  name: string;
  short: string;
  icon: string;
  industry_label: string; // factory_projects.industry
  tagline: string;
  color: string; // default brand color for the preview
  accent: string;
  who: string; // "for brokerages, teams and solo agents"
  pains: string[];
  focus: string[]; // the key aspects of the industry this onboarding builds around
  compliance: string[]; // rules the build and the AI agents follow
  questions: Question[];
  portal: PortalDefaults;
  scheduling: { label: string; types: Option[] }; // what gets booked
  plan: { code: string; name: string; monthly_price_cents: number; included_credits: number };
  base?: Record<BaseCode, { summary: string; details: string[] }>;
  industryAddons: PackageDef[];
  /** Words in a website or profile that point to this industry (used by the discovery agent's fallback). */
  signals: string[];
};

export type BaseCode = "website" | "scheduling" | "crm" | "marketing" | "social" | "accounting" | "portal";

// ---------------------------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------------------------

const BASE_META: Record<BaseCode, { name: string; addon_code: string; agent_codes: string[]; setup: number; monthly: number; order: number }> = {
  website: { name: "Website", addon_code: "industry_website", agent_codes: ["marketing", "seo", "content"], setup: 9000, monthly: 150, order: 10 },
  scheduling: { name: "Scheduling", addon_code: "scheduling", agent_codes: ["automation"], setup: 5000, monthly: 200, order: 20 },
  crm: { name: "CRM", addon_code: "crm", agent_codes: ["crm"], setup: 5000, monthly: 200, order: 30 },
  marketing: { name: "Marketing", addon_code: "email_automation", agent_codes: ["marketing", "content"], setup: 4000, monthly: 300, order: 40 },
  social: { name: "Social media", addon_code: "social_media", agent_codes: ["content", "marketing"], setup: 3000, monthly: 250, order: 50 },
  accounting: { name: "Accounting", addon_code: "accounting_core", agent_codes: ["accounting"], setup: 4000, monthly: 150, order: 60 },
  portal: { name: "Customer portal", addon_code: "customer_portal", agent_codes: ["developer", "automation"], setup: 10000, monthly: 250, order: 5 },
};

export const BASE_ORDER: BaseCode[] = ["portal", "website", "scheduling", "crm", "marketing", "social", "accounting"];

/** Basic add-ons: the same in every industry. */
export const BASIC_ADDONS: PackageDef[] = [
  {
    code: "ai_receptionist", kind: "addon", name: "AI receptionist",
    summary: "Answers website chat, texts and missed calls 24/7 from your own knowledge base, and books appointments.",
    details: ["Trained on what your onboarding found", "Books into your calendar", "Hands off to a person when unsure"],
    addon_code: "ai_receptionist", agent_codes: ["automation"], monthly_price_cents: 9900, setup_credits: 6000, monthly_credits: 1500, needs_approval: false, sort_order: 110,
  },
  {
    code: "sms_reminders", kind: "addon", name: "Text reminders & two-way texting",
    summary: "Appointment reminders, confirmations and replies by text, logged in the CRM.",
    details: ["Confirm / reschedule by reply", "Opt-out handled", "Carrier fees at cost"],
    addon_code: "sms_messaging", agent_codes: ["automation"], monthly_price_cents: 3900, setup_credits: 2500, monthly_credits: 300, needs_approval: false, sort_order: 120,
  },
  {
    code: "review_booster", kind: "addon", name: "Review booster",
    summary: "Asks happy customers for a Google review at the right moment and drafts replies to new reviews.",
    details: ["Review requests after a finished job or visit", "Reply drafts you approve", "Monthly reputation report"],
    addon_code: "review_requests", agent_codes: ["marketing"], monthly_price_cents: 4900, setup_credits: 2000, monthly_credits: 400, needs_approval: true, sort_order: 130,
  },
  {
    code: "online_payments", kind: "addon", name: "Online payments & invoices",
    summary: "Send invoices and take card or ACH payments in the portal; payments post to your books.",
    details: ["Pay from the customer portal", "Automatic receipts", "Processing fees at cost"],
    addon_code: "payments", agent_codes: ["accounting"], monthly_price_cents: 2900, setup_credits: 3000, monthly_credits: 100, needs_approval: false, sort_order: 140,
  },
  {
    code: "social_autopilot", kind: "addon", name: "Social autopilot agent",
    summary: "Drafts a week of posts in your voice from your news, listings or jobs. Nothing posts until you approve.",
    details: ["Weekly content calendar", "You approve every post", "Performance summary"],
    addon_code: "social_autopilot", agent_codes: ["content", "automation"], monthly_price_cents: 7900, setup_credits: 3000, monthly_credits: 1200, needs_approval: true, sort_order: 150,
  },
  {
    code: "bookkeeping_agent", kind: "addon", name: "AI bookkeeping agent",
    summary: "Categorizes bank transactions, matches receipts and prepares a monthly close for you or your accountant.",
    details: ["Bank feed categorization", "Receipt matching", "Monthly profit & loss summary"],
    addon_code: "bookkeeping_agent", agent_codes: ["accounting"], monthly_price_cents: 6900, setup_credits: 3000, monthly_credits: 900, needs_approval: true, sort_order: 160,
  },
  {
    code: "email_newsletter", kind: "addon", name: "Email newsletter",
    summary: "A monthly newsletter drafted from your updates, sent to your CRM lists.",
    details: ["Drafted for you", "List segments from the CRM", "Unsubscribes handled"],
    addon_code: "email_automation", agent_codes: ["content", "marketing"], monthly_price_cents: 3900, setup_credits: 1500, monthly_credits: 400, needs_approval: true, sort_order: 170,
  },
];

/** Token-based AI usage tiers (pick at most one). */
export const USAGE_TIERS: PackageDef[] = [
  { code: "usage_light", kind: "usage", name: "AI usage: Light", summary: "For a small team using the base tools.", details: ["5,000 extra AI credits a month"], addon_code: null, agent_codes: [], monthly_price_cents: 3900, setup_credits: 0, monthly_credits: 5000, needs_approval: false, sort_order: 310 },
  { code: "usage_standard", kind: "usage", name: "AI usage: Standard", summary: "For a business running one or two agents.", details: ["15,000 extra AI credits a month"], addon_code: null, agent_codes: [], monthly_price_cents: 9900, setup_credits: 0, monthly_credits: 15000, needs_approval: false, sort_order: 320 },
  { code: "usage_heavy", kind: "usage", name: "AI usage: Heavy", summary: "For multi-location teams running several agents.", details: ["40,000 extra AI credits a month"], addon_code: null, agent_codes: [], monthly_price_cents: 24900, setup_credits: 0, monthly_credits: 40000, needs_approval: false, sort_order: 330 },
];

/** Personal services: two household-sized usage tiers. */
export const PERSONAL_USAGE: PackageDef[] = [
  { ...USAGE_TIERS[0], summary: "For a busy household using several tools.", details: ["5,000 extra AI credits a month"] },
  { ...USAGE_TIERS[1], summary: "For a whole family with several add-ons running daily.", details: ["15,000 extra AI credits a month"] },
];

const ind = (
  code: string, name: string, summary: string, details: string[], price: number, setup: number, monthly: number, order: number,
  opts: { approval?: boolean; agents?: string[] } = {},
): PackageDef => ({
  code, kind: "industry", name, summary, details, addon_code: code, agent_codes: opts.agents ?? ["developer"],
  monthly_price_cents: price, setup_credits: setup, monthly_credits: monthly, needs_approval: !!opts.approval, sort_order: order,
});

const o = (value: string, label: string, hint?: string, kw?: string): Option => ({ value, label, ...(hint ? { hint } : {}), ...(kw ? { kw } : {}) });

const COMMON_REQUESTS = [o("question", "Ask a question"), o("callback", "Request a call back"), o("document", "Send a document")];

// ---------------------------------------------------------------------------------------------------------------
// Industries
// ---------------------------------------------------------------------------------------------------------------

/** An included package of a personal service (kind base, no monthly fee beyond the plan). */
function pb(code: string, name: string, addon: string, summary: string, details: string[], order: number): PackageDef {
  return { code, kind: "base", name, summary, details, addon_code: addon, agent_codes: ["developer", "automation"], monthly_price_cents: 0, setup_credits: 2500, monthly_credits: 150, needs_approval: false, sort_order: order };
}

/** Basic add-ons offered with every personal service. */
export const PERSONAL_ADDONS: PackageDef[] = [
  { code: "family_sharing", kind: "addon", name: "Family sharing", summary: "Add up to five family members with their own sign-in and what you choose to share.", details: ["Up to 5 members", "Per-person permissions", "Shared requests and updates"], addon_code: "family_sharing", agent_codes: ["developer"], monthly_price_cents: 900, setup_credits: 1000, monthly_credits: 100, needs_approval: false, sort_order: 110 },
  { code: "text_alerts", kind: "addon", name: "Text alerts", summary: "Reminders, alerts and quick replies by text message.", details: ["Two-way texting", "Quiet hours", "Opt out anytime"], addon_code: "sms_messaging", agent_codes: ["automation"], monthly_price_cents: 900, setup_credits: 1000, monthly_credits: 200, needs_approval: false, sort_order: 120 },
  { code: "voice_assistant", kind: "addon", name: "Phone & voice assistant", summary: "Talk to your agent by phone: ask questions, add things and hear updates.", details: ["Your own number", "Works on any phone", "Great for seniors"], addon_code: "ai_receptionist", agent_codes: ["automation"], monthly_price_cents: 1900, setup_credits: 3000, monthly_credits: 800, needs_approval: false, sort_order: 130 },
  { code: "priority_support", kind: "addon", name: "Priority human support", summary: "A real person from AI Real Solutions when you need help, within one business day.", details: ["Help by phone or email", "Setup assistance", "Quarterly check-in"], addon_code: "priority_support", agent_codes: [], monthly_price_cents: 1900, setup_credits: 0, monthly_credits: 0, needs_approval: false, sort_order: 140 },
];

export const INDUSTRIES: IndustryDef[] = [
  {
    code: "real_estate",
    track: "business",
    agent: {name: "Vesta", pronoun: "she", title: "Real estate specialist", bio: "Vesta knows the rhythm of a real estate business: speed-to-lead, showings, contract deadlines and the referrals that come from happy past clients. She also knows HUD and government-owned listings, and the Fair Housing rules every word must follow.", skills: ["Lead follow-up", "Showings & open houses", "Contract-to-close deadlines", "Listing marketing", "HUD & REO listings"]},
    name: "Real Estate",
    short: "Real estate",
    icon: "🏡",
    industry_label: "Real estate",
    tagline: "More listings, faster follow-up, smoother closings.",
    color: "#1e3a5f",
    accent: "#e0a526",
    who: "Brokerages, teams, solo agents, HUD & REO specialists and property managers",
    pains: [
      "Leads from five sources and no one system to follow up",
      "Showing requests by text, email and phone at all hours",
      "Clients asking \"what's next?\" all through the transaction",
      "Due-diligence and closing deadlines tracked on paper",
      "Social posts for every listing take an evening",
      "Commission and expense records scattered for tax time",
    ],
    focus: ["Lead capture & speed-to-lead", "Showings & open houses", "Transaction deadlines", "Listing marketing", "Past-client referrals"],
    compliance: [
      "Fair Housing: marketing and AI replies never steer or describe neighborhoods by protected class.",
      "Advertising shows the brokerage name as the state real estate commission requires.",
      "Texts follow TCPA consent rules; contacts can opt out at any time.",
    ],
    questions: [
      { key: "role", label: "How are you set up?", type: "choice", options: [o("solo", "Solo agent"), o("team", "Team"), o("brokerage", "Brokerage (with agents)"), o("property_management", "Property management")] },
      {
        key: "specialties", label: "What do you specialize in?", type: "chips", fromKnowledge: true,
        options: [
          o("buyers", "Buyers", undefined, "buyer"), o("sellers", "Sellers / listings", undefined, "listing|sell your home|seller"),
          o("hud_reo", "HUD, REO & foreclosures", undefined, "hud|reo|foreclos|bank.owned|government.owned"), o("first_time", "First-time buyers", undefined, "first.time"),
          o("investors", "Investors", undefined, "investor|investment propert"), o("luxury", "Luxury", undefined, "luxury"), o("land", "Land & farms", undefined, "\\bland\\b|acreage|farm"),
          o("new_construction", "New construction", undefined, "new construction|builder"), o("relocation", "Relocation", undefined, "relocat"),
          o("military", "Military / VA", undefined, "military|\\bva\\b|veteran"), o("rentals", "Rentals & leasing", undefined, "rental|leasing|for rent"),
          o("commercial", "Commercial", undefined, "commercial"),
        ],
      },
      { key: "markets", label: "Where do you sell?", hint: "(counties, cities or regions)", type: "text", placeholder: "New Hanover, Brunswick and Pender counties" },
      { key: "volume", label: "Transactions per year", type: "text", placeholder: "about 40" },
      {
        key: "leadSources", label: "Where do your leads come from?", type: "chips",
        options: [o("portals", "Zillow / Realtor.com"), o("referrals", "Referrals & sphere"), o("open_houses", "Open houses"), o("sign_calls", "Sign calls"), o("website", "My website"), o("social", "Social media"), o("gov_listings", "HUD / government listing sites"), o("paid_ads", "Paid ads")],
      },
      { key: "idx", label: "Do you have an IDX / MLS listing feed?", type: "choice", options: [o("yes", "Yes"), o("no", "No"), o("unsure", "Not sure")] },
      {
        key: "transactionTools", label: "Transaction management today", type: "chips",
        options: [o("dotloop", "dotloop"), o("skyslope", "SkySlope"), o("brokermint", "Brokermint"), o("lone_wolf", "Lone Wolf / zipForm"), o("paper", "Email & paper"), o("other", "Something else")],
      },
    ],
    portal: {
      clientNoun: "client",
      scheduleNoun: "showing",
      requestTypes: [o("showing", "Request a showing"), o("offer", "Ask about making an offer"), o("valuation", "Home value request"), o("repair", "Inspection / repair question"), ...COMMON_REQUESTS],
      features: [o("saved_homes", "Saved homes & search alerts"), o("transaction_timeline", "Transaction timeline & deadlines"), o("documents", "Document & e-sign center"), o("offer_status", "Offer status"), o("vendor_list", "Trusted vendor list"), o("closing_checklist", "Closing checklist")],
      defaultRequests: ["showing", "offer", "valuation", "question", "document"],
      defaultFeatures: ["saved_homes", "transaction_timeline", "documents", "closing_checklist"],
    },
    scheduling: { label: "What do clients book with you?", types: [o("showing", "Showings"), o("listing_appt", "Listing appointments"), o("buyer_consult", "Buyer consultations"), o("open_house", "Open house visits"), o("inspection", "Inspections & walk-throughs"), o("closing", "Closings")] },
    plan: { code: "real_estate_base", name: "Real Estate Base", monthly_price_cents: 11900, included_credits: 20000 },
    base: {
      portal: { summary: "Clients request showings, track their deal, message you and change appointments in one place.", details: ["Showing and offer requests", "Transaction timeline with every deadline", "Secure messages and documents", "Reschedule or cancel with your rules"] },
      website: { summary: "A fast agent or brokerage site with listings, neighborhood pages and lead capture.", details: ["Featured listings and sold history", "Home-value request form", "Neighborhood and market pages for local SEO"] },
      scheduling: { summary: "Showings, listing appointments and consults booked into one calendar.", details: ["Showing request queue", "Open house sign-in", "Reminders to buyers and sellers"] },
      crm: { summary: "Every buyer, seller, past client and referral partner with automatic follow-up.", details: ["Lead routing by source", "Speed-to-lead alerts", "Past-client anniversaries and referral asks"] },
      marketing: { summary: "Listing launches, market updates and drip campaigns that keep you top of mind.", details: ["Just listed / just sold campaigns", "Monthly market report", "Buyer and seller drips"] },
      social: { summary: "Listing and market posts drafted for Facebook, Instagram and Google Business.", details: ["Post for every new listing and closing", "Content calendar", "Approval before posting"] },
      accounting: { summary: "Commission income, splits, marketing spend and mileage organized for tax time.", details: ["Commission and split tracking", "Expense categories for agents", "Quarterly tax estimate"] },
    },
    industryAddons: [
      ind("re_listing_launch", "Listing launch kit", "A property page, flyer, social posts and email blast for every new listing in minutes.", ["Single-property website", "Printable flyer", "Just-listed posts and emails"], 4900, 4000, 600, 210, { agents: ["marketing", "content"] }),
      ind("re_showing_desk", "Showing desk & feedback", "Showing requests, confirmations with listing agents or sellers, and automatic feedback collection.", ["Seller approval rules", "Feedback requests after showings", "Weekly seller activity report"], 5900, 5000, 400, 220),
      ind("re_transaction_tracker", "Transaction tracker", "Every contract date, due-diligence deadline and closing task with reminders for clients and agents.", ["Contract-to-close checklist", "Deadline alerts", "Client view in the portal"], 6900, 7000, 300, 230),
      ind("re_idx_search", "IDX search & saved-search alerts", "MLS listing search on your site; buyers save searches and get alerts as new listings hit.", ["Requires your MLS IDX approval", "Saved searches in the portal", "New-listing alerts"], 7900, 8000, 400, 240),
      ind("re_gov_listings_desk", "HUD & government listings desk", "Tracks HUD, VA and other government-owned listings in your area, bid periods and deadlines, and alerts matching buyers.", ["Owner-occupant and investor bid periods", "Bid deadline reminders", "Buyer match alerts"], 5900, 6000, 700, 250, { agents: ["automation", "crm"] }),
      ind("re_lead_nurture_agent", "Lead nurture agent", "An AI agent that follows up with new and cold leads by text and email in your voice and books appointments.", ["Answers within minutes, day or night", "Hands hot leads to you", "You approve the scripts"], 12900, 6000, 1800, 260, { approval: true, agents: ["crm", "automation"] }),
    ],
    signals: ["realtor", "real estate", "homes for sale", "listing", "brokerage", "mls", "buyer", "seller", "hud homes", "foreclosure", "property management"],
  },
  {
    code: "financial_advising",
    track: "business",
    agent: {name: "Moneta", pronoun: "she", title: "Financial advising specialist", bio: "Moneta builds advisor practices around trust: prepared reviews, paperless onboarding, seminars that fill, and SEC/FINRA record-keeping built in from day one.", skills: ["Client reviews", "Prospect nurture", "Compliance archiving", "Seminars & events", "Paperless onboarding"]},
    name: "Financial Advising",
    short: "Financial advising",
    icon: "📈",
    industry_label: "Financial advising",
    tagline: "More prospects, better-prepared reviews, compliance built in.",
    color: "#1f3b4d",
    accent: "#3aa17e",
    who: "RIAs, independent advisors, insurance & planning practices and tax-planning firms",
    pains: [
      "Prospects drop off between the first call and the discovery meeting",
      "Hours preparing for every annual review",
      "Client documents arrive by email attachment",
      "Every post and email needs compliance review",
      "Seminar and workshop sign-ups tracked on spreadsheets",
      "No single view of households, accounts and next steps",
    ],
    focus: ["Prospect pipeline", "Client reviews & meeting prep", "Secure documents", "Compliance & archiving", "Referrals and events"],
    compliance: [
      "Marketing follows the SEC Marketing Rule / FINRA 2210: drafts go to your compliance reviewer before they are published.",
      "Client communications are archived for books-and-records requirements.",
      "AI agents never give individualized investment, tax or legal advice; they schedule, summarize and route.",
      "Account numbers and tax documents stay in the encrypted document vault, never in email or chat.",
    ],
    questions: [
      { key: "practiceType", label: "How is your practice set up?", type: "choice", options: [o("ria", "Registered investment adviser (RIA)"), o("bd_rep", "Broker-dealer representative"), o("hybrid", "Hybrid RIA / BD"), o("insurance", "Insurance & retirement planning"), o("tax", "Tax & financial planning firm")] },
      {
        key: "services", label: "What do you offer?", type: "chips", fromKnowledge: true,
        options: [
          o("retirement", "Retirement planning", undefined, "retire"), o("wealth", "Wealth & investment management", undefined, "wealth|investment management|portfolio"),
          o("insurance", "Life & long-term-care insurance", undefined, "insurance|long.term care"), o("tax", "Tax planning", undefined, "tax"), o("estate", "Estate planning", undefined, "estate"),
          o("business_plans", "401(k) & business plans", undefined, "401|business owner|retirement plan"), o("college", "College planning", undefined, "college|529"),
          o("annuities", "Annuities & income planning", undefined, "annuit|income plan"), o("social_security", "Social Security strategies", undefined, "social security"),
        ],
      },
      {
        key: "clientSegments", label: "Who do you serve?", type: "chips",
        options: [o("pre_retirees", "Pre-retirees"), o("retirees", "Retirees"), o("young_professionals", "Young professionals"), o("business_owners", "Business owners"), o("hnw", "High net worth families"), o("federal", "Federal & state employees"), o("medical", "Physicians & medical professionals"), o("widows", "Widows & life transitions")],
      },
      { key: "households", label: "Client households", type: "text", placeholder: "about 180" },
      { key: "custodian", label: "Custodian / platform", type: "chips", options: [o("schwab", "Schwab"), o("fidelity", "Fidelity"), o("pershing", "Pershing"), o("lpl", "LPL"), o("raymond_james", "Raymond James"), o("other", "Other")] },
      { key: "complianceReview", label: "Who reviews marketing and communications?", type: "choice", options: [o("in_house", "In-house CCO"), o("bd", "Broker-dealer compliance"), o("outsourced", "Outsourced compliance firm"), o("none", "No formal review yet")] },
      { key: "reviewCadence", label: "How often do you meet clients?", type: "choice", options: [o("annual", "Annually"), o("semiannual", "Twice a year"), o("quarterly", "Quarterly"), o("as_needed", "As needed")] },
    ],
    portal: {
      clientNoun: "client",
      scheduleNoun: "meeting",
      requestTypes: [o("review", "Schedule a review"), o("withdrawal", "Request a withdrawal or transfer"), o("address_change", "Update personal information"), o("beneficiary", "Beneficiary question"), o("tax_docs", "Tax document request"), ...COMMON_REQUESTS],
      features: [o("vault", "Encrypted document vault"), o("meeting_agendas", "Meeting agendas & summaries"), o("action_items", "Action items & next steps"), o("risk_profile", "Risk questionnaire & e-sign"), o("household_view", "Household overview"), o("event_signup", "Seminar & event sign-up")],
      defaultRequests: ["review", "withdrawal", "address_change", "tax_docs", "question", "document"],
      defaultFeatures: ["vault", "meeting_agendas", "action_items"],
    },
    scheduling: { label: "What do clients and prospects book?", types: [o("intro_call", "Intro calls"), o("discovery", "Discovery meetings"), o("plan_presentation", "Plan presentations"), o("review", "Annual / quarterly reviews"), o("seminar", "Seminars & workshops")] },
    plan: { code: "financial_advising_base", name: "Advisor Practice Base", monthly_price_cents: 16900, included_credits: 25000 },
    base: {
      portal: { summary: "Clients book reviews, upload documents securely, send requests and see their action items.", details: ["Encrypted document vault", "Service requests (transfers, updates) with status", "Meeting agendas and summaries", "Reschedule within your rules"] },
      website: { summary: "A credible practice site with your process, team, services and compliant disclosures.", details: ["Who we serve pages", "Required disclosures and ADV links", "Book-an-intro-call flow"] },
      scheduling: { summary: "Intro calls, discovery meetings and reviews booked by type and advisor.", details: ["Meeting types with prep questions", "Annual review auto-scheduling", "Reminders with agenda"] },
      crm: { summary: "Households, prospects, centers of influence and every next step in one pipeline.", details: ["Prospect pipeline by stage", "Household and relationship view", "Review and RMD reminders"] },
      marketing: { summary: "Educational email series, seminar promotion and referral programs.", details: ["Prospect nurture series", "Client newsletter", "All content routed for compliance approval"] },
      social: { summary: "Educational LinkedIn and Facebook posts, pre-reviewed and archived.", details: ["Approved content library", "Compliance review queue", "Archived posts"] },
      accounting: { summary: "Advisory fee revenue, payouts and practice expenses in clean books.", details: ["Fee and commission revenue tracking", "Practice expense categories", "Monthly profit report"] },
    },
    industryAddons: [
      ind("fa_review_prep", "Review prep agent", "Builds a one-page brief before each client meeting from the CRM, notes and open action items.", ["Brief in your inbox the day before", "Life events and open items", "Post-meeting summary draft"], 9900, 5000, 1400, 210, { approval: true, agents: ["crm", "automation"] }),
      ind("fa_compliance_archive", "Compliance review & archive", "Routes marketing and communications to your reviewer and archives approved content and messages.", ["Approval workflow", "Searchable archive", "Exam-ready exports"], 7900, 7000, 300, 220),
      ind("fa_onboarding_esign", "New-client onboarding & e-sign", "Risk questionnaire, data gathering and paperwork in the portal with e-signatures.", ["Risk tolerance questionnaire", "Data gathering forms", "E-signature"], 6900, 8000, 300, 230),
      ind("fa_seminar_manager", "Seminar & event manager", "Event pages, registrations, reminders and follow-up for workshops and webinars.", ["Registration pages", "Reminder texts and emails", "Attendee follow-up sequence"], 4900, 4000, 400, 240, { agents: ["marketing"] }),
      ind("fa_referral_program", "Referral & COI program", "Tracks referrals from clients, CPAs and attorneys and prompts timely thank-yous and introductions.", ["Center-of-influence tracker", "Referral asks after good reviews", "Thank-you reminders"], 3900, 3000, 300, 250, { agents: ["crm"] }),
    ],
    signals: ["financial advisor", "wealth", "retirement planning", "fiduciary", "registered investment", "financial planning", "annuity", "securities offered", "advisory services"],
  },
  {
    code: "health_care",
    track: "business",
    agent: {name: "Salus", pronoun: "she", title: "Health care specialist", bio: "Salus designs practices that run on time: online booking, digital intake, fewer no-shows and a front desk that isn't chained to the phone, with HIPAA practices in everything she builds.", skills: ["Patient scheduling", "Digital intake", "No-show reduction", "Recalls", "Telehealth"]},
    name: "Health Care",
    short: "Health care",
    icon: "🩺",
    industry_label: "Health care",
    tagline: "Fuller schedules, fewer no-shows, less front-desk phone time.",
    color: "#0f4c5c",
    accent: "#e36414",
    who: "Clinics, dental offices, therapy & chiropractic practices, behavioral health, med spas and home health",
    pains: [
      "The phone rings all day for scheduling and refills",
      "No-shows and late cancellations leave gaps",
      "Intake paperwork filled out in the waiting room",
      "Insurance questions take staff time before every visit",
      "Patients can't easily message the office",
      "Recalls and annual visits slip through",
    ],
    focus: ["Online booking & recalls", "Digital intake", "No-show reduction", "Secure patient messaging", "Reputation"],
    compliance: [
      "HIPAA: patient data lives only in systems covered by a Business Associate Agreement; nothing with health details goes to social media or marketing tools.",
      "The AI receptionist never gives medical advice; it books, answers office questions and routes urgent issues to staff or 911.",
      "Patient messages and documents are encrypted and access is logged.",
      "Reviews are answered without confirming that someone is a patient.",
    ],
    questions: [
      {
        key: "practiceType", label: "What kind of practice?", type: "choice", fromKnowledge: true,
        options: [
          o("primary_care", "Primary care / family medicine", undefined, "family medicine|primary care|internal medicine"), o("dental", "Dental", undefined, "dental|dentist|orthodont"),
          o("physical_therapy", "Physical therapy", undefined, "physical therapy|physiotherapy"), o("chiropractic", "Chiropractic", undefined, "chiropract"),
          o("behavioral", "Behavioral / mental health", undefined, "counseling|therapy|mental health|psychiatr|psycholog"), o("med_spa", "Med spa / aesthetics", undefined, "med spa|botox|aesthetic"),
          o("specialty", "Specialty clinic"), o("home_health", "Home health / home care", undefined, "home health|home care|in.home"),
        ],
      },
      {
        key: "visitTypes", label: "Which visits do patients book?", type: "chips",
        options: [o("new_patient", "New patient"), o("follow_up", "Follow-up"), o("annual", "Annual / recall"), o("telehealth", "Telehealth"), o("procedure", "Procedure"), o("same_day", "Same-day / sick"), o("consult", "Consultation")],
      },
      {
        key: "ehr", label: "Your EHR / practice management system", type: "chips",
        options: [o("epic", "Epic"), o("athena", "athenahealth"), o("ecw", "eClinicalWorks"), o("dentrix", "Dentrix"), o("open_dental", "Open Dental"), o("webpt", "WebPT"), o("simplepractice", "SimplePractice"), o("jane", "Jane"), o("other", "Other"), o("none", "None")],
      },
      { key: "payer", label: "How do patients pay?", type: "choice", options: [o("insurance", "Mostly insurance"), o("self_pay", "Mostly self-pay / cash"), o("both", "Both"), o("membership", "Membership / direct care")] },
      { key: "providers", label: "Providers", type: "text", placeholder: "4 providers, 2 locations" },
      { key: "noShows", label: "No-show / late-cancel rate", type: "choice", options: [o("low", "Under 5%"), o("medium", "5–15%"), o("high", "Over 15%"), o("unknown", "Not sure")] },
    ],
    portal: {
      clientNoun: "patient",
      scheduleNoun: "appointment",
      requestTypes: [o("appointment", "Request an appointment"), o("refill", "Prescription refill request"), o("records", "Records request"), o("billing", "Billing question"), o("forms", "Forms & letters"), ...COMMON_REQUESTS],
      features: [o("intake", "Digital intake & consent forms"), o("secure_messages", "Secure messages with the care team"), o("visit_summaries", "Visit instructions"), o("bill_pay", "Bill pay"), o("insurance_card", "Insurance card upload"), o("telehealth_link", "Telehealth join link")],
      defaultRequests: ["appointment", "refill", "records", "billing", "question"],
      defaultFeatures: ["intake", "secure_messages", "insurance_card", "bill_pay"],
    },
    scheduling: { label: "What do patients book?", types: [o("new_patient", "New patient visits"), o("follow_up", "Follow-ups"), o("annual", "Annual / recall visits"), o("telehealth", "Telehealth"), o("procedure", "Procedures")] },
    plan: { code: "health_care_base", name: "Practice Base", monthly_price_cents: 16900, included_credits: 25000 },
    base: {
      portal: { summary: "Patients book, reschedule, complete intake, message the office and pay bills securely.", details: ["Self-scheduling within your rules", "Secure messages (HIPAA)", "Refill, records and billing requests", "Waitlist for earlier openings"] },
      website: { summary: "A patient-friendly site with services, providers, insurance accepted and online booking.", details: ["Provider bios and services", "Insurance and new-patient info", "Accessible, mobile-first pages"] },
      scheduling: { summary: "Online booking by visit type, provider and location, with recalls.", details: ["Visit types and durations", "Recall and annual reminders", "Waitlist fill for cancellations"] },
      crm: { summary: "Patient relationship records for outreach and recalls (clinical data stays in your EHR).", details: ["Recall lists", "Referral source tracking", "Reactivation campaigns"] },
      marketing: { summary: "New-patient campaigns and recall messages without health details in marketing tools.", details: ["New-patient welcome series", "Seasonal campaigns (flu shots, checkups)", "HIPAA-safe segments"] },
      social: { summary: "Health tips, team spotlights and office news, reviewed before posting.", details: ["Content calendar", "Never posts patient information", "Approval before posting"] },
      accounting: { summary: "Collections, payroll categories and practice expenses in clean books.", details: ["Insurance vs. self-pay revenue", "Practice expense categories", "Monthly profit report"] },
    },
    industryAddons: [
      ind("hc_digital_intake", "Digital intake & e-consent", "Intake, history and consent forms completed in the portal before the visit, ready for staff.", ["Forms by visit type", "E-signature", "Export to your EHR"], 6900, 7000, 300, 210),
      ind("hc_no_show_reducer", "No-show reducer", "Smart reminders, one-tap confirm, and automatic waitlist fill when someone cancels.", ["Confirm by text", "Waitlist offers", "No-show reporting"], 5900, 5000, 500, 220, { agents: ["automation"] }),
      ind("hc_insurance_check", "Insurance pre-check", "Collects insurance cards in advance and flags eligibility questions before the visit.", ["Card capture", "Eligibility checklist", "Front-desk worklist"], 7900, 6000, 600, 230),
      ind("hc_telehealth", "Telehealth visits", "Video visits launched from the portal and appointment reminders.", ["Join link in the portal", "Works on phones", "HIPAA-eligible video vendor at cost"], 4900, 4000, 200, 240),
      ind("hc_recall_agent", "Recall & reactivation agent", "Finds patients overdue for recalls or annual visits and invites them to book.", ["Overdue lists", "Personal invitations", "You approve the messages"], 8900, 5000, 1200, 250, { approval: true, agents: ["crm", "automation"] }),
    ],
    signals: ["patient", "clinic", "dental", "dentist", "physician", "chiropract", "therapy", "medical", "health", "appointment", "insurance accepted", "dds", "md"],
  },
  {
    code: "home_repair",
    track: "business",
    agent: {name: "Vulcan", pronoun: "he", title: "Home services specialist", bio: "Vulcan builds for the trades: booked jobs, dispatch boards, quotes customers approve on the spot, maintenance memberships and payment before the truck leaves the driveway.", skills: ["Dispatch & routing", "Instant quotes", "After-hours calls", "Maintenance plans", "Get paid on site"]},
    name: "Home Repair Services",
    short: "Home repair",
    icon: "🔧",
    industry_label: "Home repair services",
    tagline: "Book more jobs, dispatch faster, get paid on the spot.",
    color: "#22333b",
    accent: "#f4a259",
    who: "Plumbing, HVAC, electrical, roofing, handyman, painting and other home repair pros",
    pains: [
      "Missed calls are missed jobs",
      "Scheduling and dispatch live on a whiteboard",
      "Customers call to ask \"when will the tech be here?\"",
      "Estimates go out late and never get followed up",
      "Invoices chased for weeks",
      "No maintenance plans bringing repeat work",
    ],
    focus: ["Booking & dispatch", "Estimates & follow-up", "On-site payments", "Maintenance plans", "Reviews & repeat customers"],
    compliance: [
      "License numbers appear on the site and estimates as state licensing boards require.",
      "Texts follow TCPA consent rules.",
      "The AI receptionist triages emergencies (gas, flooding, electrical) to a person immediately.",
    ],
    questions: [
      {
        key: "trades", label: "Which services do you offer?", type: "chips", fromKnowledge: true,
        options: [
          o("plumbing", "Plumbing", undefined, "plumb|drain|water heater"), o("hvac", "HVAC", undefined, "hvac|heating|air condition|furnace|heat pump"),
          o("electrical", "Electrical", undefined, "electric"), o("roofing", "Roofing", undefined, "roof"), o("handyman", "Handyman", undefined, "handyman"),
          o("painting", "Painting", undefined, "paint"), o("appliance", "Appliance repair", undefined, "appliance"), o("pest", "Pest control", undefined, "pest|termite"),
          o("cleaning", "Cleaning", undefined, "cleaning|maid"), o("landscaping", "Landscaping & lawn", undefined, "landscap|lawn"),
          o("garage_door", "Garage doors", undefined, "garage door"), o("flooring", "Flooring", undefined, "floor"), o("pressure_washing", "Pressure washing", undefined, "pressure wash|power wash"),
        ],
      },
      { key: "serviceArea", label: "Service area", hint: "(towns or counties)", type: "text", placeholder: "Wilmington, Leland, Hampstead" },
      { key: "emergency", label: "When do you take calls?", type: "choice", options: [o("24_7", "24/7 emergency service"), o("extended", "Extended hours"), o("business", "Business hours only")] },
      { key: "jobsPerWeek", label: "Jobs per week", type: "text", placeholder: "about 35" },
      { key: "technicians", label: "Technicians / crews", type: "text", placeholder: "5 techs, 2 trucks" },
      { key: "fieldTools", label: "Field service software today", type: "chips", options: [o("jobber", "Jobber"), o("housecall", "Housecall Pro"), o("servicetitan", "ServiceTitan"), o("paper", "Paper & phone"), o("other", "Other")] },
      { key: "pricing", label: "How do you price?", type: "choice", options: [o("flat_rate", "Flat-rate price book"), o("time_materials", "Time & materials"), o("quote", "Quote per job")] },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "service visit",
      requestTypes: [o("service", "Request service"), o("estimate", "Request an estimate"), o("emergency", "Emergency"), o("warranty", "Warranty / callback"), o("photos", "Send photos of the problem"), ...COMMON_REQUESTS],
      features: [o("tech_tracking", "\"On my way\" & arrival window"), o("estimates", "Estimates to approve"), o("invoices", "Invoices & payment"), o("job_history", "Job & equipment history"), o("maintenance_plan", "Maintenance plan status"), o("photos", "Before & after photos")],
      defaultRequests: ["service", "estimate", "emergency", "warranty", "photos"],
      defaultFeatures: ["tech_tracking", "estimates", "invoices", "job_history"],
    },
    scheduling: { label: "What do customers book?", types: [o("service_call", "Service calls"), o("estimate_visit", "Estimate visits"), o("maintenance", "Maintenance visits"), o("install", "Installs / larger jobs")] },
    plan: { code: "home_repair_base", name: "Home Service Pro Base", monthly_price_cents: 9900, included_credits: 15000 },
    base: {
      portal: { summary: "Customers request service, send photos, approve estimates, track the tech, reschedule and pay.", details: ["Service and estimate requests with photos", "Arrival window and \"on my way\" alerts", "Approve estimates and pay invoices", "Reschedule within your rules"] },
      website: { summary: "A local-SEO site with every service and town you cover, and instant booking.", details: ["Service and service-area pages", "Book online or request a quote", "Reviews and license info"] },
      scheduling: { summary: "Online booking into arrival windows, with a dispatch view for the office.", details: ["Arrival windows by job type", "Tech assignment", "Reminders and confirmations"] },
      crm: { summary: "Every customer, property, job and piece of equipment with follow-ups.", details: ["Property and equipment history", "Estimate follow-ups", "Seasonal tune-up reminders"] },
      marketing: { summary: "Seasonal campaigns, estimate follow-ups and win-back emails.", details: ["Seasonal tune-up campaigns", "Unsold-estimate follow-up", "Past-customer win-back"] },
      social: { summary: "Before-and-after posts and tips drafted from your jobs.", details: ["Job photo posts", "Google Business posts", "Approval before posting"] },
      accounting: { summary: "Job costing, materials and payments posted to clean books.", details: ["Revenue by service line", "Materials and truck expenses", "Sales tax tracking"] },
    },
    industryAddons: [
      ind("hr_dispatch_board", "Dispatch board & routing", "Drag-and-drop dispatch, technician routes and job status for the office.", ["Daily board by tech", "Route order", "Job status from the field"], 6900, 9000, 300, 210),
      ind("hr_instant_quote", "Instant quotes & good-better-best", "Photo-based quote requests and option estimates customers approve in the portal.", ["Photo intake", "Good/better/best options", "Approve and deposit online"], 5900, 6000, 500, 220, { agents: ["automation"] }),
      ind("hr_maintenance_plans", "Maintenance plans (memberships)", "Sell service agreements with automatic visit scheduling and renewals.", ["Plan sign-up and billing", "Visit auto-scheduling", "Member discounts"], 4900, 6000, 300, 230),
      ind("hr_after_hours_agent", "After-hours booking & triage agent", "Answers nights and weekends, triages emergencies to on-call and books the rest.", ["Emergency escalation", "Books the next morning", "Call and text summaries"], 9900, 5000, 1500, 240, { agents: ["automation"] }),
      ind("hr_tech_app", "Technician mobile app", "Job details, checklists, photos and payments for techs in the field.", ["Job checklists", "Photos to the customer record", "Take payment on site"], 7900, 10000, 300, 250),
    ],
    signals: ["plumb", "hvac", "electric", "roofing", "handyman", "repair", "service call", "free estimate", "licensed and insured", "emergency service", "pest"],
  },
  {
    code: "construction",
    track: "business",
    agent: {name: "Vitruvius", pronoun: "he", title: "Construction specialist", bio: "Vitruvius thinks like a builder: bids with follow-up, signed change orders, daily logs that become client updates, subcontractor paperwork and draws that get funded on time.", skills: ["Bid management", "Change orders", "Daily logs & client updates", "Subcontractor compliance", "Draws & progress billing"]},
    name: "Construction",
    short: "Construction",
    icon: "🏗️",
    industry_label: "Construction",
    tagline: "Win more bids, keep clients informed, protect your margins.",
    color: "#2b2d42",
    accent: "#f2c14e",
    who: "General contractors, home builders, remodelers and specialty subcontractors",
    pains: [
      "Bids built in spreadsheets and followed up by memory",
      "Clients call for updates instead of seeing progress",
      "Change orders agreed verbally and argued about later",
      "Subcontractor insurance and lien waivers tracked by email",
      "Draws and progress billing are slow",
      "Job costs known only after the job is done",
    ],
    focus: ["Bids & estimating", "Client updates & selections", "Change orders", "Subs & suppliers", "Draws & job costing"],
    compliance: [
      "Contractor license number and class appear on the site, bids and contracts as the state licensing board requires.",
      "Lien waivers and subcontractor certificates of insurance are tracked before payment.",
      "Change orders are signed before work proceeds.",
    ],
    questions: [
      {
        key: "segments", label: "What do you build?", type: "chips", fromKnowledge: true,
        options: [
          o("custom_homes", "Custom homes", undefined, "custom home"), o("production_homes", "Production / spec homes", undefined, "spec home|new homes"),
          o("remodel", "Remodels & additions", undefined, "remodel|renovat|addition|kitchen|bath"), o("commercial", "Commercial", undefined, "commercial|tenant"),
          o("industrial", "Light industrial", undefined, "industrial|warehouse"), o("specialty", "Specialty trade (sub)", undefined, "concrete|framing|drywall|masonry|subcontract"),
          o("site_work", "Site work", undefined, "site work|grading|excavat"), o("public", "Public / government work", undefined, "municipal|public works|government"),
        ],
      },
      { key: "projectSize", label: "Typical project size", type: "choice", options: [o("under_50k", "Under $50k"), o("50k_250k", "$50k–$250k"), o("250k_1m", "$250k–$1M"), o("over_1m", "Over $1M")] },
      { key: "projectsPerYear", label: "Projects per year", type: "text", placeholder: "about 12" },
      { key: "license", label: "License", hint: "(state, number and class)", type: "text", placeholder: "NC GC #12345, Unlimited Building" },
      { key: "pmTools", label: "Project management today", type: "chips", options: [o("procore", "Procore"), o("buildertrend", "Buildertrend"), o("coconstruct", "CoConstruct"), o("excel", "Excel & email"), o("other", "Other")] },
      { key: "billing", label: "How do you bill?", type: "choice", options: [o("fixed", "Fixed bid"), o("cost_plus", "Cost plus"), o("draws", "Progress draws"), o("tm", "Time & materials")] },
      { key: "subs", label: "Subcontractors you work with", type: "text", placeholder: "about 25 regular subs" },
    ],
    portal: {
      clientNoun: "client",
      scheduleNoun: "site meeting",
      requestTypes: [o("change_request", "Request a change"), o("selection", "Selection question"), o("warranty", "Warranty request"), o("site_visit", "Request a site visit"), o("payment_question", "Draw / payment question"), ...COMMON_REQUESTS],
      features: [o("progress_photos", "Progress photos & daily log"), o("schedule", "Project schedule & milestones"), o("change_orders", "Change orders to approve & sign"), o("selections", "Selections & allowances"), o("draws", "Draw requests & invoices"), o("documents", "Plans, permits & documents")],
      defaultRequests: ["change_request", "selection", "site_visit", "warranty", "question"],
      defaultFeatures: ["progress_photos", "schedule", "change_orders", "selections", "draws"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("estimate_walk", "Estimate walk-throughs"), o("design_meeting", "Design / selection meetings"), o("site_meeting", "Site meetings"), o("inspection", "Inspections"), o("punch_walk", "Punch-list walks")] },
    plan: { code: "construction_base", name: "Builder Base", monthly_price_cents: 14900, included_credits: 20000 },
    base: {
      portal: { summary: "Clients see progress and the schedule, approve change orders and selections, send requests and move meetings.", details: ["Progress photos and milestones", "Change orders and selections to approve", "Draw requests and payments", "Request or move site meetings"] },
      website: { summary: "A portfolio-led site with project galleries, services and a qualified-lead form.", details: ["Project galleries", "Process and service pages", "Budget and timeline lead form"] },
      scheduling: { summary: "Estimate walks, design meetings and site meetings on one calendar.", details: ["Meeting types", "Crew and sub visibility", "Reminders"] },
      crm: { summary: "Leads, bids, clients, subs and suppliers with every follow-up.", details: ["Bid pipeline by stage", "Win/loss tracking", "Sub and supplier directory"] },
      marketing: { summary: "Project showcases, referral asks and nurture for long sales cycles.", details: ["Completed-project campaigns", "Referral program", "Lead nurture emails"] },
      social: { summary: "Progress and finished-project posts from your job photos.", details: ["Job photo posts", "Before/after reels", "Approval before posting"] },
      accounting: { summary: "Job costing, draws, retainage and sub payments in clean books.", details: ["Costs by job and phase", "Retainage tracking", "Draw schedule"] },
    },
    industryAddons: [
      ind("cn_bid_manager", "Bid & estimate manager", "Bid invitations, takeoff intake, estimate templates and follow-ups until a decision.", ["Bid calendar", "Estimate templates", "Follow-up reminders"], 7900, 9000, 400, 210),
      ind("cn_change_orders", "Change orders & e-sign", "Change orders priced, sent, signed and added to the contract and schedule.", ["Signed before work proceeds", "Cost and schedule impact", "Client view in the portal"], 5900, 6000, 200, 220),
      ind("cn_daily_logs", "Daily logs & progress updates", "Crew daily logs with photos that become weekly client updates automatically.", ["Daily log from a phone", "Weekly client summary", "Weather and delay notes"], 5900, 6000, 700, 230, { agents: ["content", "automation"] }),
      ind("cn_sub_portal", "Subcontractor & supplier portal", "Subs see their schedule, upload certificates of insurance and lien waivers, and submit invoices.", ["COI expiration alerts", "Lien waiver tracking", "Sub invoices"], 6900, 9000, 300, 240),
      ind("cn_draw_billing", "Draws & progress billing", "Draw schedules, lender-ready draw requests and retainage tracking.", ["Schedule of values", "Draw requests", "Retainage"], 5900, 7000, 200, 250, { agents: ["accounting"] }),
    ],
    signals: ["contractor", "construction", "builder", "remodel", "renovation", "general contractor", "custom homes", "commercial construction", "design-build"],
  },
  {
    code: "re_investor",
    track: "business",
    agent: { name: "Plutus", pronoun: "he", title: "Real estate investment specialist", bio: "Plutus runs the business side of a rental portfolio: deals analyzed before you bid (HUD and foreclosures included), long-term rentals managed from application to renewal, and short-term rentals on Airbnb and VRBO kept booked, priced and turned over. Every property's numbers stay clean for tax time.", skills: ["Deal analysis", "Airbnb & VRBO management", "Rent collection & maintenance", "Tenant screening & leasing", "Property-level accounting"] },
    name: "Real Estate Investing",
    short: "Real estate investing",
    icon: "🏘️",
    industry_label: "Real estate investing & rentals",
    tagline: "Better deals, full calendars and rentals that run themselves.",
    color: "#1f3b2d",
    accent: "#ff5a5f",
    who: "Rental investors, Airbnb and VRBO hosts, house flippers, HUD and foreclosure buyers and small property managers",
    pains: [
      "Deals analyzed on the back of a napkin",
      "Airbnb, VRBO and direct bookings on separate calendars",
      "Guest questions at 11 p.m. and cleaners who don't know about the next check-in",
      "Rent collected by Venmo, check and reminder texts",
      "Repair requests lost in your texts",
      "Income and expenses mixed across properties at tax time",
    ],
    focus: ["Deal analysis", "Short-term rentals", "Long-term rental management", "Maintenance & turnovers", "Property accounting"],
    compliance: [
      "Fair Housing: listings, screening and AI replies never discriminate or steer by protected class; the same criteria apply to every applicant.",
      "Tenant screening follows the FCRA: written consent, adverse-action notices, and the applicant pays only what NC law allows.",
      "Security deposits and rentals follow the NC Tenant Security Deposit Act and the NC Vacation Rental Act; occupancy taxes and local short-term rental permits are tracked.",
      "Managing rentals for other owners requires an NC real estate broker license; the system is set up for your own properties or a licensed firm.",
    ],
    questions: [
      { key: "portfolio", label: "Your portfolio", type: "choice", options: [o("starting", "Just getting started"), o("1_4", "1–4 doors"), o("5_20", "5–20 doors"), o("20_plus", "20+ doors")] },
      { key: "strategies", label: "Your strategies", type: "chips", options: [o("ltr", "Long-term rentals"), o("str", "Short-term rentals (Airbnb / VRBO)"), o("mtr", "Mid-term rentals (travel nurses)"), o("flips", "Fix & flip"), o("brrrr", "BRRRR"), o("hud", "HUD & foreclosures"), o("wholesale", "Wholesale"), o("land", "Land"), o("commercial", "Commercial")] },
      { key: "markets", label: "Where do you invest?", type: "text", placeholder: "Wilmington, Carolina Beach and Brunswick County" },
      { key: "platforms", label: "Where are your rentals listed?", type: "chips", options: [o("airbnb", "Airbnb"), o("vrbo", "VRBO"), o("booking", "Booking.com"), o("direct", "My own booking site"), o("furnished_finder", "Furnished Finder"), o("zillow_rentals", "Zillow Rentals"), o("none", "Not listed yet")] },
      { key: "management", label: "Who manages today?", type: "choice", options: [o("self", "I self-manage"), o("pm", "A property manager"), o("mix", "A mix"), o("for_others", "I manage for other owners (licensed)")] },
      { key: "tools", label: "Tools you use now", type: "chips", options: [o("spreadsheets", "Spreadsheets"), o("appfolio", "AppFolio / Buildium"), o("turbotenant", "TurboTenant / RentRedi"), o("hostaway", "Hostaway / Guesty / Hospitable"), o("quickbooks", "QuickBooks"), o("stessa", "Stessa / Baselane")] },
    ],
    portal: {
      clientNoun: "resident",
      scheduleNoun: "visit",
      requestTypes: [o("maintenance", "Request a repair"), o("rent", "Pay rent or ask about a payment"), o("lease", "Lease or renewal question"), o("notice", "Give notice to move out"), o("guest_help", "Guest check-in help"), ...COMMON_REQUESTS],
      features: [o("rent_pay", "Online rent payments"), o("maintenance_tracker", "Repair request tracker"), o("lease_docs", "Lease & documents"), o("guidebook", "Guest guidebook & check-in"), o("move_checklist", "Move-in & move-out checklist"), o("owner_statements", "Owner statements")],
      defaultRequests: ["maintenance", "rent", "lease", "guest_help", "question"],
      defaultFeatures: ["rent_pay", "maintenance_tracker", "lease_docs", "guidebook"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("showing", "Rental showings"), o("maintenance", "Maintenance visits"), o("turnover", "Cleaning turnovers"), o("inspection", "Inspections & walk-throughs"), o("property_tour", "Investment property tours")] },
    plan: { code: "re_investor_base", name: "Real Estate Investing Base", monthly_price_cents: 9900, included_credits: 15000 },
    base: {
      portal: { summary: "Tenants and guests pay rent, request repairs, read the house guide and message you in one place.", details: ["Rent payments and receipts", "Repair requests with photos", "Guest guidebook and check-in", "Lease documents and renewals"] },
      website: { summary: "A rental and investor site: available units, direct booking for your vacation rentals, and a sell-us-your-house page for deals.", details: ["Vacancy listings", "Direct-booking pages", "Motivated-seller lead form"] },
      scheduling: { summary: "Showings, maintenance visits, inspections and cleaning turnovers on one calendar.", details: ["Self-scheduled rental showings", "Turnovers timed to check-outs", "Vendor visit reminders"] },
      crm: { summary: "Tenants, applicants, guests, sellers, contractors and lenders, with automatic follow-up.", details: ["Applicant pipeline", "Past guests for direct rebooking", "Seller leads and deal follow-up"] },
      marketing: { summary: "Vacancy listings, direct-booking offers to past guests, and seller campaigns that bring you deals.", details: ["Listings syndicated to rental sites", "Past-guest return offers", "Direct-mail and email seller campaigns"] },
      social: { summary: "Property spotlights, guest-ready photos and neighborhood guides for your rentals.", details: ["New-listing and availability posts", "Reviews shared", "Approval before posting"] },
      accounting: { summary: "Income and expenses by property, Schedule E categories and records ready for depreciation.", details: ["Books by property and unit", "Schedule E categories", "Security deposit trust tracking"] },
    },
    industryAddons: [
      ind("ri_deal_analyzer", "Deal analyzer", "Cap rate, cash flow, cash-on-cash, BRRRR and short-term rental projections for any property, with comps.", ["Long- vs short-term comparison", "Rehab and financing scenarios", "One-page deal sheet"], 4900, 4000, 800, 210, { agents: ["accounting"] }),
      ind("ri_hud_deal_alerts", "HUD & foreclosure deal alerts", "HUD, VA and bank-owned listings matching your buy box, with investor bid dates and quick numbers.", ["Your buy box and counties", "Investor bid period reminders", "Deal sheet for each match"], 3900, 4000, 700, 220, { agents: ["automation"] }),
      ind("ri_str_sync", "Airbnb & VRBO channel sync", "Airbnb, VRBO, Booking.com and direct bookings on one calendar, with no double bookings.", ["One calendar for every channel", "Reservations in your CRM", "Owner block-outs"], 4900, 5000, 500, 230, { agents: ["automation", "developer"] }),
      ind("ri_str_pricing", "Dynamic pricing", "Nightly rates that follow demand, events and seasons, with your floor and ceiling.", ["Event and season pricing", "Gap-night discounts", "Your minimums respected"], 3900, 3000, 600, 240, { agents: ["automation"] }),
      ind("ri_guest_messaging", "Guest messaging agent", "Answers guest questions, sends check-in instructions and asks for reviews in your voice, any hour.", ["Check-in and checkout messages", "Answers from your house guide", "Review requests"], 5900, 4000, 1500, 250, { approval: true, agents: ["automation", "content"] }),
      ind("ri_turnovers", "Cleaning & turnover scheduling", "Cleaners scheduled from every checkout, with checklists, photos and restock lists.", ["Auto-scheduled from bookings", "Checklist and photo proof", "Supply restock list"], 2900, 3000, 400, 260),
      ind("ri_rent_collection", "Rent collection & late fees", "Online rent, autopay, reminders and late fees within NC limits, posted to the right property.", ["Autopay and reminders", "Late fees per your lease and NC law", "Deposits tracked in trust"], 3900, 4000, 400, 270, { agents: ["accounting"] }),
      ind("ri_tenant_screening", "Tenant screening & applications", "Online applications with credit, criminal and eviction checks, consistent criteria and FCRA notices.", ["Same criteria for every applicant", "Consent and adverse-action notices", "Applicant pays the screening fee"], 2900, 3000, 300, 280),
      ind("ri_maintenance", "Maintenance & vendor dispatch", "Repair requests triaged, vendors dispatched on your approval, and costs posted to the property.", ["Photo requests from tenants", "Vendor quotes and dispatch", "Costs by property"], 3900, 4000, 500, 290, { agents: ["automation"] }),
      ind("ri_leasing", "Leasing & renewals", "Vacancies listed, showings self-scheduled, leases e-signed and renewals offered on time.", ["Listing syndication", "E-signed NC leases", "Renewal offers 60 days out"], 4900, 4000, 400, 300, { agents: ["marketing", "automation"] }),
    ],
    signals: ["investor", "rental property", "airbnb", "vrbo", "short-term rental", "property management", "landlord", "flip"],
  },
  {
    code: "barbershop",
    track: "business",
    agent: { name: "Apollo", pronoun: "he", title: "Barbershop specialist", bio: "Apollo knows a chair only pays when the book is full: online booking by barber, a walk-in line clients can join from their phone, deposits that end no-shows, memberships for regulars and rebooking before the client walks out the door.", skills: ["Booking by barber", "Walk-in waitlist", "No-show protection", "Memberships", "Rebooking & reviews"] },
    name: "Barbershop",
    short: "Barbershop",
    icon: "💈",
    industry_label: "Barbershop",
    tagline: "Fuller chairs, fewer no-shows, and clients who rebook before they leave.",
    color: "#1b263b",
    accent: "#c1121f",
    who: "Barbershops, barbers renting a chair, mobile barbers and men's grooming studios",
    pains: [
      "The phone and DMs blow up while you're cutting",
      "No-shows leave prime-time chairs empty",
      "Walk-ins wait without knowing how long",
      "Regulars forget to rebook and drift to another shop",
      "Booth rent, tips and commissions tracked by hand",
      "Instagram shows your work but doesn't book the chair",
    ],
    focus: ["Booking by barber", "Walk-ins & waitlist", "No-shows & deposits", "Memberships & rebooking", "Booth rent, tips & payouts"],
    compliance: [
      "Shop permit and barber license numbers are displayed as the NC barber board requires.",
      "Texts follow TCPA consent rules, with opt-out on every reminder.",
      "Deposits and cancellation fees are shown before booking and charged only under your posted policy.",
    ],
    questions: [
      {
        key: "services", label: "What do you offer?", type: "chips", fromKnowledge: true,
        options: [
          o("cuts", "Haircuts & fades", undefined, "haircut|fade|taper"), o("beard", "Beard trims & line-ups", undefined, "beard|line up|lineup"),
          o("shaves", "Hot towel shaves", undefined, "hot towel|straight razor|shave"), o("kids", "Kids' cuts", undefined, "kid"),
          o("designs", "Designs & parts", undefined, "design"), o("color", "Color & enhancements", undefined, "color|enhancement"),
          o("mobile", "Mobile / house calls", undefined, "mobile|house call"), o("products", "Retail products", undefined, "pomade|product"),
        ],
      },
      { key: "chairs", label: "Barbers / chairs", type: "text", placeholder: "4 chairs, 3 barbers" },
      { key: "model", label: "How is the shop set up?", type: "choice", options: [o("commission", "Commission"), o("booth_rent", "Booth rent"), o("mix", "A mix"), o("solo", "Just me")] },
      { key: "walkins", label: "Walk-ins?", type: "choice", options: [o("appointments", "Appointments only"), o("walk_ins", "Walk-ins welcome"), o("both", "Both")] },
      { key: "noShows", label: "How often do clients no-show?", type: "choice", options: [o("low", "Rarely"), o("medium", "A few a week"), o("high", "Most days"), o("unknown", "Not sure")] },
      { key: "bookingTools", label: "How do clients book today?", type: "chips", options: [o("booksy", "Booksy"), o("squire", "Squire"), o("square", "Square Appointments"), o("instagram", "Instagram DMs"), o("phone", "Phone & text"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "client",
      scheduleNoun: "appointment",
      requestTypes: [o("book", "Book a cut"), o("waitlist", "Join the walk-in line"), o("reschedule", "Reschedule or cancel"), o("membership", "Membership question"), ...COMMON_REQUESTS],
      features: [o("my_barber", "My barber & usual cut"), o("wait_time", "Live wait time"), o("membership", "Membership & visits left"), o("rewards", "Rewards & referrals"), o("receipts", "Receipts & tips"), o("gift_cards", "Gift cards")],
      defaultRequests: ["book", "waitlist", "reschedule", "question"],
      defaultFeatures: ["my_barber", "wait_time", "rewards", "receipts"],
    },
    scheduling: { label: "What do clients book?", types: [o("cut", "Haircuts"), o("cut_beard", "Cut & beard"), o("shave", "Shaves"), o("kids", "Kids' cuts"), o("house_call", "House calls & events")] },
    plan: { code: "barbershop_base", name: "Barbershop Base", monthly_price_cents: 4900, included_credits: 8000 },
    base: {
      portal: { summary: "Clients book their barber, join the walk-in line, see the wait, reschedule and tip in one place.", details: ["Book by barber and service", "Join the line from a phone", "Reschedule within your rules", "Receipts, tips and rewards"] },
      website: { summary: "A sharp, mobile site with every barber, their work and a book-now button.", details: ["Barber profiles and galleries", "Services and prices", "Book online, Google and Instagram links"] },
      scheduling: { summary: "Each barber's book with their hours, services and buffers, plus walk-in slots.", details: ["Per-barber availability", "Service lengths and buffers", "Text reminders and confirmations"] },
      crm: { summary: "Every client with their barber, usual cut, visit rhythm and notes.", details: ["Usual cut and notes", "Visit frequency", "Lapsed-client list"] },
      marketing: { summary: "Rebooking reminders, birthday offers and win-backs for lapsed regulars.", details: ["\"Time for a cut\" reminders", "Birthday and holiday offers", "Win-back for lapsed clients"] },
      social: { summary: "Fresh-cut posts drafted from your photos, with barber tags and booking links.", details: ["Before and after posts", "Barber spotlights", "Approval before posting"] },
      accounting: { summary: "Sales, tips, commissions and booth rent in clean books.", details: ["Revenue by barber", "Tips and commission splits", "Booth rent income"] },
    },
    industryAddons: [
      ind("bb_walkin_waitlist", "Walk-in waitlist & live wait time", "Clients join the line from their phone, see the live wait and get a text when they're next.", ["Join from a phone or QR code", "Live wait time on your site", "\"You're next\" texts"], 2900, 3000, 300, 210, { agents: ["automation"] }),
      ind("bb_no_show_deposits", "No-show protection", "Card on file or deposits for prime times, with your cancellation policy applied automatically.", ["Deposits for chosen times", "Late-cancel fees per your policy", "Fewer empty chairs"], 1900, 2000, 100, 220, { agents: ["accounting"] }),
      ind("bb_memberships", "Memberships", "Monthly cut plans with automatic billing, visits tracked and member-only booking times.", ["Plan sign-up and autopay", "Visits left in the portal", "Member booking windows"], 3900, 5000, 200, 230),
      ind("bb_rebook_agent", "Rebooking agent", "Texts each client when they're due for their next cut, based on their own rhythm, and books them in.", ["Due-date by client", "One-tap booking by text", "Lapsed-client win-back"], 3900, 3000, 800, 240, { agents: ["automation"] }),
      ind("bb_booth_rent", "Booth rent, tips & payouts", "Booth rent invoiced to chair renters, tips and commissions split, and a weekly payout report.", ["Booth rent autopay", "Tip and commission splits", "Weekly payout report"], 2900, 4000, 200, 250, { agents: ["accounting"] }),
    ],
    signals: ["barber", "barbershop", "fade", "haircut", "line up", "beard trim", "hot towel"],
  },
  {
    code: "car_detailing",
    track: "business",
    agent: { name: "Sol", pronoun: "he", title: "Car detailing specialist", bio: "Sol builds for detailers who sell shine: quotes by vehicle and package, mobile routes that don't zig-zag across the county, coating jobs with deposits and maintenance plans, and before-and-after photos that sell the next job.", skills: ["Quotes by vehicle & package", "Mobile routing", "Coatings & maintenance plans", "Fleet & dealer accounts", "Before & after marketing"] },
    name: "Car Detailing",
    short: "Car detailing",
    icon: "🚗",
    industry_label: "Car detailing",
    tagline: "Quote fast, route smart and turn one-time details into monthly plans.",
    color: "#0b132b",
    accent: "#3a86ff",
    who: "Mobile detailers, detail shops, ceramic coating and paint correction pros, and boat and RV detailers",
    pains: [
      "Quote requests come by text with no photos or vehicle size",
      "Mobile routes planned in your head",
      "One-time customers never come back",
      "A rainy day means rescheduling everyone by hand",
      "Coating deposits chased by text",
      "Great before-and-after photos never get posted",
    ],
    focus: ["Quotes by vehicle & package", "Booking & mobile routes", "Deposits & payments", "Maintenance plans", "Before & after marketing"],
    compliance: [
      "Texts follow TCPA consent rules.",
      "Mobile washing keeps runoff out of storm drains where your town's stormwater rules require it.",
      "Coating warranties are given in writing with their care requirements.",
    ],
    questions: [
      {
        key: "services", label: "What do you offer?", type: "chips", fromKnowledge: true,
        options: [
          o("interior", "Interior detail", undefined, "interior"), o("exterior", "Exterior wash & wax", undefined, "exterior|wax|hand wash"),
          o("full", "Full detail", undefined, "full detail"), o("ceramic", "Ceramic coating", undefined, "ceramic|coating"),
          o("paint_correction", "Paint correction", undefined, "paint correction|polish|swirl"), o("ppf", "Paint protection film / tint", undefined, "ppf|tint|protection film"),
          o("boats", "Boats & RVs", undefined, "boat|marine|rv"), o("fleet", "Fleet & dealer work", undefined, "fleet|dealer"),
        ],
      },
      { key: "setup", label: "Where do you work?", type: "choice", options: [o("mobile", "Mobile — I go to them"), o("shop", "At my shop"), o("both", "Both")] },
      { key: "serviceArea", label: "Service area", hint: "(towns or counties)", type: "text", placeholder: "Wilmington, Leland, Hampstead" },
      { key: "detailsPerWeek", label: "Details per week", type: "text", placeholder: "about 15" },
      { key: "deposits", label: "Do you take deposits?", type: "choice", options: [o("always", "Always"), o("big_jobs", "For coatings & big jobs"), o("never", "Not yet")] },
      { key: "bookingTools", label: "Booking software today", type: "chips", options: [o("urable", "Urable"), o("mobiletech", "MobileTech"), o("square", "Square"), o("jobber", "Jobber"), o("phone", "Phone & text"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "detail",
      requestTypes: [o("quote", "Get a quote (send photos)"), o("book", "Book a detail"), o("reschedule", "Reschedule (weather or other)"), o("maintenance", "Maintenance wash"), o("warranty", "Coating warranty / touch-up"), ...COMMON_REQUESTS],
      features: [o("vehicles", "My vehicles"), o("photos", "Before & after photos"), o("plan", "Maintenance plan"), o("coating_warranty", "Coating warranty & care guide"), o("invoices", "Invoices & deposits"), o("on_my_way", "\"On my way\" alerts")],
      defaultRequests: ["quote", "book", "reschedule", "maintenance"],
      defaultFeatures: ["vehicles", "photos", "invoices", "on_my_way"],
    },
    scheduling: { label: "What do customers book?", types: [o("detail", "Details"), o("maintenance_wash", "Maintenance washes"), o("coating", "Coating appointments (multi-day)"), o("fleet_day", "Fleet days")] },
    plan: { code: "car_detailing_base", name: "Detailer Base", monthly_price_cents: 4900, included_credits: 8000 },
    base: {
      portal: { summary: "Customers send photos for a quote, book, pay deposits, see their before-and-afters and manage their plan.", details: ["Photo quote requests", "Deposits and invoices", "Vehicle history and photos", "Reschedule within your rules"] },
      website: { summary: "A gallery-first site with packages by vehicle size and instant booking.", details: ["Packages and add-ons by vehicle", "Before-and-after gallery", "Service-area pages for local search"] },
      scheduling: { summary: "Bookings by package length, with travel time between mobile jobs and multi-day coating slots.", details: ["Package durations", "Travel buffers", "Reminders with prep instructions"] },
      crm: { summary: "Every customer and vehicle with services, coatings and when they're due next.", details: ["Vehicles and service history", "Coating warranty dates", "Due-for-a-detail list"] },
      marketing: { summary: "Seasonal offers, maintenance reminders and win-backs for past customers.", details: ["Pollen and salt-season campaigns", "Maintenance reminders", "Referral offers"] },
      social: { summary: "Before-and-after posts and reels drafted from your job photos.", details: ["Transformation posts", "Package spotlights", "Approval before posting"] },
      accounting: { summary: "Revenue by package, product costs and mileage in clean books.", details: ["Revenue by service", "Chemicals and supplies", "Mileage for mobile work"] },
    },
    industryAddons: [
      ind("cd_instant_quote", "Instant quotes by vehicle", "Customers pick vehicle size, condition and package, send photos and get a price or a range to approve.", ["Vehicle size and condition", "Photo upload", "Book and pay a deposit online"], 2900, 4000, 300, 210, { agents: ["automation"] }),
      ind("cd_route_planner", "Mobile route planner", "Day plans that group jobs by area, with drive times and \"on my way\" texts.", ["Jobs grouped by area", "Drive-time aware booking", "Arrival texts"], 3900, 5000, 300, 220, { agents: ["automation"] }),
      ind("cd_maintenance_plans", "Maintenance wash plans", "Recurring washes after a detail or coating, billed automatically and scheduled for you.", ["Monthly or biweekly plans", "Autopay", "Auto-scheduled visits"], 3900, 5000, 200, 230),
      ind("cd_weather_reschedule", "Weather rescheduling", "Watches the forecast for mobile jobs and offers customers new times before the rain hits.", ["Forecast checks the day before", "New-time offers by text", "Calendar updated automatically"], 1900, 2000, 300, 240, { agents: ["automation"] }),
      ind("cd_fleet_accounts", "Fleet & dealer accounts", "Dealer and fleet portals with recurring schedules, per-vehicle records and monthly invoicing.", ["Per-vehicle records", "Recurring fleet days", "One monthly invoice"], 4900, 6000, 300, 250),
    ],
    signals: ["detailing", "ceramic coating", "paint correction", "mobile detail", "auto spa", "car wash", "interior detail"],
  },
  {
    code: "cleaning_service",
    track: "business",
    agent: { name: "Lavinia", pronoun: "she", title: "Cleaning service specialist", bio: "Lavinia runs cleaning businesses like clockwork: instant quotes by home size, recurring visits that never fall off the calendar, room-by-room checklists with photo proof, crews reshuffled around call-outs and payment collected the day the job is done.", skills: ["Instant quotes", "Recurring schedules", "Checklists & photo proof", "Crew scheduling", "Autopay"] },
    name: "Cleaning Services",
    short: "Cleaning",
    icon: "🧽",
    industry_label: "Cleaning services",
    tagline: "Quote in seconds, keep recurring clients on schedule and get paid when the job is done.",
    color: "#0f4c5c",
    accent: "#5fa8d3",
    who: "House cleaners, maid services, move-out and vacation rental turnover cleaners, and office and janitorial crews",
    pains: [
      "Every quote needs a phone call or a walk-through",
      "Recurring clients drop off after one missed visit",
      "One call-out reshuffles the whole day",
      "A complaint comes in and there's no record of what was done",
      "Payments chased after every clean",
      "Keys, door codes and pet notes live in a notebook",
    ],
    focus: ["Instant quotes", "Recurring schedules", "Crews & checklists", "Quality & photo proof", "Autopay & invoices"],
    compliance: [
      "Door codes, keys and alarm details are stored encrypted and shown only to the assigned crew.",
      "Texts follow TCPA consent rules.",
      "\"Bonded and insured\" claims on the site match your actual policies.",
    ],
    questions: [
      {
        key: "services", label: "What do you clean?", type: "chips", fromKnowledge: true,
        options: [
          o("recurring", "Recurring house cleaning", undefined, "recurring|weekly|biweekly|maid|house cleaning"), o("deep", "Deep cleaning", undefined, "deep clean"),
          o("move", "Move-in / move-out", undefined, "move-out|move out|move-in|move in"), o("str", "Vacation rental turnovers", undefined, "airbnb|vacation rental|turnover"),
          o("post_construction", "Post-construction", undefined, "post-construction|post construction"), o("commercial", "Office & commercial", undefined, "office|commercial|janitorial"),
          o("carpet", "Carpet & upholstery", undefined, "carpet|upholstery"), o("windows", "Windows", undefined, "window"),
        ],
      },
      { key: "serviceArea", label: "Service area", hint: "(towns or counties)", type: "text", placeholder: "Wilmington, Wrightsville Beach, Leland" },
      { key: "crews", label: "Cleaners / crews", type: "text", placeholder: "3 crews of 2" },
      { key: "recurringShare", label: "How much of your work is recurring?", type: "choice", options: [o("most", "Most of it"), o("half", "About half"), o("little", "Mostly one-time")] },
      { key: "pricing", label: "How do you price?", type: "choice", options: [o("by_size", "By bedrooms & bathrooms"), o("sqft", "By square foot"), o("hourly", "Hourly"), o("walkthrough", "Walk-through quote")] },
      { key: "tools", label: "Software today", type: "chips", options: [o("jobber", "Jobber"), o("bookingkoala", "BookingKoala / Launch27"), o("zenmaid", "ZenMaid"), o("housecall", "Housecall Pro"), o("paper", "Paper & phone"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "client",
      scheduleNoun: "cleaning",
      requestTypes: [o("quote", "Get a quote"), o("book", "Book a cleaning"), o("skip", "Skip or move a visit"), o("add_on", "Add something to my next clean"), o("issue", "Report an issue"), ...COMMON_REQUESTS],
      features: [o("schedule", "My cleaning schedule"), o("checklist", "Checklist & photos from each visit"), o("home_notes", "Home notes (pets, codes, priorities)"), o("autopay", "Autopay & receipts"), o("crew", "Who's coming"), o("referrals", "Referral rewards")],
      defaultRequests: ["quote", "book", "skip", "issue"],
      defaultFeatures: ["schedule", "checklist", "home_notes", "autopay"],
    },
    scheduling: { label: "What do clients book?", types: [o("recurring", "Recurring cleans"), o("one_time", "One-time & deep cleans"), o("move", "Move-in / move-out"), o("turnover", "Rental turnovers"), o("walkthrough", "Walk-throughs & estimates")] },
    plan: { code: "cleaning_service_base", name: "Cleaning Pro Base", monthly_price_cents: 5900, included_credits: 10000 },
    base: {
      portal: { summary: "Clients book, skip or move visits, leave home notes, see each visit's checklist and pay automatically.", details: ["Recurring schedule and skips", "Home notes and priorities", "Visit checklist and photos", "Autopay and receipts"] },
      website: { summary: "A trust-first site with clear pricing, instant quotes and service-area pages.", details: ["Pricing by home size", "Book-online quote form", "Reviews and \"bonded and insured\" proof"] },
      scheduling: { summary: "Recurring cleans by crew and area, with one-time jobs fit around them.", details: ["Weekly, biweekly and monthly visits", "Crews by area", "Reminders the day before"] },
      crm: { summary: "Every client and home with size, notes, frequency and history.", details: ["Home details and access notes", "Visit history", "Lapsed-client list"] },
      marketing: { summary: "Move-season and holiday campaigns, referral offers and win-backs.", details: ["Spring and holiday deep-clean offers", "Realtor and property manager outreach", "Referral rewards"] },
      social: { summary: "Sparkling before-and-after posts and cleaning tips from your jobs.", details: ["Before and after posts", "Tips and checklists", "Approval before posting"] },
      accounting: { summary: "Revenue by client, payroll hours and supplies in clean books.", details: ["Revenue by service type", "Cleaner hours for payroll", "Supplies and mileage"] },
    },
    industryAddons: [
      ind("cl_instant_quote", "Instant online quotes", "Clients enter bedrooms, bathrooms, square feet and extras and book at your price — no call needed.", ["Your pricing rules", "Extras like ovens and windows", "Book and pay online"], 2900, 4000, 200, 210, { agents: ["automation"] }),
      ind("cl_crew_app", "Crew app & checklists", "Each crew sees today's homes, notes and codes, with room-by-room checklists and photo proof.", ["Today's route and homes", "Room-by-room checklists", "Photos sent to the client"], 4900, 7000, 300, 220),
      ind("cl_callout_cover", "Call-out coverage", "When a cleaner calls out, the day is reshuffled and affected clients are offered new times.", ["Reassigns homes to other crews", "Offers new times by text", "Keeps recurring clients happy"], 2900, 3000, 400, 230, { agents: ["automation"] }),
      ind("cl_turnover_sync", "Rental turnover sync", "Airbnb and VRBO checkouts become turnover jobs automatically, with restock lists for hosts.", ["Synced from host calendars", "Same-day turnover slots", "Damage and restock reports"], 3900, 4000, 400, 240, { agents: ["automation"] }),
      ind("cl_quality_check", "Quality check-ins", "A quick rating after every clean; problems reach you before they become a cancellation.", ["One-tap rating by text", "Issues routed to you", "Happy clients asked for a review"], 1900, 2000, 300, 250, { agents: ["marketing"] }),
    ],
    signals: ["cleaning service", "house cleaning", "maid", "janitorial", "deep clean", "move-out clean", "move out clean", "cleaning company"],
  },
  {
    code: "debris_removal",
    track: "business",
    agent: { name: "Hercules", pronoun: "he", title: "Junk & debris removal specialist", bio: "Hercules has cleared bigger messes than yours: quotes from photos, same-day jobs routed between dump runs, dumpster rentals tracked from drop-off to pickup, storm-season surges handled and every load's disposal fees and donations accounted for.", skills: ["Photo quotes by load", "Same-day dispatch", "Dumpster rental tracking", "Storm & contractor jobs", "Disposal & recycling records"] },
    name: "Junk & Debris Removal",
    short: "Debris removal",
    icon: "🚛",
    industry_label: "Junk & debris removal",
    tagline: "Quote from photos, fill every truck and track every dumpster.",
    color: "#3d2c1e",
    accent: "#e76f51",
    who: "Junk removal, debris hauling, dumpster rental, storm cleanup, cleanout and light demolition crews",
    pains: [
      "Customers want a price before you've seen the pile",
      "Trucks run half-empty between jobs",
      "Dumpsters sit out past the rental with no extra charge",
      "Storm season brings more calls than you can answer",
      "Tipping fees quietly eat the margin on every load",
      "Estate cleanouts need careful coordination with families and agents",
    ],
    focus: ["Photo quotes", "Dispatch & routing", "Dumpster rentals", "Storm & contractor work", "Disposal costs & recycling"],
    compliance: [
      "Loads go to permitted landfills, transfer stations and recyclers; paint, chemicals, tires and batteries follow NC DEQ and county rules.",
      "TVs, computers and appliances are recycled as NC's landfill disposal bans require.",
      "Dumpster placement follows local right-of-way permit rules, and texts follow TCPA consent rules.",
    ],
    questions: [
      {
        key: "services", label: "What do you haul?", type: "chips", fromKnowledge: true,
        options: [
          o("junk", "Junk removal", undefined, "junk"), o("furniture", "Furniture, appliances & mattresses", undefined, "furniture|appliance|mattress"),
          o("cleanouts", "Estate & property cleanouts", undefined, "cleanout|clean out|estate|foreclosure|hoard"), o("construction_debris", "Construction debris", undefined, "construction debris|renovation debris"),
          o("yard", "Yard waste & storm debris", undefined, "yard waste|storm|tree debris|hurricane"), o("dumpsters", "Dumpster rentals", undefined, "dumpster|roll-off|roll off"),
          o("demo", "Light demolition", undefined, "demolition|shed removal|hot tub"), o("donation", "Donation drop-offs", undefined, "donat"),
        ],
      },
      { key: "serviceArea", label: "Service area", hint: "(towns or counties)", type: "text", placeholder: "New Hanover, Brunswick and Pender counties" },
      { key: "fleet", label: "Trucks & dumpsters", type: "text", placeholder: "2 trucks, 6 roll-off dumpsters" },
      { key: "pricing", label: "How do you price?", type: "choice", options: [o("volume", "By truckload volume"), o("item", "Per item"), o("weight", "By weight / tonnage"), o("hourly", "Hourly")] },
      { key: "customers", label: "Who hires you?", type: "chips", options: [o("homeowners", "Homeowners"), o("realtors", "Realtors & property managers"), o("contractors", "Contractors"), o("businesses", "Businesses"), o("estates", "Estates & families"), o("government", "Municipal & storm contracts")] },
      { key: "tools", label: "Software today", type: "chips", options: [o("jobber", "Jobber"), o("docket", "Docket / dumpster software"), o("housecall", "Housecall Pro"), o("paper", "Paper & phone"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "pickup",
      requestTypes: [o("quote", "Get a quote from photos"), o("pickup", "Book a pickup"), o("dumpster", "Rent a dumpster"), o("swap", "Dumpster swap or pickup"), o("storm", "Storm cleanup"), ...COMMON_REQUESTS],
      features: [o("arrival", "Arrival window & \"on my way\""), o("photos", "Before & after photos"), o("dumpster_status", "Dumpster rental status & days left"), o("invoices", "Invoices & payment"), o("receipts", "Donation & disposal receipts"), o("property_jobs", "Jobs by property (for agents & managers)")],
      defaultRequests: ["quote", "pickup", "dumpster", "swap"],
      defaultFeatures: ["arrival", "photos", "dumpster_status", "invoices"],
    },
    scheduling: { label: "What gets booked?", types: [o("pickup", "Junk pickups"), o("estimate", "On-site estimates"), o("dumpster_drop", "Dumpster drop-offs"), o("dumpster_pickup", "Dumpster pickups & swaps"), o("cleanout", "Multi-day cleanouts")] },
    plan: { code: "debris_removal_base", name: "Hauler Base", monthly_price_cents: 6900, included_credits: 12000 },
    base: {
      portal: { summary: "Customers send photos for a quote, book pickups, rent and swap dumpsters, track arrival and pay.", details: ["Photo quote requests", "Arrival window and alerts", "Dumpster days left and swaps", "Invoices and donation receipts"] },
      website: { summary: "A local-search site for every service and town you cover, with photo quotes and same-day booking.", details: ["Service and town pages", "Dumpster sizes and prices", "Quote from photos"] },
      scheduling: { summary: "Pickups in arrival windows, dumpster drops and pickups, and multi-day cleanouts on one board.", details: ["Arrival windows", "Dumpster drop and pickup dates", "Crew and truck assignment"] },
      crm: { summary: "Customers, properties, realtors, contractors and repeat accounts with every job.", details: ["Jobs by property", "Realtor and contractor accounts", "Repeat-customer follow-up"] },
      marketing: { summary: "Realtor and property manager outreach, move-season offers and storm-season alerts.", details: ["Agent and property manager campaigns", "Spring cleanout offers", "Storm-ready announcements"] },
      social: { summary: "Before-and-after hauls and donation stories drafted from your job photos.", details: ["Before and after posts", "Donation spotlights", "Approval before posting"] },
      accounting: { summary: "Revenue per load, tipping fees, fuel and truck costs in clean books.", details: ["Profit per job", "Disposal and tipping fees", "Fuel and truck expenses"] },
    },
    industryAddons: [
      ind("dr_photo_quote", "Photo quotes by load", "Customers send photos; the agent estimates the load size and a price range for you to approve.", ["Load-size estimate from photos", "Price range you approve", "Book and pay online"], 3900, 5000, 600, 210, { approval: true, agents: ["automation"] }),
      ind("dr_dumpster_tracker", "Dumpster rental tracker", "Every container's location, drop date, days left, swaps and overage fees, billed automatically.", ["Map of every container", "Days-left reminders", "Extra-day and overweight fees"], 4900, 7000, 300, 220),
      ind("dr_route_loads", "Route & load planner", "Same-day jobs slotted into routes that fill the truck, with dump runs planned between stops.", ["Jobs grouped by area", "Truck capacity aware", "Dump runs planned"], 3900, 5000, 300, 230, { agents: ["automation"] }),
      ind("dr_storm_mode", "Storm surge mode", "After a hurricane or storm, a waitlist, priority triage and mass updates keep every caller informed.", ["Storm waitlist", "Priority triage", "Mass text updates"], 2900, 3000, 600, 240, { agents: ["automation"] }),
      ind("dr_disposal_ledger", "Disposal & recycling ledger", "Tipping fees, tonnage, donations and recycling logged per job, with true profit per load.", ["Fees and tonnage per job", "Donation receipts", "Profit per load"], 2900, 3000, 200, 250, { agents: ["accounting"] }),
    ],
    signals: ["junk removal", "junk", "debris", "dumpster", "hauling", "haul away", "cleanout", "roll-off"],
  },
  {
    code: "landscaping",
    track: "business",
    agent: { name: "Flora", pronoun: "she", title: "Landscaping specialist", bio: "Flora grows lawn and landscape businesses: recurring mowing routes that stay profitable, rain days that reschedule themselves, seasonal services offered the right week, design-and-install estimates signed online and crews who know exactly which property is next.", skills: ["Recurring route planning", "Rain-day rescheduling", "Seasonal upsells", "Design & install estimates", "Contracts on autopay"] },
    name: "Landscaping & Lawn Care",
    short: "Landscaping",
    icon: "🌿",
    industry_label: "Landscaping & lawn care",
    tagline: "Tighter routes, seasonal upsells and lawn contracts on autopay.",
    color: "#1b4332",
    accent: "#95d5b2",
    who: "Lawn care, landscaping, hardscaping, irrigation and tree and shrub care companies",
    pains: [
      "Routes zig-zag and eat the margin on every cut",
      "One rain day pushes the whole week",
      "Seasonal services sold only to customers who ask",
      "Install estimates go out late and never get followed up",
      "Customers forget to pay after each mow",
      "Crews don't know gate codes, property notes or what's extra",
    ],
    focus: ["Recurring routes", "Rain days & rescheduling", "Seasonal upsells", "Design & install estimates", "Contracts & autopay"],
    compliance: [
      "Pesticide and fertilizer applications are made under an NC Department of Agriculture pesticide license, with application records kept.",
      "Landscape and irrigation contractor license numbers appear where the NC licensing boards require them.",
      "Texts follow TCPA consent rules.",
    ],
    questions: [
      {
        key: "services", label: "What do you offer?", type: "chips", fromKnowledge: true,
        options: [
          o("mowing", "Mowing & lawn maintenance", undefined, "mow|lawn"), o("treatments", "Fertilization & weed control", undefined, "fertiliz|weed|turf"),
          o("design_install", "Landscape design & install", undefined, "landscape design|install|planting"), o("hardscape", "Hardscaping & patios", undefined, "hardscap|patio|paver|retaining wall"),
          o("irrigation", "Irrigation", undefined, "irrigation|sprinkler"), o("trees", "Tree & shrub care", undefined, "tree|shrub|prun"),
          o("cleanups", "Seasonal cleanups, leaves & mulch", undefined, "cleanup|clean-up|leaf|leaves|mulch"), o("commercial", "Commercial & HOA grounds", undefined, "commercial|hoa|grounds"),
        ],
      },
      { key: "serviceArea", label: "Service area", hint: "(towns or counties)", type: "text", placeholder: "Wilmington, Porters Neck, Leland" },
      { key: "accounts", label: "Recurring accounts", type: "text", placeholder: "about 120 weekly lawns" },
      { key: "crews", label: "Crews", type: "text", placeholder: "3 mowing crews, 1 install crew" },
      { key: "billing", label: "How do customers pay?", type: "choice", options: [o("per_visit", "Per visit"), o("monthly", "Flat monthly or annual contract"), o("prepay", "Prepaid season")] },
      { key: "tools", label: "Software today", type: "chips", options: [o("jobber", "Jobber"), o("lmn", "LMN"), o("aspire", "Aspire"), o("yardbook", "Yardbook"), o("paper", "Paper & phone"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "service visit",
      requestTypes: [o("estimate", "Request an estimate"), o("extra", "Add a one-time service"), o("skip", "Skip a visit"), o("issue", "Report a problem"), o("irrigation", "Irrigation repair"), ...COMMON_REQUESTS],
      features: [o("schedule", "Service schedule & next visit"), o("service_log", "Visit log with photos"), o("contract", "My plan & contract"), o("estimates", "Estimates to approve"), o("autopay", "Autopay & invoices"), o("property_notes", "Property notes & gate codes")],
      defaultRequests: ["estimate", "extra", "skip", "issue"],
      defaultFeatures: ["schedule", "service_log", "estimates", "autopay"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("recurring", "Recurring maintenance"), o("estimate", "Estimate visits"), o("install", "Installs & projects"), o("treatment", "Treatments"), o("cleanup", "Seasonal cleanups")] },
    plan: { code: "landscaping_base", name: "Landscaper Base", monthly_price_cents: 6900, included_credits: 12000 },
    base: {
      portal: { summary: "Customers see their next visit, approve estimates, add one-time services, report problems and pay automatically.", details: ["Next visit and visit log", "Estimates to approve", "Add services or skip a visit", "Autopay and invoices"] },
      website: { summary: "A project-gallery site with service-area pages and an estimate request that asks the right questions.", details: ["Service and town pages", "Project galleries", "Estimate form with photos"] },
      scheduling: { summary: "Recurring routes by crew and day, with installs and estimates fit around them.", details: ["Weekly and biweekly routes", "Crew calendars", "Rain-day moves"] },
      crm: { summary: "Every property with size, services, notes, gate codes and history.", details: ["Property details and notes", "Service history", "Estimate follow-ups"] },
      marketing: { summary: "Seasonal campaigns for aeration, mulch, cleanups and installs sent at the right time.", details: ["Spring and fall campaigns", "Unsold-estimate follow-up", "Referral offers"] },
      social: { summary: "Transformation and project posts drafted from your crew photos.", details: ["Before and after posts", "Seasonal tips", "Approval before posting"] },
      accounting: { summary: "Revenue by crew and service, materials and equipment costs in clean books.", details: ["Revenue per crew hour", "Materials and dump fees", "Equipment and fuel"] },
    },
    industryAddons: [
      ind("ls_route_optimizer", "Route optimizer", "Recurring properties grouped into tight daily routes by crew, with drive time and revenue per hour.", ["Routes by crew and day", "Drive-time savings", "Revenue per crew hour"], 4900, 6000, 300, 210, { agents: ["automation"] }),
      ind("ls_rain_delay", "Rain-day rescheduling", "Rain pushes the schedule forward automatically and texts every affected customer.", ["One-tap rain day", "Routes re-planned", "Customers notified"], 1900, 2000, 300, 220, { agents: ["automation"] }),
      ind("ls_seasonal_upsell", "Seasonal upsell agent", "Aeration, mulch, leaf cleanup and treatments offered to the right customers in the right week.", ["Seasonal calendar", "Offers by property", "You approve every send"], 3900, 3000, 700, 230, { approval: true, agents: ["marketing", "content"] }),
      ind("ls_design_estimates", "Design & install estimates", "Photo and measurement intake, plant and material takeoffs, and good-better-best proposals signed online.", ["Measurements and photos", "Material takeoffs", "Sign and pay a deposit online"], 5900, 7000, 500, 240),
      ind("ls_application_log", "Treatment & application records", "Pesticide and fertilizer applications logged per property with products, rates and license numbers.", ["Products and rates per visit", "License on every record", "Ready for an inspection"], 1900, 3000, 100, 250),
    ],
    signals: ["landscap", "lawn care", "mowing", "hardscap", "irrigation", "mulch", "tree service", "lawn service"],
  },
  {
    code: "sales_rep",
    track: "business",
    agent: { name: "Victoria", pronoun: "she", title: "Product sales specialist", bio: "Victoria builds for people who sell products for a living: every account and territory in one place, samples and orders tracked, follow-ups that happen on schedule, commissions checked against what the manufacturer paid, and a catalog customers can reorder from without calling.", skills: ["Accounts & territories", "Orders & catalog", "Follow-up cadences", "Commission tracking", "Samples, demos & events"] },
    name: "Product Sales Agents",
    short: "Product sales",
    icon: "💼",
    industry_label: "Product sales & independent reps",
    tagline: "More reorders, faster follow-up and commissions you can prove.",
    color: "#2d1e2f",
    accent: "#f6ae2d",
    who: "Independent and manufacturer's reps, outside sales for distributors, and direct-sales and party-plan consultants",
    pains: [
      "Accounts, notes and orders scattered across email, texts and spreadsheets",
      "Reorders slip because nobody reminded the customer",
      "Commission statements never quite match what you sold",
      "Samples go out and never get followed up",
      "Catalogs and price sheets are out of date the day they print",
      "Planning a route through the territory takes an evening",
    ],
    focus: ["Accounts & territories", "Orders & catalog", "Follow-up & reorders", "Commissions", "Samples, demos & events"],
    compliance: [
      "Product claims match the manufacturer's approved materials; the AI never invents specs, prices or health claims.",
      "Texts and emails follow TCPA and CAN-SPAM consent and opt-out rules.",
      "No income or earnings claims are made; party-plan programs follow the company's policies and FTC rules.",
    ],
    questions: [
      { key: "sellModel", label: "How do you sell?", type: "choice", options: [o("indep_rep", "Independent rep for several lines"), o("company_rep", "Outside sales for one company"), o("direct_sales", "Direct sales / party plan"), o("distributor", "Distributor or wholesaler")] },
      {
        key: "categories", label: "What do you sell?", type: "chips", fromKnowledge: true,
        options: [
          o("building", "Building products", undefined, "building product|lumber|window|door|roofing"), o("food", "Food & beverage", undefined, "food|beverage|grocery"),
          o("industrial", "Industrial & MRO", undefined, "industrial|mro|equipment"), o("medical", "Medical & dental supplies", undefined, "medical|dental"),
          o("consumer", "Gift, apparel & consumer goods", undefined, "gift|apparel|consumer"), o("beauty", "Beauty & wellness", undefined, "beauty|skincare|wellness|cosmetic"),
          o("home", "Home & kitchen", undefined, "kitchen|cookware|home decor"), o("ag", "Agriculture", undefined, "agri|farm|feed"),
        ],
      },
      { key: "territory", label: "Territory", type: "text", placeholder: "Eastern NC and the SC coast" },
      { key: "accounts", label: "Active accounts", type: "text", placeholder: "about 140 stores" },
      { key: "lines", label: "Lines / manufacturers", type: "text", placeholder: "6 lines" },
      { key: "tools", label: "Tools you use now", type: "chips", options: [o("spreadsheets", "Spreadsheets"), o("crm", "Salesforce / HubSpot"), o("repzio", "RepZio / Handshake"), o("company_app", "The company's app"), o("paper", "Paper order forms"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "account",
      scheduleNoun: "sales call",
      requestTypes: [o("order", "Place or repeat an order"), o("quote", "Request a quote"), o("samples", "Request samples"), o("visit", "Schedule a visit or demo"), o("issue", "Order problem or return"), ...COMMON_REQUESTS],
      features: [o("catalog", "Catalog & price sheets"), o("order_history", "Order history & reorder"), o("promos", "Current promotions"), o("tracking", "Order & shipment status"), o("documents", "Spec sheets & documents"), o("invoices", "Invoices")],
      defaultRequests: ["order", "quote", "samples", "visit"],
      defaultFeatures: ["catalog", "order_history", "promos", "tracking"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("sales_call", "Sales calls"), o("demo", "Demos & tastings"), o("party", "Parties & events"), o("trade_show", "Trade shows"), o("training", "Staff trainings")] },
    plan: { code: "sales_rep_base", name: "Sales Agent Base", monthly_price_cents: 4900, included_credits: 8000 },
    base: {
      portal: { summary: "Accounts browse your catalog, reorder, request samples and quotes, and book your next visit.", details: ["Catalog with their pricing", "Order history and reorder", "Samples and quote requests", "Book a visit or demo"] },
      website: { summary: "A professional rep site with your lines, territory and a way for new accounts to reach you.", details: ["Lines and brands you carry", "Territory map", "New-account inquiry form"] },
      scheduling: { summary: "Sales calls, demos and events on one calendar, booked by accounts or by you.", details: ["Call and demo types", "Territory days", "Reminders"] },
      crm: { summary: "Every account, buyer, line and order with follow-up cadences.", details: ["Accounts by territory and line", "Buyer contacts and notes", "Follow-up reminders"] },
      marketing: { summary: "New-product announcements, promotions and reorder reminders to your accounts.", details: ["New-line launches", "Monthly promotions", "Reorder nudges"] },
      social: { summary: "Product spotlights and account shout-outs drafted from what you sell.", details: ["Product posts", "Customer features", "Approval before posting"] },
      accounting: { summary: "Commissions, expenses and mileage in clean books.", details: ["Commission income by line", "Samples and travel expenses", "Mileage log"] },
    },
    industryAddons: [
      ind("sr_route_planner", "Territory route planner", "Plans each week's calls by area and account priority, with drive times and who's overdue for a visit.", ["Calls grouped by area", "Overdue-account alerts", "Drive-time aware"], 2900, 4000, 300, 210, { agents: ["automation"] }),
      ind("sr_order_portal", "B2B ordering & catalog", "Accounts reorder from your catalog with their own pricing; orders go to the right manufacturer.", ["Account-specific pricing", "Orders routed by line", "Order confirmations"], 4900, 7000, 300, 220),
      ind("sr_commission_tracker", "Commission tracker", "Matches what you sold against manufacturer statements and flags what you're owed.", ["Orders vs. statements", "Short-pay alerts", "Commission by line and month"], 2900, 4000, 200, 230, { agents: ["accounting"] }),
      ind("sr_reorder_agent", "Reorder agent", "Watches each account's buying rhythm and reminds them, or you, before they run out.", ["Buying rhythm by account", "Reorder reminders you approve", "Lapsed-account alerts"], 3900, 3000, 800, 240, { approval: true, agents: ["automation"] }),
      ind("sr_event_manager", "Demos, parties & trade shows", "Event pages, RSVPs, host rewards and follow-up for everyone who came.", ["RSVPs and reminders", "Host rewards", "Post-event follow-up"], 2900, 3000, 400, 250, { agents: ["marketing"] }),
    ],
    signals: ["sales rep", "manufacturer's rep", "manufacturers rep", "independent rep", "wholesale", "distributor", "territory", "product line"],
  },
  {
    code: "retail_store",
    track: "business",
    agent: { name: "Juno", pronoun: "she", title: "Retail specialist", bio: "Juno builds for shops with a front door: inventory that matches what's on the shelf, a website that shows what's in stock, loyalty that brings people back, events that fill the store and books that close themselves at the end of the month.", skills: ["Inventory & POS sync", "In-stock website & pickup", "Loyalty & VIP lists", "Events & foot traffic", "Vendor reorders"] },
    name: "Retail Storefronts",
    short: "Retail",
    icon: "🛍️",
    industry_label: "Retail store",
    tagline: "More foot traffic, more repeat shoppers and shelves that stay stocked.",
    color: "#3c1642",
    accent: "#f9c74f",
    who: "Boutiques, gift shops, hardware and outdoor stores, bookstores, specialty food shops and other independent retailers",
    pains: [
      "Customers can't see online what's in the store",
      "The register, website and social all show different things",
      "Best sellers run out before anyone reorders",
      "Loyal customers only hear from you when they walk in",
      "Events happen but nobody knows about them",
      "Sales tax and month-end close take a weekend",
    ],
    focus: ["In-stock website & pickup", "Inventory & reorders", "Loyalty & repeat visits", "Events & foot traffic", "Sales & books"],
    compliance: [
      "Sales tax is collected and reported at NC state and county rates.",
      "Texts and emails follow TCPA and CAN-SPAM consent and opt-out rules; your customer list stays yours.",
      "Card data stays with your payment processor; the system never stores card numbers.",
    ],
    questions: [
      {
        key: "storeType", label: "What do you sell?", type: "chips", fromKnowledge: true,
        options: [
          o("apparel", "Clothing & accessories", undefined, "boutique|apparel|clothing|accessor"), o("gifts", "Gifts & home decor", undefined, "gift|decor|home goods"),
          o("hardware", "Hardware & outdoor", undefined, "hardware|outdoor|garden|tackle"), o("books", "Books, toys & games", undefined, "book|toy|game"),
          o("food", "Specialty food & drink", undefined, "wine|coffee|gourmet|bakery|specialty food"), o("beauty", "Beauty & wellness", undefined, "beauty|wellness|skincare"),
          o("sporting", "Surf, sporting & bikes", undefined, "surf|sporting|bike|fitness"), o("local", "Local makers & art", undefined, "local artist|handmade|maker|gallery"),
        ],
      },
      { key: "locations", label: "Locations", type: "text", placeholder: "1 store downtown" },
      { key: "pos", label: "Point of sale", type: "chips", options: [o("square", "Square"), o("shopify_pos", "Shopify POS"), o("clover", "Clover"), o("lightspeed", "Lightspeed"), o("register", "Cash register / none"), o("other", "Other")] },
      { key: "skus", label: "How many products?", type: "choice", options: [o("under_500", "Under 500"), o("500_5k", "500–5,000"), o("over_5k", "Over 5,000")] },
      { key: "online", label: "Do you sell online?", type: "choice", options: [o("no", "Not yet"), o("some", "A few items"), o("full", "Full online store")] },
      { key: "events", label: "Do you hold events?", type: "choice", options: [o("often", "Monthly or more"), o("sometimes", "A few a year"), o("never", "Not yet")] },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "appointment",
      requestTypes: [o("hold", "Hold an item"), o("special_order", "Special order"), o("pickup", "Order for pickup"), o("appointment", "Book a shopping appointment"), o("return", "Return or exchange"), ...COMMON_REQUESTS],
      features: [o("rewards", "Rewards & points"), o("wishlist", "Wish list"), o("orders", "Orders & pickup status"), o("events", "Events & RSVPs"), o("gift_cards", "Gift cards"), o("receipts", "Receipts")],
      defaultRequests: ["hold", "special_order", "pickup", "return"],
      defaultFeatures: ["rewards", "wishlist", "orders", "events"],
    },
    scheduling: { label: "What do customers book?", types: [o("pickup", "Pickup times"), o("personal_shopping", "Personal shopping"), o("event", "Events & classes"), o("fitting", "Fittings & alterations")] },
    plan: { code: "retail_store_base", name: "Retail Base", monthly_price_cents: 6900, included_credits: 12000 },
    base: {
      portal: { summary: "Shoppers hold items, place special orders, track pickups, RSVP to events and see their rewards.", details: ["Holds and special orders", "Pickup status", "Rewards and gift cards", "Event RSVPs"] },
      website: { summary: "A shop site that shows what's in stock, your story, hours and events.", details: ["In-stock product pages", "Hours, map and parking", "Events calendar"] },
      scheduling: { summary: "Pickups, personal shopping, fittings and events on one calendar.", details: ["Pickup windows", "Appointment types", "Reminders"] },
      crm: { summary: "Every shopper with purchases, sizes, favorites and birthdays.", details: ["Purchase history", "Preferences and sizes", "VIP lists"] },
      marketing: { summary: "New arrivals, sales and event announcements to the right shoppers.", details: ["New-arrival emails", "Birthday and VIP offers", "Event invitations"] },
      social: { summary: "New-arrival and behind-the-counter posts drafted from your photos.", details: ["Product posts", "Event promotion", "Approval before posting"] },
      accounting: { summary: "Sales, cost of goods, sales tax and inventory value in clean books.", details: ["Daily sales from the POS", "Cost of goods and margins", "NC sales tax by county"] },
    },
    industryAddons: [
      ind("rt_pos_sync", "POS & website inventory sync", "Your point of sale and website share one inventory, so what's online is what's on the shelf.", ["Two-way stock sync", "Sold-out items hidden", "Works with Square, Shopify POS and Clover"], 4900, 7000, 300, 210, { agents: ["developer", "automation"] }),
      ind("rt_local_pickup", "Buy online, pick up in store", "Online orders and holds reserved from store stock, with a text when it's ready.", ["Reserved from store stock", "Ready-for-pickup texts", "Curbside option"], 2900, 4000, 200, 220, { agents: ["automation"] }),
      ind("rt_loyalty", "Loyalty & VIP program", "Points, VIP tiers and birthday rewards tied to the register, with offers to your best customers.", ["Points at the register", "VIP tiers", "Birthday rewards"], 3900, 5000, 400, 230, { agents: ["marketing"] }),
      ind("rt_reorder_alerts", "Low-stock & vendor reorders", "Best sellers watched, with draft purchase orders to your vendors before they run out.", ["Sell-through tracking", "Draft purchase orders you approve", "Vendor directory"], 2900, 4000, 300, 240, { approval: true, agents: ["accounting"] }),
      ind("rt_event_promoter", "Events & foot traffic", "Event pages, RSVPs, reminders and posts that fill the store for trunk shows, signings and sales.", ["Event pages and RSVPs", "Reminder texts", "Promotion posts you approve"], 2900, 3000, 500, 250, { agents: ["marketing", "content"] }),
    ],
    signals: ["boutique", "shop local", "our store", "gift shop", "retail", "in store", "storefront", "visit us"],
  },
  {
    code: "pet_sitting",
    track: "business",
    agent: { name: "Diana", pronoun: "she", title: "Pet care specialist", bio: "Diana builds for pet sitters and dog walkers: meet-and-greets booked online, every pet's routine, meds and vet on file, visit reports with photos that owners love, sitters scheduled around the holidays and payment collected before the trip starts.", skills: ["Booking & meet-and-greets", "Pet profiles & care notes", "Visit reports with photos", "Sitter scheduling", "Prepay & holiday rates"] },
    name: "Pet Sitting & Dog Walking",
    short: "Pet sitting",
    icon: "🐾",
    industry_label: "Pet sitting & dog walking",
    tagline: "Booked solid for the holidays, with visit reports owners rave about.",
    color: "#264653",
    accent: "#e9c46a",
    who: "Pet sitters, dog walkers, overnight and house sitters, in-home boarding and small pet care teams",
    pains: [
      "Booking requests by text at all hours",
      "Pet routines, meds and keys tracked in your head",
      "Owners text \"how's Max?\" during every visit",
      "Holiday weeks overbooked and the rest of the year thin",
      "Last-minute cancellations with no policy enforced",
      "Payments chased after the client is home",
    ],
    focus: ["Booking & meet-and-greets", "Pet profiles & care", "Visit reports", "Sitter scheduling", "Prepay & policies"],
    compliance: [
      "Keys, lockbox and alarm codes are stored encrypted and shown only to the assigned sitter.",
      "Vaccination records are on file before the first visit, and emergency vet authorizations are signed.",
      "Bonding and insurance claims on the site match your actual policies, and texts follow TCPA consent rules.",
    ],
    questions: [
      {
        key: "services", label: "What do you offer?", type: "chips", fromKnowledge: true,
        options: [
          o("drop_in", "Drop-in visits", undefined, "drop-in|drop in|pet visit"), o("walks", "Dog walking", undefined, "walk"),
          o("overnights", "Overnights / house sitting", undefined, "overnight|house sit"), o("boarding", "In-home boarding", undefined, "boarding"),
          o("daycare", "Doggy daycare", undefined, "daycare"), o("cats", "Cat care", undefined, "cat"),
          o("exotics", "Birds, fish & exotics", undefined, "bird|reptile|exotic"), o("taxi", "Pet taxi", undefined, "pet taxi|transport"),
        ],
      },
      { key: "serviceArea", label: "Service area", hint: "(towns or neighborhoods)", type: "text", placeholder: "Wilmington, Ogden, Porters Neck" },
      { key: "team", label: "Who does the visits?", type: "choice", options: [o("solo", "Just me"), o("small", "2–5 sitters"), o("team", "6+ sitters")] },
      { key: "clients", label: "Active clients", type: "text", placeholder: "about 60 households" },
      { key: "holidays", label: "Holiday demand?", type: "choice", options: [o("overbooked", "We turn people away"), o("full", "We fill up"), o("normal", "About normal")] },
      { key: "tools", label: "Software today", type: "chips", options: [o("time_to_pet", "Time To Pet"), o("precise_petcare", "Precise Petcare"), o("rover", "Rover / Wag"), o("text", "Texts & a calendar"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "pet parent",
      scheduleNoun: "visit",
      requestTypes: [o("book", "Book visits"), o("meet_greet", "Schedule a meet-and-greet"), o("change", "Change or cancel"), o("care_update", "Update care instructions"), o("emergency", "Urgent pet issue"), ...COMMON_REQUESTS],
      features: [o("pets", "Pet profiles & routines"), o("reports", "Visit reports & photos"), o("schedule", "Upcoming visits"), o("vet", "Vet & emergency info"), o("invoices", "Invoices & prepay"), o("keys", "Key & access info")],
      defaultRequests: ["book", "meet_greet", "change", "care_update"],
      defaultFeatures: ["pets", "reports", "schedule", "invoices"],
    },
    scheduling: { label: "What do clients book?", types: [o("drop_in", "Drop-in visits"), o("walk", "Walks"), o("overnight", "Overnights"), o("meet_greet", "Meet-and-greets"), o("boarding", "Boarding stays")] },
    plan: { code: "pet_sitting_base", name: "Pet Care Base", monthly_price_cents: 4900, included_credits: 8000 },
    base: {
      portal: { summary: "Pet parents book visits, keep each pet's routine current, see visit reports and prepay.", details: ["Book and change visits", "Pet profiles and care notes", "Visit reports with photos", "Prepay and receipts"] },
      website: { summary: "A warm, trustworthy site with services, service area, reviews and online booking.", details: ["Services and rates", "Service-area pages", "Reviews and \"bonded and insured\" proof"] },
      scheduling: { summary: "Visits, walks and overnights by sitter and area, with holiday rules.", details: ["Visit types and lengths", "Sitter assignment", "Holiday booking windows"] },
      crm: { summary: "Every household, pet, vet and key with visit history.", details: ["Pets, meds and vets", "Access notes", "Repeat-trip reminders"] },
      marketing: { summary: "Holiday booking reminders, referral offers and win-backs.", details: ["\"Book the holidays early\" campaigns", "Referral rewards", "Lapsed-client win-back"] },
      social: { summary: "Happy-pet photos turned into posts, with owner permission.", details: ["Pet of the week", "Tips and seasonal safety", "Approval before posting"] },
      accounting: { summary: "Revenue, sitter pay and mileage in clean books.", details: ["Revenue by service", "Sitter payroll", "Mileage"] },
    },
    industryAddons: [
      ind("ps_visit_reports", "Visit reports with photos", "Sitters check in and out, follow a checklist and send photos and a note; owners get a report every visit.", ["Check-in and check-out", "Photos and notes", "Report sent automatically"], 2900, 4000, 400, 210, { agents: ["automation"] }),
      ind("ps_holiday_planner", "Holiday booking & waitlist", "Holiday rates, early booking windows and a waitlist that fills cancellations automatically.", ["Holiday rates", "Early-booking windows", "Waitlist fills cancellations"], 1900, 2000, 300, 220, { agents: ["automation"] }),
      ind("ps_sitter_schedule", "Sitter scheduling & pay", "Visits assigned by area and availability, with time tracking and sitter pay calculated.", ["Assign by area", "Time tracking", "Sitter pay report"], 3900, 5000, 300, 230),
      ind("ps_meet_greet", "Meet-and-greet & onboarding", "New clients book a meet-and-greet, sign the service agreement and vet release, and upload vaccine records.", ["Online meet-and-greet booking", "E-signed agreement and vet release", "Vaccine records on file"], 1900, 3000, 200, 240),
      ind("ps_pet_profiles", "Pet profiles & medication alerts", "Each pet's routine, meds and quirks on file, with reminders so no dose is missed.", ["Routines and quirks", "Medication reminders", "Emergency vet info"], 1900, 3000, 200, 250),
    ],
    signals: ["pet sitting", "pet sitter", "dog walking", "dog walker", "pet care", "drop-in", "overnight sitting", "house sitting"],
  },
  {
    code: "consignment",
    track: "business",
    agent: { name: "Fides", pronoun: "she", title: "Consignment specialist", bio: "Fides keeps the trust a consignment shop runs on: every item logged to its consignor, prices that mark down on schedule, consignors who can check their own sales and balance, payouts calculated correctly and unsold items returned or donated on time.", skills: ["Intake & item tagging", "Consignor portal & payouts", "Markdown schedules", "Online listings", "Returns & donations"] },
    name: "Consignment & Resale Shops",
    short: "Consignment",
    icon: "🏷️",
    industry_label: "Consignment & resale",
    tagline: "Consignors who trust you, inventory that turns and payouts that add up.",
    color: "#4a3728",
    accent: "#d4a373",
    who: "Consignment boutiques, furniture and home consignment, kids' resale, vintage and antique dealers, and seasonal consignment sales",
    pains: [
      "Intake takes all morning and tags are written by hand",
      "Consignors call to ask what sold and what they're owed",
      "Payout math lives in a spreadsheet",
      "Items sit past their contract with no markdown",
      "Unsold items pile up waiting for pickup or donation",
      "Your best pieces never make it online",
    ],
    focus: ["Intake & tagging", "Consignor portal", "Payouts & splits", "Markdowns & expirations", "Online listings"],
    compliance: [
      "Each consignor signs an agreement with the split, contract period and what happens to unsold items.",
      "Consignor payouts are tracked for 1099 reporting at tax time.",
      "Sales tax is collected on the full sale price under NC rules, and children's items are checked against recall lists at intake.",
    ],
    questions: [
      {
        key: "categories", label: "What do you take in?", type: "chips", fromKnowledge: true,
        options: [
          o("womens", "Women's clothing", undefined, "women|ladies"), o("mens", "Men's clothing", undefined, "menswear|men's"),
          o("kids", "Kids & baby", undefined, "kid|baby|children"), o("furniture", "Furniture & home", undefined, "furniture|home decor"),
          o("luxury", "Designer & luxury", undefined, "designer|luxury|handbag"), o("vintage", "Vintage & antiques", undefined, "vintage|antique"),
          o("sporting", "Sporting & outdoor", undefined, "sporting|golf|bike"), o("seasonal_sale", "Seasonal consignment sale", undefined, "consignment sale|semi-annual"),
        ],
      },
      { key: "consignors", label: "Active consignors", type: "text", placeholder: "about 800" },
      { key: "split", label: "Usual split (consignor / shop)", type: "choice", options: [o("40_60", "40 / 60"), o("50_50", "50 / 50"), o("60_40", "60 / 40"), o("tiered", "Tiered by price")] },
      { key: "contract", label: "Contract period", type: "choice", options: [o("30", "30 days"), o("60", "60 days"), o("90", "90 days"), o("other", "Other")] },
      { key: "unsold", label: "Unsold items", type: "choice", options: [o("pickup", "Consignor picks up"), o("donate", "Donated"), o("choice", "Consignor chooses")] },
      { key: "tools", label: "Software today", type: "chips", options: [o("simple_consign", "SimpleConsign"), o("consigncloud", "ConsignCloud"), o("ricochet", "Ricochet"), o("square", "Square + spreadsheet"), o("paper", "Paper"), o("other", "Other")] },
    ],
    portal: {
      clientNoun: "consignor",
      scheduleNoun: "drop-off",
      requestTypes: [o("drop_off", "Book a drop-off"), o("payout", "Request a payout"), o("pickup", "Pick up unsold items"), o("price_question", "Pricing question"), ...COMMON_REQUESTS],
      features: [o("items", "My items & status"), o("sales", "What sold"), o("balance", "Balance & payouts"), o("expiring", "Expiring items"), o("agreement", "My agreement"), o("store_credit", "Store credit")],
      defaultRequests: ["drop_off", "payout", "pickup", "price_question"],
      defaultFeatures: ["items", "sales", "balance", "expiring"],
    },
    scheduling: { label: "What gets booked?", types: [o("drop_off", "Consignor drop-offs"), o("pickup", "Unsold pickups"), o("home_visit", "Furniture / estate home visits"), o("sale_shift", "Sale volunteer shifts")] },
    plan: { code: "consignment_base", name: "Consignment Base", monthly_price_cents: 6900, included_credits: 12000 },
    base: {
      portal: { summary: "Consignors book drop-offs, see each item, what sold and their balance, and request payouts or pickups.", details: ["Items and status", "Sales and balance", "Payout and pickup requests", "Expiring-item notices"] },
      website: { summary: "A shop site with what you take, how consigning works, new arrivals and a drop-off booking.", details: ["How-to-consign pages", "What we accept by season", "New arrivals"] },
      scheduling: { summary: "Drop-offs, pickups and home visits booked into slots you can handle.", details: ["Drop-off slots", "Pickup windows", "Reminders"] },
      crm: { summary: "Every consignor and shopper, with items, sales and preferences.", details: ["Consignor accounts", "Shopper wish lists", "Seasonal intake lists"] },
      marketing: { summary: "New-arrival alerts, seasonal intake calls and sale announcements.", details: ["New-arrival emails", "\"Now accepting\" campaigns", "Sale events"] },
      social: { summary: "Just-in posts and styled finds drafted from your photos.", details: ["New arrivals", "Featured finds", "Approval before posting"] },
      accounting: { summary: "Consignment sales, consignor payables and shop revenue kept separate.", details: ["Consignor payables", "Shop share by month", "Sales tax"] },
    },
    industryAddons: [
      ind("cs_consignor_portal", "Consignor portal & payouts", "Consignors see each item, what sold and their balance, and request payouts or store credit online.", ["Live item status", "Balance and history", "Payouts and store credit"], 3900, 6000, 300, 210),
      ind("cs_intake_tags", "Fast intake & tags", "Photo intake, suggested prices from past sales and printed barcode tags linked to the consignor.", ["Photo intake", "Suggested prices", "Barcode tags"], 3900, 5000, 500, 220, { agents: ["automation"] }),
      ind("cs_markdowns", "Automatic markdowns & expirations", "Markdown schedules applied by age, and consignors notified before items expire.", ["Markdowns by age", "Expiration notices", "Donation lists"], 1900, 3000, 200, 230, { agents: ["automation"] }),
      ind("cs_online_listings", "Online listings", "Your best pieces listed on your site and social with one click, held when they sell in store.", ["One-click listings", "Held when sold in store", "You approve every listing"], 3900, 4000, 600, 240, { approval: true, agents: ["marketing", "content"] }),
      ind("cs_payout_ledger", "Payout & 1099 ledger", "Splits, fees, payouts and store credit by consignor, with year-end 1099 totals.", ["Splits and fees", "Payout history", "Year-end 1099 totals"], 2900, 3000, 200, 250, { agents: ["accounting"] }),
    ],
    signals: ["consignment", "consignor", "resale", "gently used", "pre-owned", "pre-loved", "vintage", "thrift"],
  },
  {
    code: "ecommerce",
    track: "business",
    agent: { name: "Atlas", pronoun: "he", title: "E-commerce specialist", bio: "Atlas carries online stores: product pages that sell, carts that don't get abandoned, inventory synced across every channel, orders shipped and tracked without copy-and-paste, and email flows that bring customers back for the second order.", skills: ["Store build & product pages", "Abandoned-cart recovery", "Multichannel inventory", "Shipping & fulfillment", "Email & text flows"] },
    name: "E-commerce",
    short: "E-commerce",
    icon: "📦",
    industry_label: "E-commerce",
    tagline: "More orders, fewer abandoned carts and shipping that runs itself.",
    color: "#14213d",
    accent: "#fca311",
    who: "Online stores, makers and brands selling on their own site, Etsy, Amazon or social shops, and retailers adding online sales",
    pains: [
      "Product pages that don't convert",
      "Carts abandoned and never followed up",
      "Inventory oversold across your site and marketplaces",
      "Labels and tracking numbers copied by hand",
      "Customers email \"where's my order?\" all day",
      "One-time buyers never come back",
    ],
    focus: ["Store & product pages", "Cart recovery & conversion", "Inventory across channels", "Shipping & fulfillment", "Repeat customers"],
    compliance: [
      "Prices, shipping, returns and privacy policies are posted and followed, including the FTC's mail-order shipping rule.",
      "Emails and texts follow CAN-SPAM and TCPA consent and opt-out rules.",
      "Sales tax is collected where you have nexus, and card data stays with your payment processor.",
    ],
    questions: [
      {
        key: "platforms", label: "Where do you sell?", type: "chips", fromKnowledge: true,
        options: [
          o("shopify", "Shopify", undefined, "shopify"), o("woocommerce", "WooCommerce", undefined, "woocommerce"), o("etsy", "Etsy", undefined, "etsy"),
          o("amazon", "Amazon", undefined, "amazon"), o("social_shops", "Facebook / Instagram / TikTok Shop", undefined, "tiktok shop|instagram shop|facebook shop"),
          o("ebay", "eBay", undefined, "ebay"), o("none", "Not selling online yet"),
        ],
      },
      { key: "products", label: "What do you sell?", type: "text", placeholder: "Handmade candles and gift sets" },
      { key: "skus", label: "How many products?", type: "choice", options: [o("under_50", "Under 50"), o("50_500", "50–500"), o("over_500", "Over 500")] },
      { key: "orders", label: "Orders per month", type: "choice", options: [o("under_100", "Under 100"), o("100_1000", "100–1,000"), o("over_1000", "Over 1,000")] },
      { key: "fulfillment", label: "Who ships orders?", type: "choice", options: [o("self", "We pack and ship"), o("3pl", "A 3PL / warehouse"), o("dropship", "Dropship / print on demand"), o("mix", "A mix")] },
      { key: "goal", label: "Biggest goal", type: "choice", options: [o("launch", "Launch the store"), o("conversion", "Convert more visitors"), o("repeat", "More repeat orders"), o("ops", "Save time on operations")] },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "consultation",
      requestTypes: [o("order_status", "Where's my order?"), o("return", "Start a return or exchange"), o("product_question", "Product question"), o("wholesale", "Wholesale inquiry"), ...COMMON_REQUESTS],
      features: [o("orders", "Orders & tracking"), o("returns", "Returns & exchanges"), o("subscriptions", "Subscriptions"), o("rewards", "Rewards & referrals"), o("wishlist", "Wish list"), o("reorder", "One-click reorder")],
      defaultRequests: ["order_status", "return", "product_question"],
      defaultFeatures: ["orders", "returns", "rewards", "reorder"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("consult", "Product consultations"), o("wholesale_call", "Wholesale calls"), o("launch", "Product launches & drops"), o("pickup", "Local pickup")] },
    plan: { code: "ecommerce_base", name: "E-commerce Base", monthly_price_cents: 9900, included_credits: 15000 },
    base: {
      portal: { summary: "Customers track orders, start returns, manage subscriptions and reorder in one place.", details: ["Order tracking", "Self-serve returns", "Subscriptions and rewards", "One-click reorder"] },
      website: { summary: "A fast, mobile store with product pages built to convert and checkout that just works.", details: ["Product and collection pages", "Reviews and trust badges", "SEO and site speed"] },
      scheduling: { summary: "Consultations, wholesale calls, launches and local pickup on one calendar.", details: ["Booking for consults", "Launch calendar", "Pickup windows"] },
      crm: { summary: "Every customer with orders, lifetime value and what they're likely to buy next.", details: ["Order history", "Customer segments", "Wholesale accounts"] },
      marketing: { summary: "Welcome, post-purchase, win-back and launch email flows.", details: ["Welcome series", "Post-purchase and review asks", "Win-back flows"] },
      social: { summary: "Product posts and launch teasers drafted from your catalog.", details: ["Product spotlights", "Launch countdowns", "Approval before posting"] },
      accounting: { summary: "Orders, fees, shipping and cost of goods reconciled into clean books.", details: ["Sales by channel", "Platform and payment fees", "Sales tax by state"] },
    },
    industryAddons: [
      ind("es_cart_recovery", "Abandoned-cart recovery", "Email and text reminders for abandoned carts and browsing, in your voice, with offers you control.", ["Cart and browse reminders", "Offers you set", "Recovered-revenue report"], 3900, 3000, 600, 210, { agents: ["marketing", "automation"] }),
      ind("es_inventory_sync", "Multichannel inventory sync", "One inventory across your site, Etsy, Amazon and social shops, so nothing is oversold.", ["One stock count everywhere", "Oversell protection", "Low-stock alerts"], 4900, 7000, 300, 220, { agents: ["automation", "developer"] }),
      ind("es_shipping", "Shipping & fulfillment automation", "Discounted labels, packing slips, tracking texts and \"where's my order\" answered automatically.", ["Labels and packing slips", "Tracking updates", "Order-status answers"], 3900, 5000, 400, 230, { agents: ["automation"] }),
      ind("es_product_pages", "Product page writer", "Product descriptions, SEO titles and photo alt text drafted from your notes, for your approval.", ["Descriptions in your voice", "SEO titles", "You approve every page"], 2900, 3000, 800, 240, { approval: true, agents: ["content", "seo"] }),
      ind("es_subscriptions", "Subscriptions & reorders", "Subscribe-and-save and reorder reminders for the products customers run out of.", ["Subscribe-and-save", "Reorder reminders", "Skip or pause from the portal"], 3900, 5000, 300, 250),
    ],
    signals: ["shop now", "add to cart", "free shipping", "online store", "shopify", "etsy", "checkout", "order online"],
  },
  {
    code: "social_builder",
    track: "business",
    agent: { name: "Fama", pronoun: "she", title: "Social media specialist", bio: "Fama builds audiences: a content calendar that never goes empty, posts drafted in your voice for every platform, comments and DMs answered or routed, brand deals and clients managed in one place, and a monthly report that shows what actually grew.", skills: ["Content calendar", "Posts for every platform", "Comments & DMs", "Brand deals & clients", "Analytics & reporting"] },
    name: "Social Media Builder",
    short: "Social media",
    icon: "📣",
    industry_label: "Social media & content creation",
    tagline: "Grow an audience, post consistently and turn followers into customers.",
    color: "#5a189a",
    accent: "#ff6d00",
    who: "Creators and influencers, social media managers and agencies, and businesses building their brand on social",
    pains: [
      "Posting happens when there's time, which is never",
      "Every platform wants a different format",
      "Comments and DMs pile up and leads go cold",
      "Brand deals tracked in email threads",
      "Clients ask for reports you build by hand",
      "No idea which posts actually bring in business",
    ],
    focus: ["Content calendar", "Multi-platform posting", "Comments, DMs & leads", "Brand deals & clients", "Analytics & reports"],
    compliance: [
      "Sponsored posts carry clear #ad or paid-partnership disclosures as the FTC requires.",
      "Nothing posts without your approval, and each platform's rules on automation and AI-generated content are followed.",
      "Music, images and footage are licensed or yours.",
    ],
    questions: [
      { key: "role", label: "Who are you?", type: "choice", options: [o("creator", "Creator / influencer"), o("manager", "Social media manager or agency"), o("business", "A business building our brand")] },
      {
        key: "platforms", label: "Which platforms?", type: "chips", fromKnowledge: true,
        options: [
          o("instagram", "Instagram", undefined, "instagram"), o("tiktok", "TikTok", undefined, "tiktok"), o("facebook", "Facebook", undefined, "facebook"),
          o("youtube", "YouTube", undefined, "youtube"), o("linkedin", "LinkedIn", undefined, "linkedin"), o("x", "X", undefined, "twitter|x.com"),
          o("pinterest", "Pinterest", undefined, "pinterest"), o("threads", "Threads", undefined, "threads"),
        ],
      },
      { key: "niche", label: "Niche or topic", type: "text", placeholder: "Coastal NC food and travel" },
      { key: "audience", label: "Audience size today", type: "choice", options: [o("starting", "Just starting"), o("under_10k", "Under 10k"), o("10k_100k", "10k–100k"), o("over_100k", "Over 100k")] },
      { key: "clients", label: "Clients or brands you manage", hint: "(optional)", type: "text", placeholder: "8 local businesses" },
      { key: "monetize", label: "How do you earn?", type: "chips", options: [o("brand_deals", "Brand deals"), o("affiliate", "Affiliate links"), o("products", "My own products"), o("services", "Services / clients"), o("ads", "Platform ad revenue"), o("leads", "Leads for my business")] },
    ],
    portal: {
      clientNoun: "client",
      scheduleNoun: "content shoot",
      requestTypes: [o("content_request", "Request content"), o("approve", "Approve posts"), o("brand_inquiry", "Brand partnership inquiry"), o("report", "Request a report"), ...COMMON_REQUESTS],
      features: [o("calendar", "Content calendar"), o("approvals", "Posts to approve"), o("reports", "Monthly analytics"), o("assets", "Brand assets & media kit"), o("invoices", "Invoices"), o("deals", "Brand deals & deliverables")],
      defaultRequests: ["content_request", "approve", "brand_inquiry", "report"],
      defaultFeatures: ["calendar", "approvals", "reports", "assets"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("shoot", "Content shoots"), o("strategy", "Strategy calls"), o("live", "Lives & launches"), o("brand_call", "Brand calls")] },
    plan: { code: "social_builder_base", name: "Social Media Base", monthly_price_cents: 4900, included_credits: 10000 },
    base: {
      portal: { summary: "Clients and brands request content, approve posts, see the calendar and get their reports.", details: ["Content calendar", "Post approvals", "Monthly reports", "Brand assets and media kit"] },
      website: { summary: "A link-in-bio home and media kit with your best work, audience numbers and a partnership form.", details: ["Link-in-bio page", "Media kit", "Partnership inquiry form"] },
      scheduling: { summary: "Shoots, strategy calls, lives and brand calls on one calendar.", details: ["Booking links", "Shoot planning", "Reminders"] },
      crm: { summary: "Brands, clients, collaborators and leads from your DMs in one pipeline.", details: ["Brand and client pipeline", "Leads from comments and DMs", "Deal history"] },
      marketing: { summary: "A newsletter that turns followers into an audience you own.", details: ["Email list growth", "Weekly newsletter", "Launch announcements"] },
      social: { summary: "A full content calendar drafted for every platform you use.", details: ["Platform-specific formats", "Hooks and captions", "Approval before posting"] },
      accounting: { summary: "Brand deals, affiliate income, client retainers and expenses in clean books.", details: ["Income by source", "Gear and software expenses", "Quarterly tax estimates"] },
    },
    industryAddons: [
      ind("sm_content_engine", "Content engine", "A month of posts, captions, hooks and hashtags drafted for every platform from your ideas and clips.", ["Monthly content plan", "Posts for each platform", "You approve every post"], 4900, 4000, 2000, 210, { approval: true, agents: ["content", "marketing"] }),
      ind("sm_inbox_agent", "Comments & DM agent", "Answers common comments and DMs in your voice, tags leads and routes the rest to you.", ["Replies in your voice", "Leads tagged to the CRM", "Sensitive messages routed to you"], 3900, 4000, 1200, 220, { approval: true, agents: ["automation"] }),
      ind("sm_brand_deals", "Brand deal manager", "Inquiries, rates, contracts, deliverables, disclosure checks and invoices for every partnership.", ["Rate card and contracts", "Deliverable tracking", "#ad disclosure checks"], 2900, 4000, 300, 230),
      ind("sm_client_reports", "Client reporting", "Monthly analytics reports for each client or brand, branded and sent after your review.", ["Branded monthly reports", "Growth and engagement", "Sent after your review"], 2900, 4000, 500, 240, { agents: ["marketing"] }),
      ind("sm_repurpose", "Video repurposing", "Long videos cut into shorts with captions, and posts turned into carousels, threads and newsletters.", ["Shorts with captions", "Carousels and threads", "You approve every cut"], 4900, 5000, 1500, 250, { approval: true, agents: ["content"] }),
    ],
    signals: ["influencer", "content creator", "social media manager", "followers", "brand partnerships", "ugc", "social media marketing"],
  },
  {
    code: "general",
    track: "business",
    agent: {name: "Felix", pronoun: "he", title: "Small business specialist", bio: "Felix sets up any service business with a customer portal, online booking, a real CRM, steady marketing and clean books, and scopes anything special you want built.", skills: ["Customer portal", "Booking", "CRM & follow-up", "Marketing", "Custom features"]},
    name: "General Business",
    short: "Any business",
    icon: "✨",
    industry_label: "General business",
    tagline: "Your scheduling, CRM, marketing, social and books working as one system.",
    color: "#1d4ed8",
    accent: "#0f766e",
    who: "Any business that serves customers: we tailor the system to what you tell us",
    pains: [
      "Customers reach you five different ways",
      "Follow-ups depend on memory",
      "Booking takes back-and-forth",
      "Marketing happens when there's time",
      "Books are behind",
      "Customers can't see the status of what they asked for",
    ],
    focus: ["Customer portal", "Scheduling", "CRM & follow-up", "Marketing & social", "Accounting"],
    compliance: ["Texts and emails follow consent and opt-out rules.", "AI agents ask before posting, sending or charging anything."],
    questions: [
      { key: "businessType", label: "What does your business do?", type: "text", placeholder: "Mobile dog grooming" },
      { key: "offerings", label: "Main products or services", type: "textarea", placeholder: "Full grooms, baths, nail trims, monthly packages" },
      { key: "customers", label: "Who are your customers?", type: "text", placeholder: "Busy pet owners within 20 miles" },
      { key: "special", label: "Anything special you want built?", hint: "(optional — describe it in your own words)", type: "textarea", placeholder: "A loyalty program, a booking flow for groups, an inventory tracker…" },
    ],
    portal: {
      clientNoun: "customer",
      scheduleNoun: "appointment",
      requestTypes: [o("booking", "Book or request a service"), o("quote", "Request a quote"), o("support", "Support / problem"), ...COMMON_REQUESTS],
      features: [o("history", "Order & service history"), o("invoices", "Invoices & payment"), o("documents", "Documents"), o("loyalty", "Loyalty & rewards"), o("status", "Request status tracking")],
      defaultRequests: ["booking", "quote", "support", "question"],
      defaultFeatures: ["history", "invoices", "status"],
    },
    scheduling: { label: "What do customers book?", types: [o("appointment", "Appointments"), o("consult", "Consultations"), o("class", "Classes / events"), o("delivery", "Deliveries or pickups")] },
    plan: { code: "general_base", name: "Business Base", monthly_price_cents: 6900, included_credits: 12000 },
    base: {
      portal: { summary: "Customers make requests, message you, see status and change appointments in one place.", details: ["Requests with status", "Secure messages", "Reschedule within your rules", "Invoices and documents"] },
      website: { summary: "A modern, mobile site that turns visitors into bookings and leads.", details: ["Services and pricing pages", "Booking and contact forms", "Local SEO basics"] },
      scheduling: { summary: "Online booking with reminders and your availability rules.", details: ["Service types and durations", "Buffers and limits", "Reminders"] },
      crm: { summary: "Every customer and lead with notes, history and follow-ups.", details: ["Pipeline", "Follow-up reminders", "Customer history"] },
      marketing: { summary: "Email campaigns and automations that bring customers back.", details: ["Welcome series", "Win-back campaigns", "Monthly newsletter"] },
      social: { summary: "Posts drafted for your channels and scheduled once you approve.", details: ["Content calendar", "Post drafts", "Approval before posting"] },
      accounting: { summary: "Clean books with income, expenses and simple reports.", details: ["Chart of accounts", "Expense categories", "Monthly profit report"] },
    },
    industryAddons: [
      ind("gb_custom_feature", "Custom feature", "Something specific to your business. Describe it and the Factory scopes and prices it before any work.", ["Scoped in your build brief", "Estimate before you approve", "Built into the same system"], 0, 8000, 300, 210),
    ],
    signals: [],
  },
  // -------------------------------------------------------------------------------------------------------------
  // Personal agentic services: tools for a person or a family, built by the same Factory.
  // -------------------------------------------------------------------------------------------------------------
  {
    code: "privacy_tools",
    track: "personal",
    agent: { name: "Janus", pronoun: "he", title: "Privacy specialist", bio: "Janus guards the doors to your digital life: he finds where your personal information is exposed, gets it removed, watches for breaches and scams, and makes every device in the house safer — without ever asking for your passwords.", skills: ["Data broker removal", "Breach alerts", "Scam call & text defense", "Device hardening", "Family safety"] },
    systems: ["privacy", "inbox"],
    goals: [o("peace_of_mind", "Peace of mind"), o("privacy", "Get my information offline"), o("no_scams", "Stop scam calls and texts"), o("safe_family", "Keep my family safe online"), o("organized", "Get my accounts organized")],
    name: "Privacy Tools",
    short: "Privacy",
    icon: "🛡️",
    industry_label: "Personal privacy",
    tagline: "Get your personal information offline and keep it that way.",
    color: "#1f2a44",
    accent: "#10b981",
    who: "Individuals, families, seniors, public figures and anyone tired of spam, scams and people-search sites",
    pains: [
      "Your address and phone number are on people-search sites",
      "Scam calls and texts every day",
      "You've been in data breaches and don't know what to change",
      "The same password on too many accounts",
      "Kids and parents online without guardrails",
      "Smart devices and cameras you never set up securely",
    ],
    focus: ["Data broker removal", "Breach monitoring", "Scam defense", "Accounts & passwords", "Devices & home network"],
    compliance: [
      "We never ask for, see or store your passwords; account changes are done by you, step by step.",
      "Removal requests are sent in your name only after you approve them.",
      "Your information is private to your account and deleted on request.",
    ],
    questions: [
      { key: "protect", label: "Who are we protecting?", type: "chips", options: [o("me", "Me"), o("spouse", "My spouse or partner"), o("kids", "My kids"), o("parents", "My parents"), o("household", "Everyone in the house")] },
      { key: "concerns", label: "What worries you most?", type: "chips", options: [o("brokers", "People-search & data broker sites"), o("breaches", "Data breaches & passwords"), o("scams", "Scam calls, texts and emails"), o("identity", "Identity theft"), o("kids_online", "Kids online"), o("devices", "Smart home & cameras"), o("social", "Social media exposure"), o("location", "Location tracking")] },
      { key: "devices", label: "Devices in the household", type: "chips", options: [o("iphone", "iPhone / iPad"), o("android", "Android"), o("windows", "Windows PC"), o("mac", "Mac"), o("smart_tv", "Smart TVs"), o("speakers", "Smart speakers"), o("cameras", "Home cameras / doorbell"), o("router", "Wi-Fi router")] },
      { key: "already", label: "What do you already use?", type: "chips", options: [o("password_manager", "A password manager"), o("two_factor", "Two-step sign-in"), o("credit_freeze", "Credit freeze"), o("vpn", "A VPN"), o("none", "None of these")] },
      { key: "exposure", label: "Anything specific we should know?", hint: "(optional)", type: "textarea", placeholder: "I'm a real estate agent, so my phone number is public; my mother keeps getting gift-card scam calls…" },
    ],
    portal: {
      clientNoun: "family member",
      scheduleNoun: "privacy check-up",
      requestTypes: [o("removal", "Remove my information from a site"), o("check_message", "Is this message a scam?"), o("account_help", "Help securing an account"), o("device_setup", "Set up a device safely"), ...COMMON_REQUESTS],
      features: [o("privacy_score", "Privacy score"), o("removal_tracker", "Removal tracker"), o("breach_alerts", "Breach alerts"), o("device_checklist", "Device checklist"), o("family_accounts", "Family members")],
      defaultRequests: ["removal", "check_message", "account_help", "question"],
      defaultFeatures: ["privacy_score", "removal_tracker", "breach_alerts", "device_checklist"],
    },
    scheduling: { label: "What would you book?", types: [o("checkup", "Privacy check-ups"), o("device_session", "Device setup sessions"), o("family_training", "Family safety training")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("pv_portal", "Privacy portal", "personal_portal", "Your privacy score, requests, alerts and family members in one private place.", ["Privacy score and to-do list", "Ask \"is this a scam?\" anytime", "Family members you invite"], 1),
      pb("pv_broker_removal", "Data broker scan & removal", "privacy_scan", "Finds your listings on people-search and data broker sites and sends removal requests you approve.", ["Scan of the major people-search sites", "Removal requests and follow-ups", "Re-scan every quarter"], 2),
      pb("pv_breach_watch", "Breach watch", "privacy_scan", "Alerts when your email or phone shows up in a new breach, with exactly what to change.", ["Breach alerts", "Step-by-step fixes", "Password and two-step sign-in checklist"], 3),
      pb("pv_device_hardening", "Device & home network check-up", "privacy_scan", "Plain-English checklists to lock down phones, computers, cameras and Wi-Fi.", ["Checklists per device", "Router and camera settings", "Kids' device controls"], 4),
    ],
    industryAddons: [
      ind("pv_scam_shield", "Scam call & text shield", "Screens suspicious calls and texts, explains scams in plain words and blocks repeat offenders.", ["Scam explanations", "Block lists", "Weekly scam report for the family"], 900, 2000, 300, 210, { agents: ["automation"] }),
      ind("pv_identity_guard", "Identity guard", "Credit freezes walked through, identity-theft alerts and a recovery plan if something happens.", ["Credit freeze helper", "Identity alerts", "Recovery checklist and letters"], 1500, 2500, 300, 220),
      ind("pv_kids_safety", "Kids online safety", "Age-appropriate settings, app reviews and a weekly summary for parents.", ["Setup per child and device", "App and game reviews", "Weekly parent summary"], 900, 2000, 200, 230),
      ind("pv_public_figure", "Public figure protection", "Extra monitoring for agents, officials and business owners whose contact details are public.", ["Home address removal priority", "Doxxing watch", "Social media exposure review"], 2900, 3000, 600, 240, { approval: true }),
    ],
    signals: ["privacy", "identity theft", "data broker", "scam"],
  },
  {
    code: "scheduling_tools",
    track: "personal",
    agent: { name: "Aurora", pronoun: "she", title: "Scheduling specialist", bio: "Aurora starts every day with you: one calendar for everything, a morning plan, reminders that actually arrive, and a booking link that ends the back-and-forth. She handles the family's schedule as easily as yours.", skills: ["One calendar for everything", "Morning plan", "Booking links", "Family schedules", "Reminders"] },
    systems: ["calendar", "inbox"],
    goals: [o("save_time", "Save time every week"), o("organized", "Stay organized"), o("less_stress", "Less stress"), o("family_sync", "Keep the family in sync"), o("no_missed", "Never miss an appointment")],
    name: "Scheduling Tools",
    short: "Scheduling",
    icon: "🗓️",
    industry_label: "Personal scheduling",
    tagline: "One calendar, a plan every morning, and no more back-and-forth.",
    color: "#7c2d12",
    accent: "#f59e0b",
    who: "Busy professionals, parents, caregivers, volunteers and side-business owners",
    pains: [
      "Work, family and personal plans in different calendars",
      "Booking a meeting takes six emails",
      "Kids' practices and carpools change every week",
      "Appointments forgotten until it's too late",
      "No time to plan the week",
      "Last-minute changes nobody hears about",
    ],
    focus: ["One shared calendar", "Daily and weekly planning", "Booking links", "Family coordination", "Reminders"],
    compliance: ["Calendars are connected with official sign-in, never your password.", "Aurora suggests changes; nothing is moved or sent without your approval unless you turn it on."],
    questions: [
      { key: "whose", label: "Whose schedule are we organizing?", type: "choice", options: [o("me", "Just me"), o("couple", "Me and my partner"), o("family", "The whole family"), o("team", "Me and a small team")] },
      { key: "calendars", label: "Calendars you use now", type: "chips", options: [o("google", "Google Calendar"), o("outlook", "Outlook / Microsoft 365"), o("apple", "Apple iCloud"), o("paper", "Paper planner"), o("school_work", "School or work portals")] },
      { key: "week", label: "What fills your week?", type: "chips", options: [o("meetings", "Work meetings"), o("kids", "Kids' activities"), o("appointments", "Appointments"), o("caregiving", "Caregiving"), o("volunteering", "Volunteering & church"), o("side_business", "A side business"), o("fitness", "Fitness & health")] },
      { key: "pain", label: "What goes wrong most?", type: "chips", options: [o("double_booked", "Double-booking"), o("forgetting", "Forgetting things"), o("back_and_forth", "Back-and-forth to book"), o("no_plan", "No time to plan"), o("changes", "Last-minute changes")] },
      { key: "style", label: "How would you like to plan?", type: "choice", options: [o("morning", "A morning brief"), o("weekly", "A Sunday weekly plan"), o("reminders", "Just reminders")] },
    ],
    portal: {
      clientNoun: "family member",
      scheduleNoun: "event",
      requestTypes: [o("add_event", "Add something to the calendar"), o("ride", "Ask for a ride"), o("change_plan", "Change a plan"), o("book_time", "Book time with me"), ...COMMON_REQUESTS],
      features: [o("family_calendar", "Shared family calendar"), o("todos", "Chores & to-dos"), o("carpool", "Carpool board"), o("booking_link", "Personal booking link"), o("weekly_plan", "Weekly plan")],
      defaultRequests: ["add_event", "change_plan", "book_time", "question"],
      defaultFeatures: ["family_calendar", "todos", "booking_link", "weekly_plan"],
    },
    scheduling: { label: "What do people book with you?", types: [o("meeting", "Meetings"), o("call", "Calls"), o("appointment", "Personal appointments"), o("family", "Family events")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("sc_portal", "Household hub", "personal_portal", "Your calendar, requests and to-dos in one place your family can use.", ["Requests from family members", "Shared to-dos", "Works on any phone"], 1),
      pb("sc_one_calendar", "One calendar", "personal_scheduler", "Every calendar merged into one view with conflict warnings.", ["Google, Outlook and iCloud", "Conflict warnings", "Color by person"], 2),
      pb("sc_booking_link", "Booking link", "personal_scheduler", "A link people use to book time with you within your rules.", ["Your hours and buffers", "Meeting types", "Automatic reminders"], 3),
      pb("sc_daily_plan", "Morning plan", "personal_scheduler", "A short plan each morning: today's schedule, priorities and what to prepare.", ["Morning email or text", "Weekly preview", "Reminders that reach you"], 4),
    ],
    industryAddons: [
      ind("sc_family_coordinator", "Family coordinator", "Practices, carpools and school events gathered from emails and portals, with who-drives-when.", ["Reads school and team emails you forward", "Carpool rotation", "Alerts when plans change"], 900, 2000, 400, 210, { agents: ["automation"] }),
      ind("sc_meeting_agent", "Meeting scheduler agent", "Handles the back-and-forth by email to find a time, books it and sends the invite.", ["Replies on your behalf after approval", "Respects your focus time", "Confirms and reminds"], 1500, 2500, 800, 220, { approval: true, agents: ["automation"] }),
      ind("sc_focus_planner", "Focus & habits planner", "Protects focus time and builds habits into your week.", ["Focus blocks", "Habit tracking", "Weekly review"], 700, 1500, 200, 230),
      ind("sc_travel_planner", "Trip planner", "Flights, hotels and plans from confirmation emails into one itinerary.", ["Itinerary from emails", "Check-in reminders", "Shared with family"], 700, 1500, 300, 240),
    ],
    signals: ["calendar", "scheduling", "appointments"],
  },
  {
    code: "elder_care",
    track: "personal",
    agent: { name: "Pia", pronoun: "she", title: "Family care specialist", bio: "Pia helps families care for the people who cared for them: one calendar for appointments and visits, medications on time, everyone in the family kept up to date, and records in one place when they're needed most.", skills: ["Care calendar", "Medication reminders", "Family updates", "Records & documents", "Daily check-ins"] },
    systems: ["care", "calendar", "inbox"],
    goals: [o("peace_of_mind", "Peace of mind"), o("family_informed", "Keep the family informed"), o("share_load", "Share the load fairly"), o("never_miss", "Never miss a medication or appointment"), o("records", "Records in one place")],
    name: "Elderly Family Care",
    short: "Family care",
    icon: "🤝",
    industry_label: "Elderly family care",
    tagline: "Care for Mom and Dad together, with everyone on the same page.",
    color: "#4c1d95",
    accent: "#ec4899",
    who: "Adult children, spouses and families caring for an aging parent or relative, nearby or long-distance",
    pains: [
      "One person carries all the caregiving",
      "Medication schedules on sticky notes",
      "Siblings out of the loop until something goes wrong",
      "Doctor visits, rides and refills to juggle",
      "Insurance, POA and records scattered across drawers",
      "Worry about Mom being alone all day",
    ],
    focus: ["Care calendar & visits", "Medications", "Family communication", "Records & documents", "Daily check-ins"],
    compliance: [
      "Pia is not a medical provider: anything urgent goes to 911 or the doctor, and she says so.",
      "Health information is treated with HIPAA-level care: encrypted, private, and shared only with family you invite.",
      "Each family member sees only what the care lead shares with them.",
    ],
    questions: [
      { key: "caringFor", label: "Who are you caring for?", type: "choice", options: [o("parent", "A parent"), o("both_parents", "Both parents"), o("spouse", "My spouse"), o("grandparent", "A grandparent"), o("other", "Another relative or friend")] },
      { key: "living", label: "Where do they live?", type: "choice", options: [o("alone", "At home, alone"), o("with_family", "With family"), o("assisted", "Assisted living"), o("nursing", "Nursing home"), o("moving", "Moving soon")] },
      { key: "needs", label: "What help do they need?", type: "chips", options: [o("medications", "Medications"), o("appointments", "Doctor appointments"), o("transportation", "Rides"), o("meals", "Meals"), o("bills", "Bills & mail"), o("checkins", "Daily check-ins"), o("memory", "Memory care"), o("home", "Home repairs & safety")] },
      { key: "careTeam", label: "Who helps today?", type: "chips", options: [o("siblings", "Siblings"), o("spouse", "Spouse"), o("paid", "Paid caregivers"), o("home_health", "Home health"), o("neighbors", "Neighbors"), o("church", "Church or community")] },
      { key: "distance", label: "How far away is the main caregiver?", type: "choice", options: [o("same_house", "Same house"), o("nearby", "Nearby"), o("long_distance", "Long distance")] },
      { key: "records", label: "Which records do you need in one place?", type: "chips", options: [o("med_list", "Medication list"), o("doctors", "Doctors & pharmacies"), o("insurance", "Insurance & Medicare"), o("legal", "POA & legal papers"), o("directive", "Advance directive"), o("contacts", "Emergency contacts")] },
    ],
    portal: {
      clientNoun: "family member",
      scheduleNoun: "visit",
      requestTypes: [o("cover_visit", "Cover a visit or shift"), o("ride", "Ride to an appointment"), o("med_question", "Medication question"), o("supplies", "Supplies or groceries"), o("update", "Ask for an update"), ...COMMON_REQUESTS],
      features: [o("care_calendar", "Care calendar"), o("med_list", "Medication list & reminders"), o("care_notes", "Care notes"), o("expenses", "Shared expenses"), o("vault", "Document vault"), o("emergency", "Emergency info card")],
      defaultRequests: ["cover_visit", "ride", "med_question", "update"],
      defaultFeatures: ["care_calendar", "med_list", "care_notes", "vault", "emergency"],
    },
    scheduling: { label: "What gets scheduled?", types: [o("doctor", "Doctor appointments"), o("visit", "Family visits"), o("caregiver", "Caregiver shifts"), o("therapy", "Therapy & rehab"), o("ride", "Rides")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("ec_portal", "Family care portal", "family_care_hub", "Everyone who helps sees the calendar, notes and requests — only what you share.", ["Invite siblings and caregivers", "Requests and updates", "Private by default"], 1),
      pb("ec_care_calendar", "Care calendar", "family_care_hub", "Appointments, visits, rides and shifts with reminders and who's covering.", ["Shift sign-up", "Ride assignments", "Reminders by text or email"], 2),
      pb("ec_medications", "Medication tracker", "family_care_hub", "The medication list, schedules, refills and reminders in one place.", ["Medication list for doctors", "Refill reminders", "Missed-dose alerts to family"], 3),
      pb("ec_records", "Records vault", "family_care_hub", "Insurance, Medicare, POA, directives and contacts stored securely and ready to share.", ["Encrypted documents", "Emergency info card", "Share with a doctor or hospital"], 4),
    ],
    industryAddons: [
      ind("ec_checkin_calls", "Daily check-in calls", "A friendly AI phone check-in each day; family is alerted if something seems wrong or there's no answer.", ["Daily call at a set time", "Medication reminder on the call", "Escalation to family"], 2900, 3000, 1200, 210, { approval: true, agents: ["automation"] }),
      ind("ec_bills_mail", "Bills & mail helper", "Bills, statements and important mail logged and flagged so nothing is missed or paid twice.", ["Bill calendar", "Scam mail warnings", "Shared with the bill-payer"], 1500, 2500, 400, 220, { agents: ["accounting"] }),
      ind("ec_caregiver_pay", "Caregiver scheduling & pay", "Schedule paid caregivers, track hours and split costs among siblings.", ["Hours and timesheets", "Cost split among family", "Year-end summary for taxes"], 1900, 3000, 300, 230, { agents: ["accounting"] }),
      ind("ec_benefits_finder", "Benefits finder", "Checks Medicare, Medicaid, VA and local programs your loved one may qualify for.", ["Benefit checklist", "Application reminders", "Local NC resources"], 900, 2000, 300, 240),
      ind("ec_family_updates", "Weekly family update", "A short weekly summary for the whole family: visits, health notes and what's needed.", ["Written from care notes", "Sent to everyone you choose", "Asks for volunteers"], 700, 1500, 300, 250, { agents: ["content"] }),
    ],
    signals: ["caregiver", "elder care", "aging parent", "senior care"],
  },
  {
    code: "news_tools",
    track: "personal",
    agent: { name: "Mercury", pronoun: "he", title: "News specialist", bio: "Mercury brings you the news that matters to you and only that: a daily briefing from sources you trust, alerts when a story you follow moves, and the bills in Raleigh and Washington that affect you — always with links, and opinion labeled as opinion.", skills: ["Daily briefing", "Topic alerts", "Bill tracking", "Balanced sources", "Audio briefings"] },
    systems: ["news", "inbox"],
    goals: [o("informed", "Stay informed in less time"), o("less_noise", "Less noise and doom-scrolling"), o("local", "Know what's happening locally"), o("balanced", "See every side"), o("act", "Know when to act or speak up")],
    name: "News Tools",
    short: "News",
    icon: "📰",
    industry_label: "Personal news",
    tagline: "Your news, your sources, in ten minutes a day.",
    color: "#0c4a6e",
    accent: "#ef4444",
    who: "Busy readers, voters, civic groups, investors and professionals who need to keep up without the noise",
    pains: [
      "An hour of scrolling to find the three stories that matter",
      "Local news is hard to find",
      "Bills that affect you pass before you hear about them",
      "Headlines that don't match the story",
      "Too many newsletters",
      "No time to compare viewpoints",
    ],
    focus: ["Daily briefing", "Topics & story tracking", "Local and state government", "Balanced sources", "Your format"],
    compliance: [
      "Every summary links to its source; opinion is labeled as opinion.",
      "Short summaries with links, respecting publishers' copyright and paywalls.",
      "Mercury never decides for you how to vote or what to think.",
    ],
    questions: [
      { key: "topics", label: "What do you want to follow?", type: "chips", options: [o("local", "Local news"), o("nc_politics", "NC politics & the General Assembly"), o("national", "National politics"), o("business", "Business & markets"), o("real_estate", "Real estate market"), o("tech_ai", "Technology & AI"), o("sports", "Sports"), o("faith", "Faith & community"), o("weather", "Weather & alerts")] },
      { key: "area", label: "Your town or county", type: "text", placeholder: "Wilmington / New Hanover County" },
      { key: "sources", label: "Sources you trust", hint: "(optional)", type: "textarea", placeholder: "WRAL, the Wilmington StarNews, AP, NC Newsline…" },
      { key: "format", label: "How should it reach you?", type: "choice", options: [o("email", "Morning email"), o("text", "Text alerts"), o("audio", "Audio briefing"), o("dashboard", "A web dashboard")] },
      { key: "frequency", label: "How often?", type: "choice", options: [o("daily", "Daily"), o("twice", "Morning and evening"), o("weekly", "Weekly"), o("breaking", "Only when it matters")] },
      { key: "balance", label: "How should we handle viewpoints?", type: "choice", options: [o("both_sides", "Show multiple viewpoints side by side"), o("facts", "Just the facts"), o("my_sources", "Only my trusted sources")] },
    ],
    portal: {
      clientNoun: "reader",
      scheduleNoun: "briefing",
      requestTypes: [o("add_topic", "Follow a new topic"), o("follow_story", "Follow a story"), o("explain", "Explain a story to me"), o("share", "Share with my group"), ...COMMON_REQUESTS],
      features: [o("saved", "Saved stories"), o("alerts", "Topic alerts"), o("bill_watch", "Bill watch"), o("history", "Reading history"), o("group", "Group briefing")],
      defaultRequests: ["add_topic", "follow_story", "explain", "question"],
      defaultFeatures: ["saved", "alerts", "history"],
    },
    scheduling: { label: "When should briefings arrive?", types: [o("morning", "Morning"), o("midday", "Midday"), o("evening", "Evening")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("nw_portal", "News dashboard", "personal_portal", "Your briefings, saved stories, topics and alerts in one place.", ["Topics you control", "Saved stories", "Ask about any story"], 1),
      pb("nw_briefing", "Daily briefing", "news_briefing", "The stories that matter to you, summarized with links, when you want them.", ["Email, text or web", "Sources linked", "Opinion labeled"], 2),
      pb("nw_topic_watch", "Topic & story alerts", "news_briefing", "Alerts when a topic or story you follow has news.", ["Follow stories", "Quiet hours", "Breaking-only mode"], 3),
    ],
    industryAddons: [
      ind("nw_bill_tracker", "Legislation tracker", "Follows bills in the NC General Assembly and Congress on your topics, with plain-English summaries and votes.", ["Bill status alerts", "How your legislators voted", "Committee and hearing dates"], 900, 2500, 500, 210, { agents: ["automation", "content"] }),
      ind("nw_audio_briefing", "Audio briefing", "Your briefing read aloud as a short private podcast.", ["5–10 minute episodes", "Any podcast app", "Daily or weekly"], 700, 1500, 600, 220, { agents: ["content"] }),
      ind("nw_compare_views", "Compare viewpoints", "Big stories shown from several outlets side by side, with what each emphasizes.", ["Side-by-side coverage", "Claims and sources", "Neutral summary"], 500, 1500, 400, 230),
      ind("nw_group_briefing", "Group briefing", "Publish a briefing to a group, club or newsletter list you run.", ["Email to your list", "Your intro and notes", "Approval before sending"], 1900, 3000, 800, 240, { approval: true, agents: ["content", "marketing"] }),
    ],
    signals: ["news", "newsletter", "briefing"],
  },
  {
    code: "email_management",
    track: "personal",
    agent: { name: "Iris", pronoun: "she", title: "Email specialist", bio: "Iris gets your inbox back under control: the important mail on top, the noise sorted or gone, replies drafted in your voice, and nothing that needs an answer forgotten. She signs in the official way and never sends without your say-so.", skills: ["Inbox triage", "Daily digest", "Reply drafts", "Unsubscribe cleanup", "Follow-up reminders"] },
    systems: ["inbox", "calendar"],
    goals: [o("save_time", "Save time every day"), o("inbox_zero", "A manageable inbox"), o("never_miss", "Never miss what matters"), o("faster_replies", "Reply faster"), o("less_stress", "Less stress")],
    name: "Email Management",
    short: "Email",
    icon: "📧",
    industry_label: "Personal email management",
    tagline: "The mail that matters on top. Everything else handled.",
    color: "#134e4a",
    accent: "#6366f1",
    who: "Professionals, agents, owners and families drowning in email across several accounts",
    pains: [
      "Hundreds of emails a day across several accounts",
      "Important messages buried under promotions",
      "Replies you meant to send days ago",
      "Newsletters you never signed up for",
      "Receipts and bills impossible to find at tax time",
      "Scam emails that look real",
    ],
    focus: ["Triage & labels", "Daily digest", "Reply drafting", "Cleanup & unsubscribe", "Follow-ups"],
    compliance: [
      "Iris connects through Google or Microsoft's official sign-in — never your password — and you can disconnect anytime.",
      "Nothing is sent or deleted without your approval unless you turn on a rule for it.",
      "Your email is processed for your account only and is never used to train AI models.",
    ],
    questions: [
      { key: "accounts", label: "Which email accounts?", type: "chips", options: [o("gmail", "Gmail"), o("outlook", "Outlook / Microsoft 365"), o("icloud", "iCloud"), o("yahoo", "Yahoo"), o("work", "Work email"), o("domain", "My business domain")] },
      { key: "volume", label: "Emails a day", type: "choice", options: [o("under_50", "Under 50"), o("50_150", "50–150"), o("150_400", "150–400"), o("400_plus", "400+")] },
      { key: "clutter", label: "What clutters it?", type: "chips", options: [o("newsletters", "Newsletters"), o("promotions", "Promotions"), o("notifications", "App notifications"), o("cold_sales", "Cold sales pitches"), o("receipts", "Receipts"), o("school", "School & kids"), o("scams", "Scams & phishing")] },
      { key: "matters", label: "What matters most?", type: "chips", options: [o("family", "Family"), o("clients", "Clients & customers"), o("bills", "Bills & accounts"), o("appointments", "Appointments"), o("team", "My team")] },
      { key: "help", label: "What should Iris do?", type: "chips", options: [o("sort", "Sort & label"), o("drafts", "Draft replies"), o("unsubscribe", "Unsubscribe"), o("digest", "Daily digest"), o("follow_up", "Follow-up reminders"), o("attachments", "Find attachments & receipts")] },
      { key: "autonomy", label: "How hands-on should she be?", type: "choice", options: [o("suggest", "Suggest only"), o("drafts", "Draft for my approval"), o("routine", "Handle routine items, ask about the rest")] },
    ],
    portal: {
      clientNoun: "user",
      scheduleNoun: "digest",
      requestTypes: [o("find", "Find an email or attachment"), o("draft", "Draft a reply"), o("rule", "Add a rule"), o("unsubscribe", "Unsubscribe me"), ...COMMON_REQUESTS],
      features: [o("digest", "Daily digest"), o("waiting", "Waiting-for-reply list"), o("rules", "My rules"), o("receipts", "Receipts & bills"), o("vip", "VIP senders")],
      defaultRequests: ["find", "draft", "rule", "question"],
      defaultFeatures: ["digest", "waiting", "rules", "vip"],
    },
    scheduling: { label: "When should Iris check in?", types: [o("morning", "Morning digest"), o("afternoon", "Afternoon digest"), o("weekly", "Weekly cleanup report")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("em_portal", "Email dashboard", "personal_portal", "Your digest, rules, VIPs and waiting-for-reply list in one place.", ["Daily digest", "Rules you control", "Ask Iris to find anything"], 1),
      pb("em_triage", "Inbox triage", "inbox_manager", "Important mail on top; newsletters, promotions and notifications sorted automatically.", ["Labels and folders", "VIP senders", "Scam warnings"], 2),
      pb("em_digest", "Daily digest", "inbox_manager", "One summary of what needs you today and what can wait.", ["Needs a reply", "Bills and deadlines", "Everything else in one line"], 3),
      pb("em_cleanup", "Unsubscribe & cleanup", "inbox_manager", "Finds the senders you never read and unsubscribes with your OK.", ["Sender report", "One-tap unsubscribe", "Archive old clutter"], 4),
    ],
    industryAddons: [
      ind("em_reply_agent", "Reply drafting agent", "Drafts replies in your voice for the mail that needs one, ready to approve and send.", ["Learns your tone", "Templates for common questions", "Approval before sending"], 1900, 2500, 1200, 210, { approval: true, agents: ["content", "automation"] }),
      ind("em_follow_up", "Follow-up tracker", "Tracks emails waiting on a reply and nudges you or them.", ["Waiting-for list", "Gentle follow-up drafts", "Due-date reminders"], 700, 1500, 300, 220),
      ind("em_receipts", "Receipts & bills organizer", "Receipts and bills pulled into a spreadsheet or your accounting, ready for tax time.", ["Monthly receipts report", "Bill due dates", "Export to spreadsheet or QuickBooks"], 900, 2000, 400, 230, { agents: ["accounting"] }),
      ind("em_shared_inbox", "Shared family or team inbox", "One inbox for the household or a small team, with who's-handling-what.", ["Assign emails", "Shared notes", "No duplicate replies"], 1500, 3000, 500, 240),
    ],
    signals: ["email", "inbox"],
  },
  {
    code: "travel_agent",
    track: "personal",
    agent: { name: "Marco", pronoun: "he", title: "Travel specialist", bio: "Marco plans trips the way a great travel agent would: he learns how you like to travel, finds flights and stays that fit your budget, builds the day-by-day itinerary, watches prices and keeps everyone on the trip in the loop. He books only with your approval, and he's there when a flight changes.", skills: ["Trip planning", "Flight & hotel search", "Price watch", "Itineraries", "Travel alerts"] },
    systems: ["travel", "calendar", "inbox"],
    goals: [o("save_money", "Spend less on travel"), o("save_time", "Less time planning"), o("better_trips", "Better trips"), o("no_surprises", "No surprises on the road"), o("group", "Easier group and family trips")],
    name: "Travel Agent",
    short: "Travel",
    icon: "✈️",
    industry_label: "Personal travel",
    tagline: "Trips planned, prices watched, every detail in one place.",
    color: "#075985",
    accent: "#f59e0b",
    who: "Families, retirees, frequent travelers, groups and anyone who'd rather travel than plan",
    pains: [
      "Hours comparing flights and hotels across a dozen sites",
      "Prices that drop right after you book",
      "Confirmations scattered across email",
      "Group trips where nobody knows the plan",
      "Delays and cancellations with no help",
      "Points and miles you never use",
    ],
    focus: ["Trip planning", "Flights & stays", "Price watch", "Itinerary", "On-the-road help"],
    compliance: [
      "Marco never books, pays or changes a reservation without your approval.",
      "Card numbers are entered only on the airline, hotel or booking site's own checkout — never stored by us.",
      "Prices and availability are checked live; fare rules and cancellation terms are shown before you book.",
    ],
    questions: [
      { key: "trips", label: "What kind of travel?", type: "chips", options: [o("family", "Family vacations"), o("beach", "Beach & lake"), o("cruise", "Cruises"), o("international", "International"), o("business", "Business travel"), o("weekend", "Weekend getaways"), o("group", "Group trips & reunions"), o("sports", "Sports & events")] },
      { key: "home_airport", label: "Home airport(s)", type: "text", placeholder: "ILM, RDU, CLT" },
      { key: "how_often", label: "How often do you travel?", type: "choice", options: [o("1_2", "1–2 trips a year"), o("3_6", "3–6 trips a year"), o("monthly", "About monthly"), o("weekly", "Most weeks")] },
      { key: "style", label: "Your travel style", type: "choice", options: [o("budget", "Best price"), o("value", "Best value"), o("comfort", "Comfort first"), o("luxury", "Luxury")] },
      { key: "loyalty", label: "Loyalty programs", hint: "(optional)", type: "textarea", placeholder: "American AAdvantage, Marriott Bonvoy, Chase Sapphire points…" },
      { key: "help", label: "What should Marco do?", type: "chips", options: [o("plan", "Plan whole trips"), o("search", "Find flights & stays"), o("price_watch", "Watch prices"), o("itinerary", "Build itineraries"), o("points", "Use my points"), o("disruptions", "Help with delays & cancellations")] },
    ],
    portal: {
      clientNoun: "traveler",
      scheduleNoun: "trip",
      requestTypes: [o("plan_trip", "Plan a trip"), o("find_flight", "Find a flight"), o("find_stay", "Find a place to stay"), o("change", "Change a booking"), ...COMMON_REQUESTS],
      features: [o("itineraries", "Trip itineraries"), o("price_alerts", "Price alerts"), o("documents", "Passports & documents"), o("points", "Points & miles"), o("shared", "Shared with travelers")],
      defaultRequests: ["plan_trip", "find_flight", "find_stay", "question"],
      defaultFeatures: ["itineraries", "price_alerts", "documents"],
    },
    scheduling: { label: "When should Marco check in?", types: [o("before_trip", "A week before each trip"), o("day_before", "The day before"), o("price_drops", "Whenever prices drop")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("tr_portal", "Trip hub", "personal_portal", "Every trip, confirmation and document in one place, shared with whoever's going.", ["Upcoming and past trips", "Documents and confirmations", "Ask Marco anything"], 1),
      pb("tr_planner", "Trip planner", "trip_planner", "Tell Marco where and when; get options for flights, stays and a day-by-day plan.", ["Options that fit your budget", "Day-by-day itinerary", "Approve before booking"], 2),
      pb("tr_price_watch", "Price watch", "trip_planner", "Watches fares and rates for trips you're planning or already booked.", ["Fare drop alerts", "Rebook-and-save tips", "Best time to book"], 3),
      pb("tr_itinerary", "Itinerary from email", "trip_planner", "Confirmations pulled from your inbox into one itinerary with reminders.", ["Flights, hotels, cars and tickets", "Check-in reminders", "Calendar sync"], 4),
    ],
    industryAddons: [
      ind("tr_disruption_help", "Delay & cancellation help", "When a flight changes, Marco finds the rebooking options and drafts compensation claims.", ["Live flight alerts", "Rebooking options", "Refund and compensation claims"], 900, 2000, 600, 210, { agents: ["automation"] }),
      ind("tr_points_optimizer", "Points & miles optimizer", "Finds the best use of your points and miles and when to pay cash instead.", ["Balances in one place", "Award availability search", "Expiration alerts"], 900, 2000, 500, 220),
      ind("tr_group_trips", "Group trip coordinator", "Polls, budgets, shared itineraries and who-owes-what for reunions, teams and family trips.", ["Date and destination polls", "Cost split", "Shared itinerary"], 1500, 2500, 500, 230),
      ind("tr_concierge", "Booking concierge", "Marco books flights, stays, cars and tickets for you once you approve each one.", ["Books on your approval", "Seat and room preferences", "Special requests handled"], 2900, 3000, 1200, 240, { approval: true, agents: ["automation"] }),
    ],
    signals: ["travel", "vacation", "trip", "flight"],
  },
  {
    code: "stock_agent",
    track: "personal",
    agent: { name: "Fortuna", pronoun: "she", title: "Stock research specialist", bio: "Fortuna keeps an eye on the market for you: your watchlist and portfolio in one view, plain-English research on any company, alerts when something you own moves or reports, and a weekly recap. She explains and informs — she isn't a financial advisor, and she never trades for you.", skills: ["Watchlists & alerts", "Company research", "Earnings recaps", "Portfolio view", "Plain-English explanations"] },
    systems: ["investing", "news"],
    goals: [o("informed", "Understand what I own"), o("save_time", "Less time following the market"), o("alerts", "Know when something moves"), o("learn", "Learn to invest better"), o("organized", "All my accounts in one view")],
    name: "Stock Agent",
    short: "Stocks",
    icon: "📈",
    industry_label: "Personal investing research",
    tagline: "Your watchlist, your portfolio and the news that moves them — explained.",
    color: "#14532d",
    accent: "#22c55e",
    who: "Self-directed investors, retirees watching their accounts, investment clubs and anyone learning the market",
    pains: [
      "Accounts at several brokerages and no single view",
      "Earnings and news you hear about after the stock moves",
      "Research reports full of jargon",
      "Too many apps, alerts and opinions",
      "No idea how your portfolio is really allocated",
      "Dividends and tax lots hard to track",
    ],
    focus: ["Watchlists & alerts", "Company research", "Portfolio overview", "Earnings & news", "Learning"],
    compliance: [
      "Fortuna provides research and education, not personalized investment advice; she never tells you to buy or sell.",
      "She never places trades. Brokerage connections are read-only, through the brokerage's official sign-in.",
      "Data and prices come from named sources and may be delayed; every figure shows its source and time.",
    ],
    questions: [
      { key: "invest_in", label: "What do you invest in?", type: "chips", options: [o("stocks", "Individual stocks"), o("etfs", "ETFs & index funds"), o("mutual_funds", "Mutual funds"), o("dividends", "Dividend stocks"), o("bonds", "Bonds & treasuries"), o("options", "Options"), o("crypto", "Crypto")] },
      { key: "accounts", label: "Where are your accounts?", type: "chips", options: [o("fidelity", "Fidelity"), o("schwab", "Schwab"), o("vanguard", "Vanguard"), o("robinhood", "Robinhood"), o("etrade", "E*TRADE / Morgan Stanley"), o("401k", "401(k) / work plan"), o("other", "Other")] },
      { key: "experience", label: "Your experience", type: "choice", options: [o("new", "Just starting"), o("some", "A few years"), o("experienced", "Experienced"), o("club", "Investment club")] },
      { key: "watchlist", label: "Tickers or companies to watch", hint: "(optional)", type: "textarea", placeholder: "AAPL, MSFT, Duke Energy, VTI…" },
      { key: "help", label: "What should Fortuna do?", type: "chips", options: [o("alerts", "Price & news alerts"), o("earnings", "Earnings recaps"), o("research", "Research companies"), o("portfolio", "Portfolio overview"), o("dividends", "Track dividends"), o("explain", "Explain the market")] },
      { key: "format", label: "How should updates reach you?", type: "choice", options: [o("email", "Email"), o("text", "Text alerts"), o("dashboard", "Dashboard only"), o("audio", "Audio recap")] },
    ],
    portal: {
      clientNoun: "investor",
      scheduleNoun: "recap",
      requestTypes: [o("research", "Research a company"), o("add_watch", "Add to my watchlist"), o("explain", "Explain a move"), o("compare", "Compare two investments"), ...COMMON_REQUESTS],
      features: [o("watchlist", "Watchlist"), o("portfolio", "Portfolio view"), o("alerts", "Price & news alerts"), o("earnings", "Earnings calendar"), o("dividends", "Dividend tracker")],
      defaultRequests: ["research", "add_watch", "explain", "question"],
      defaultFeatures: ["watchlist", "alerts", "earnings"],
    },
    scheduling: { label: "When do you want recaps?", types: [o("pre_market", "Before the open"), o("close", "After the close"), o("weekly", "Weekly recap")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("st_portal", "Investor dashboard", "personal_portal", "Your watchlist, holdings, alerts and research in one private place.", ["Watchlist and holdings", "Saved research", "Ask Fortuna anything"], 1),
      pb("st_watchlist", "Watchlist & alerts", "market_watch", "Price, volume and news alerts on the companies you follow.", ["Price and percent-move alerts", "News on your tickers", "Quiet hours"], 2),
      pb("st_research", "Company research", "market_watch", "Plain-English research on any company: what it does, how it earns, risks and recent news.", ["One-page company briefs", "Sources linked", "Compare companies"], 3),
      pb("st_recap", "Market recap", "market_watch", "A short daily or weekly recap of the market and your stocks.", ["What moved and why", "Upcoming earnings", "Email, text or audio"], 4),
    ],
    industryAddons: [
      ind("st_portfolio_sync", "Portfolio sync", "Read-only connection to your brokerage accounts for one combined view of holdings and allocation.", ["All accounts in one view", "Allocation and concentration", "Read-only — no trading"], 900, 2500, 400, 210, { agents: ["developer", "automation"] }),
      ind("st_earnings_agent", "Earnings call agent", "Summarizes earnings reports and calls for the companies you own, the same day.", ["Key numbers vs. expectations", "What management said", "Questions to consider"], 900, 2000, 800, 220, { agents: ["content"] }),
      ind("st_dividends_taxes", "Dividends & tax lots", "Tracks dividends, cost basis and realized gains, ready for your tax preparer.", ["Dividend calendar", "Cost basis by lot", "Year-end export"], 900, 2000, 300, 230, { agents: ["accounting"] }),
      ind("st_club_briefing", "Investment club briefing", "A shared watchlist and meeting briefing for your investment club.", ["Shared watchlist", "Meeting packet", "Member votes log"], 1900, 3000, 600, 240, { agents: ["content"] }),
    ],
    signals: ["stocks", "investing", "portfolio", "dividends"],
  },
  {
    code: "shopping_agent",
    track: "personal",
    agent: { name: "Copia", pronoun: "she", title: "Shopping specialist", bio: "Copia shops smarter for you: she compares prices across stores, watches for deals on the things on your list, checks reviews for the real story, tracks orders and returns, and keeps the household stocked. She never buys without your OK.", skills: ["Price comparison", "Deal alerts", "Review summaries", "Order & return tracking", "Household restocking"] },
    systems: ["shopping", "inbox"],
    goals: [o("save_money", "Save money"), o("save_time", "Less time shopping"), o("better_buys", "Buy better products"), o("organized", "Orders and returns organized"), o("stocked", "Never run out of essentials")],
    name: "Shopping Agent",
    short: "Shopping",
    icon: "🛒",
    industry_label: "Personal shopping",
    tagline: "The best price, the right product, and every order and return tracked.",
    color: "#7c2d12",
    accent: "#f97316",
    who: "Busy families, deal hunters, caregivers shopping for others and anyone tired of comparing tabs",
    pains: [
      "Twenty tabs open to compare one purchase",
      "Prices that drop the week after you buy",
      "Fake or confusing reviews",
      "Return windows that quietly close",
      "Running out of the basics at the worst time",
      "Subscriptions and auto-ships you forgot about",
    ],
    focus: ["Price comparison", "Deals & price drops", "Honest reviews", "Orders & returns", "Household essentials"],
    compliance: [
      "Copia never buys anything without your approval; payment happens only on the store's own checkout.",
      "Recommendations aren't paid placements; if a link earns a referral fee, it's labeled.",
      "Order emails are read only through official email sign-in, for tracking you've turned on.",
    ],
    questions: [
      { key: "shop_for", label: "What do you shop for most?", type: "chips", options: [o("groceries", "Groceries"), o("household", "Household essentials"), o("electronics", "Electronics"), o("clothing", "Clothing"), o("kids", "Kids & baby"), o("home", "Home & furniture"), o("gifts", "Gifts"), o("pets", "Pet supplies")] },
      { key: "stores", label: "Where do you shop?", type: "chips", options: [o("amazon", "Amazon"), o("walmart", "Walmart"), o("target", "Target"), o("costco", "Costco / Sam's"), o("lowes_hd", "Lowe's / Home Depot"), o("local", "Local stores"), o("grocery", "Harris Teeter / Food Lion / Publix")] },
      { key: "priority", label: "What matters most?", type: "choice", options: [o("price", "Lowest price"), o("quality", "Quality that lasts"), o("speed", "Fast delivery"), o("local", "Buy local")] },
      { key: "list", label: "Anything you're shopping for now?", hint: "(optional)", type: "textarea", placeholder: "A new laptop under $900, a crib mattress, a gift for Mom…" },
      { key: "help", label: "What should Copia do?", type: "chips", options: [o("compare", "Compare prices"), o("deals", "Watch for deals"), o("reviews", "Summarize reviews"), o("orders", "Track orders & returns"), o("restock", "Restock essentials"), o("gifts", "Gift ideas & reminders"), o("subscriptions", "Manage subscriptions")] },
      { key: "budget", label: "Monthly shopping budget", hint: "(optional)", type: "text", placeholder: "$800" },
    ],
    portal: {
      clientNoun: "shopper",
      scheduleNoun: "delivery",
      requestTypes: [o("find", "Find the best price"), o("compare", "Compare products"), o("watch", "Watch for a deal"), o("return", "Help with a return"), ...COMMON_REQUESTS],
      features: [o("lists", "Shopping lists"), o("deals", "Deal alerts"), o("orders", "Orders & deliveries"), o("returns", "Return deadlines"), o("gifts", "Gift calendar")],
      defaultRequests: ["find", "compare", "watch", "question"],
      defaultFeatures: ["lists", "deals", "orders", "returns"],
    },
    scheduling: { label: "When should Copia check in?", types: [o("weekly_deals", "Weekly deals on my list"), o("restock", "When essentials run low"), o("before_events", "Before birthdays & holidays")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("sh_portal", "Shopping hub", "personal_portal", "Your lists, deals, orders and returns in one place the household can use.", ["Shared lists", "Orders and deliveries", "Ask Copia anything"], 1),
      pb("sh_compare", "Price comparison", "shopping_assistant", "The same product compared across stores, with shipping and pickup.", ["Major retailers and local stores", "Total price with shipping", "Price history"], 2),
      pb("sh_deal_watch", "Deal & price-drop alerts", "shopping_assistant", "Alerts when something on your list goes on sale or drops in price.", ["Target prices", "Price-adjustment reminders", "Coupon finder"], 3),
      pb("sh_orders", "Orders & returns tracker", "shopping_assistant", "Orders from your inbox tracked to the door, with return deadlines before they pass.", ["Delivery tracking", "Return window reminders", "Refund follow-up"], 4),
    ],
    industryAddons: [
      ind("sh_review_check", "Review checker", "Summarizes real reviews, flags suspicious ones and lists the common complaints.", ["Pros and cons in plain words", "Fake-review warnings", "Reliability and recall checks"], 500, 1500, 400, 210, { agents: ["content"] }),
      ind("sh_restock", "Household restock agent", "Learns what you use and builds a restock list before you run out, ready to approve.", ["Usage-based reminders", "Best store for each item", "One-tap approve"], 900, 2000, 400, 220, { agents: ["automation"] }),
      ind("sh_gifts", "Gift planner", "Birthdays and holidays on a calendar with gift ideas in your budget, ahead of time.", ["Gift calendar", "Ideas by person and budget", "Order-by reminders"], 700, 1500, 300, 230),
      ind("sh_subscriptions", "Subscription manager", "Finds subscriptions and auto-ships, shows what they cost and helps you cancel what you don't use.", ["Subscription list from email", "Renewal reminders", "Cancel help"], 700, 1500, 300, 240, { agents: ["accounting"] }),
    ],
    signals: ["shopping", "deals", "coupons"],
  },
  {
    code: "legal_agent",
    track: "personal",
    agent: { name: "Justitia", pronoun: "she", title: "Legal information specialist", bio: "Justitia helps you handle the legal side of life with less worry: she keeps your leases, contracts, notices and estate papers in one place, explains them in plain English, tracks every deadline and court date, and helps you find and prepare for the right lawyer. She isn't a lawyer and doesn't give legal advice — she makes sure you never walk in unprepared.", skills: ["Plain-English document explainer", "Deadline & court-date tracking", "Document vault", "Find the right lawyer", "Prepare questions for your attorney"] },
    systems: ["legal", "calendar", "inbox"],
    goals: [o("understand", "Understand what I'm signing"), o("deadlines", "Never miss a legal deadline"), o("organized", "All my legal papers in one place"), o("right_lawyer", "Find the right lawyer"), o("save_money", "Spend less on legal help")],
    name: "Legal Agent",
    short: "Legal",
    icon: "⚖️",
    industry_label: "Personal legal information",
    tagline: "Your legal papers explained, your deadlines tracked, and the right lawyer when you need one.",
    color: "#3b2f63",
    accent: "#c9a227",
    who: "Renters, landlords, families planning their estates, people facing small claims or a court date, and anyone signing something they don't fully understand",
    pains: [
      "Contracts and leases full of language you don't understand",
      "A court date or response deadline you're afraid to miss",
      "Wills, powers of attorney and deeds scattered in drawers",
      "Not knowing whether you even need a lawyer",
      "Paying a lawyer to organize papers instead of to advise you",
      "Notices from landlords, creditors or the court that cause panic",
    ],
    focus: ["Plain-English explanations", "Deadlines & court dates", "Document vault", "Lawyer matching", "Preparing for your attorney"],
    compliance: [
      "Justitia gives legal information, not legal advice. She is not a lawyer, no attorney-client relationship is created, and she never tells you what you should do in your case.",
      "For anything that needs advice or representation she points you to a licensed North Carolina attorney, NC Legal Aid or the NC State Bar's lawyer referral service; any referral fee is disclosed.",
      "Nothing is filed, signed, sent or shared without your approval; urgent matters (an arrest, eviction or a court date within days) go straight to a lawyer.",
      "Your documents are encrypted, private to your account and never used to train AI models.",
    ],
    questions: [
      { key: "matters", label: "What's going on?", type: "chips", options: [o("contract", "A contract to sign"), o("lease", "A lease or landlord-tenant issue"), o("small_claims", "Small claims or a money dispute"), o("estate", "Wills, POA & estate planning"), o("family", "Family or divorce"), o("traffic", "Traffic ticket"), o("debt", "Debt or collections"), o("real_estate", "Buying or selling property"), o("business", "Starting a business"), o("employment", "A work issue")] },
      { key: "urgency", label: "How soon?", type: "choice", options: [o("court_soon", "I have a court date or deadline within 30 days"), o("notice", "I just received a notice"), o("planning", "Planning ahead"), o("organizing", "Just getting organized")] },
      { key: "county", label: "Your county", type: "text", placeholder: "Brunswick County, NC" },
      { key: "lawyer", label: "Do you have a lawyer?", type: "choice", options: [o("yes", "Yes, I have one"), o("looking", "I'm looking for one"), o("not_sure", "Not sure I need one"), o("no", "No, and I'd rather not")] },
      { key: "help", label: "What should Justitia do?", type: "chips", options: [o("explain", "Explain documents"), o("deadlines", "Track deadlines & court dates"), o("organize", "Organize my papers"), o("find_lawyer", "Help me find a lawyer"), o("prepare", "Prepare questions for a lawyer"), o("letters", "Draft letters for my review")] },
      { key: "documents", label: "Anything you're dealing with now?", hint: "(optional — no account numbers please)", type: "textarea", placeholder: "A new apartment lease to review, a letter from a collection agency, Mom's will…" },
    ],
    portal: {
      clientNoun: "user",
      scheduleNoun: "deadline",
      requestTypes: [o("explain_doc", "Explain a document"), o("add_deadline", "Track a deadline or court date"), o("find_lawyer", "Find a lawyer"), o("prepare", "Prepare for a lawyer meeting"), ...COMMON_REQUESTS],
      features: [o("vault", "Document vault"), o("deadlines", "Deadlines & court dates"), o("summaries", "Plain-English summaries"), o("lawyers", "My lawyers & contacts"), o("questions", "Questions for my attorney")],
      defaultRequests: ["explain_doc", "add_deadline", "find_lawyer", "question"],
      defaultFeatures: ["vault", "deadlines", "summaries"],
    },
    scheduling: { label: "When should Justitia remind you?", types: [o("two_weeks", "Two weeks before a deadline"), o("week", "A week before"), o("day_before", "The day before")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("lg_portal", "Legal dashboard", "personal_portal", "Your documents, deadlines, lawyers and questions in one private place.", ["Upcoming deadlines first", "Ask Justitia about any document", "Share a folder with your lawyer"], 1),
      pb("lg_vault", "Document vault & explainer", "legal_organizer", "Upload leases, contracts, notices and estate papers; get a plain-English summary of each.", ["Encrypted storage", "What it says, in plain English", "Terms and dates highlighted"], 2),
      pb("lg_deadlines", "Deadline & court-date tracker", "legal_organizer", "Every response deadline, court date, renewal and notice period on your calendar with reminders.", ["Dates pulled from your documents", "Reminders by email or text", "Calendar sync"], 3),
      pb("lg_lawyer_finder", "Find the right lawyer", "legal_organizer", "Explains what kind of lawyer you need and points you to licensed NC attorneys, Legal Aid and the State Bar referral service.", ["The right practice area", "Free and low-cost options", "A one-page summary to bring"], 4),
    ],
    industryAddons: [
      ind("lg_contract_explainer", "Contract & lease explainer", "A clause-by-clause plain-English walkthrough that flags unusual terms and lists questions to ask before you sign.", ["Clause-by-clause summary", "Unusual terms flagged", "Questions for your lawyer"], 1500, 2000, 600, 210, { agents: ["content"] }),
      ind("lg_small_claims", "Small claims prep kit", "Organizes your evidence, timeline and costs for NC small claims (magistrate) court, with the filing checklist.", ["Timeline and evidence binder", "Filing and service checklist", "What to expect at the hearing"], 1900, 2500, 500, 220),
      ind("lg_estate_organizer", "Estate planning organizer", "Gathers what an estate attorney needs — assets, beneficiaries, wishes, POA and health care directives — and builds a family emergency binder.", ["Attorney-ready checklist", "Family emergency binder", "Annual review reminder"], 1500, 2500, 400, 230),
      ind("lg_letters", "Letter drafts for your review", "Drafts dispute, demand and response letters from your facts for you (or your lawyer) to review before sending.", ["Drafts from your facts", "Suggests attorney review", "Sent only by you"], 1900, 2500, 800, 240, { approval: true, agents: ["content"] }),
    ],
    signals: ["legal", "lawyer", "lease", "contract", "court"],
  },
  {
    code: "security_agent",
    track: "personal",
    agent: { name: "Custos", pronoun: "he", title: "Home security specialist", bio: "Custos watches over your home and family: one feed for every camera, doorbell and alarm with the false alarms filtered out, a record of who has a key or code, an away mode for vacations, and the account security that keeps intruders out of your logins too. He never unlocks or disarms anything without you, and he's no substitute for 911.", skills: ["Camera & alarm alert triage", "Codes & keys manager", "Security check-ups", "Away & vacation mode", "Account security"] },
    systems: ["security", "inbox"],
    goals: [o("peace_of_mind", "Peace of mind"), o("fewer_false", "Fewer false alarms"), o("know_who", "Know who comes and goes"), o("away", "Feel safe when I'm away"), o("accounts", "Keep my accounts safe too")],
    name: "Security Agent",
    short: "Security",
    icon: "🔐",
    industry_label: "Home & family security",
    tagline: "Every camera, lock and alarm watched — and only the alerts that matter.",
    color: "#111827",
    accent: "#dc2626",
    who: "Homeowners, renters, families, seniors living alone, landlords and anyone with cameras they never check",
    pains: [
      "Cameras from three brands in three different apps",
      "So many motion alerts you've stopped looking",
      "No idea who still has a key or door code",
      "Worrying about the house while you're away",
      "Default passwords on cameras and routers",
      "An email or bank account hacked and no plan",
    ],
    focus: ["Alert triage", "Locks, codes & keys", "Cameras & alarms", "Away mode", "Account security"],
    compliance: [
      "Custos never unlocks a door, opens a garage or disarms an alarm without your confirmation each time.",
      "Footage stays in your own camera accounts; Custos connects through each brand's official sign-in and never stores passwords.",
      "Not a replacement for 911 or a monitored alarm service — emergencies go to 911.",
      "Cameras and recording follow NC law: no audio recording without consent and no views into neighbors' private areas.",
    ],
    questions: [
      { key: "devices", label: "What do you have now?", type: "chips", options: [o("ring", "Ring"), o("nest", "Google Nest"), o("arlo", "Arlo"), o("simplisafe", "SimpliSafe"), o("adt", "ADT or another monitored alarm"), o("smart_locks", "Smart locks"), o("wyze", "Wyze / Eufy / Blink"), o("nothing", "Nothing yet")] },
      { key: "home", label: "Your home", type: "choice", options: [o("house", "House"), o("apartment", "Apartment or condo"), o("multiple", "More than one property"), o("rental", "A rental I own")] },
      { key: "who", label: "Who should Custos look out for?", type: "chips", options: [o("me", "Me"), o("family", "My family"), o("kids", "Kids home alone after school"), o("parent", "A parent living alone"), o("pets", "Pets")] },
      { key: "worries", label: "What worries you most?", type: "chips", options: [o("break_in", "Break-ins"), o("packages", "Package theft"), o("false_alarms", "False alarms"), o("away", "The house while I travel"), o("hacked", "Hacked accounts"), o("strangers", "Strangers at the door")] },
      { key: "help", label: "What should Custos do?", type: "chips", options: [o("alerts", "Filter and explain alerts"), o("codes", "Manage codes & keys"), o("checkup", "Security check-up"), o("away_mode", "Away mode"), o("accounts", "Lock down my accounts"), o("family_checkin", "Family arrival alerts")] },
    ],
    portal: {
      clientNoun: "user",
      scheduleNoun: "check-up",
      requestTypes: [o("guest_code", "Make a temporary door code"), o("review_alert", "Review an alert"), o("checkup", "Run a security check-up"), o("away", "Turn on away mode"), ...COMMON_REQUESTS],
      features: [o("alerts", "Alert feed"), o("codes", "Codes & keys"), o("devices", "Devices & health"), o("away", "Away mode"), o("accounts", "Account security")],
      defaultRequests: ["guest_code", "review_alert", "checkup", "question"],
      defaultFeatures: ["alerts", "codes", "devices"],
    },
    scheduling: { label: "When should Custos check in?", types: [o("daily", "Daily summary"), o("weekly", "Weekly report"), o("monthly", "Monthly check-up")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("hs_portal", "Security dashboard", "personal_portal", "Every camera, lock and alarm, plus your alerts and codes, in one private place.", ["One feed for every brand", "Device health and batteries", "Ask Custos about any alert"], 1),
      pb("hs_alert_triage", "Smart alert triage", "home_security", "Motion and alarm alerts filtered and explained, so you only hear about the ones that matter.", ["False alarms filtered", "People, packages and vehicles", "Urgent alerts by text"], 2),
      pb("hs_access", "Codes & keys manager", "home_security", "Who has a key or code, temporary codes for guests and contractors, and alerts when they're used.", ["Code and key log", "Time-limited guest codes", "Arrival notices"], 3),
      pb("hs_checkup", "Security check-up", "home_security", "A walkthrough of cameras, locks, Wi-Fi and routers with plain-English fixes.", ["Default passwords found", "Firmware updates", "Camera placement tips"], 4),
    ],
    industryAddons: [
      ind("hs_away_mode", "Away & vacation mode", "Extra watching while you travel: lights on schedules, daily all-clear and reminders to hold the mail.", ["Daily all-clear message", "Lights and routines", "Neighbor or family contact on alerts"], 900, 2000, 400, 210, { agents: ["automation"] }),
      ind("hs_account_guard", "Account security guard", "Two-step sign-in everywhere that matters, a password manager set up with you, and new-login alerts.", ["Two-step sign-in walkthrough", "Password manager setup", "Hacked-account recovery plan"], 900, 2000, 300, 220),
      ind("hs_family_checkin", "Family arrival & check-in", "Know when the kids get home or Mom's door hasn't opened by 10, with their consent.", ["Arrival and departure notices", "No-activity alerts", "Shared with family you choose"], 900, 2000, 400, 230, { agents: ["automation"] }),
      ind("hs_install_plan", "Equipment plan & installer match", "What to buy for your home and budget, and local installers to put it in.", ["Room-by-room plan", "Works with what you have", "Installer quotes to compare"], 1500, 2500, 200, 240, { approval: true }),
    ],
    signals: ["security camera", "alarm", "home security", "smart lock"],
  },
  {
    code: "home_automation",
    track: "personal",
    agent: { name: "Daedalus", pronoun: "he", title: "Home automation specialist", bio: "Daedalus builds smart homes that actually work together. He sets up Home Assistant as the hub for your lights, thermostats, locks, sensors and energy, writes automations from plain-English requests, keeps it local and private, and watches backups and updates so nothing breaks. Every automation is reviewed by you before it runs.", skills: ["Home Assistant setup", "Plain-English automations", "Zigbee, Z-Wave & Matter", "Energy dashboards", "Backups & updates"] },
    systems: ["home", "calendar"],
    goals: [o("one_app", "One app for the whole house"), o("automate", "Automate the routines"), o("save_energy", "Lower energy bills"), o("private", "Local and private"), o("reliable", "Stop things breaking")],
    name: "Home Automation Agent",
    short: "Home automation",
    icon: "🏠",
    industry_label: "Personal home automation",
    tagline: "Your whole house on Home Assistant — automated, local and reliable.",
    color: "#0f3d3e",
    accent: "#18bcf2",
    who: "Homeowners, tinkerers, families, landlords and anyone with a drawer full of smart-home apps",
    pains: [
      "A different app for every light, plug and thermostat",
      "Automations that break after an update",
      "Devices that stop working when the internet goes down",
      "Home Assistant installed but never finished",
      "No idea where the energy is going",
      "Smart devices that send your data to the cloud",
    ],
    focus: ["Home Assistant hub", "Automations", "Devices & protocols", "Energy", "Reliability"],
    compliance: [
      "Every new automation is shown to you in plain English before it's turned on.",
      "Locks, garage doors and alarms are never changed by an automation without the confirmation rules you set.",
      "Local-first: devices keep working without the internet wherever possible; connections use each brand's official sign-in.",
      "Works with Home Assistant, the open-source home automation platform; AI Real Solutions is not affiliated with Home Assistant or Nabu Casa.",
    ],
    questions: [
      { key: "ha_status", label: "Home Assistant today", type: "choice", options: [o("none", "Not using it yet"), o("installed", "Installed, barely set up"), o("running", "Running with some automations"), o("advanced", "Advanced — I want help maintaining it")] },
      { key: "hardware", label: "Hub hardware", type: "choice", options: [o("green", "Home Assistant Green / Yellow"), o("pi", "Raspberry Pi"), o("nuc", "Mini PC or server"), o("need", "Help me choose")] },
      { key: "devices", label: "What do you have?", type: "chips", options: [o("lights", "Smart lights & switches"), o("thermostat", "Thermostat"), o("locks", "Locks & garage"), o("cameras", "Cameras"), o("sensors", "Motion, door & leak sensors"), o("speakers", "Alexa / Google speakers"), o("solar", "Solar or battery"), o("ev", "EV charger"), o("pool", "Pool or irrigation")] },
      { key: "protocols", label: "Radios and ecosystems", type: "chips", options: [o("zigbee", "Zigbee"), o("zwave", "Z-Wave"), o("matter", "Matter / Thread"), o("wifi", "Wi-Fi devices"), o("unsure", "Not sure")] },
      { key: "automate", label: "What should run on its own?", type: "chips", options: [o("lights", "Lights by time and presence"), o("climate", "Heating & cooling"), o("security", "Locks and away mode"), o("energy", "Energy saving"), o("leaks", "Leak and freeze alerts"), o("morning", "Morning & bedtime routines"), o("guests", "Guest or rental mode")] },
      { key: "remote", label: "Remote access", type: "choice", options: [o("cloud", "Home Assistant Cloud"), o("vpn", "VPN or my own setup"), o("local", "Local only"), o("unsure", "Not sure")] },
    ],
    portal: {
      clientNoun: "user",
      scheduleNoun: "routine",
      requestTypes: [o("new_automation", "Describe a new automation"), o("fix", "Something stopped working"), o("add_device", "Add a device"), o("dashboard", "Change my dashboard"), ...COMMON_REQUESTS],
      features: [o("automations", "Automations list"), o("devices", "Devices & batteries"), o("energy", "Energy"), o("backups", "Backups & updates"), o("scenes", "Scenes & routines")],
      defaultRequests: ["new_automation", "fix", "add_device", "question"],
      defaultFeatures: ["automations", "devices", "backups"],
    },
    scheduling: { label: "When should Daedalus check in?", types: [o("weekly", "Weekly health report"), o("updates", "Before applying updates"), o("monthly", "Monthly energy report")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("ha_portal", "Home dashboard", "personal_portal", "Your automations, devices, energy and requests in one place, alongside your Home Assistant dashboards.", ["Automations in plain English", "Device health and batteries", "Ask Daedalus for changes"], 1),
      pb("ha_setup", "Home Assistant setup & integrations", "home_automation_hub", "Home Assistant set up as your hub, with your lights, thermostats, locks, sensors and speakers added.", ["Integrations for your brands", "Rooms, areas and dashboards", "Zigbee, Z-Wave and Matter"], 2),
      pb("ha_automations", "Plain-English automations", "home_automation_hub", "Describe what you want; Daedalus writes the automation and shows it to you before it runs.", ["Reviewed before enabling", "Presence, time and sensor triggers", "Easy to change later"], 3),
      pb("ha_care", "Backups & update watch", "home_automation_hub", "Nightly backups, update notes read for you, and alerts when a device or integration fails.", ["Nightly backups", "Breaking-change warnings", "Dead-battery and offline alerts"], 4),
    ],
    industryAddons: [
      ind("ha_energy", "Energy dashboard & savings", "Usage by circuit or device, solar and battery, and automations that shift load to cheaper hours.", ["Duke Energy rate-aware", "Solar and battery tracking", "Monthly savings report"], 900, 2000, 400, 210, { agents: ["automation"] }),
      ind("ha_voice", "Local voice control", "Voice commands with Home Assistant Assist that work in your house without sending audio to the cloud.", ["Local wake word", "Custom commands", "Works with your speakers"], 900, 2500, 400, 220),
      ind("ha_rental_mode", "Guest & rental mode", "Check-in codes, thermostat limits and lights for guests and short-term renters, reset after checkout.", ["Codes per booking", "Thermostat limits", "Checkout reset"], 1500, 2500, 400, 230, { agents: ["automation"] }),
      ind("ha_install_visit", "Hardware & install help", "A parts list for your home and a local installer for wiring, hubs and switches.", ["Parts list and budget", "Installer match", "Setup after install"], 1900, 3000, 200, 240, { approval: true }),
    ],
    signals: ["home assistant", "smart home", "home automation", "zigbee", "z-wave"],
  },
  {
    code: "personal_assistant",
    track: "personal",
    bundle: true,
    agent: { name: "Minerva", pronoun: "she", title: "Personal assistant", bio: "Minerva is your full-time personal assistant: she runs your inbox and calendar, plans your travel, handles the shopping and errands, keeps the household on track, and answers the phone when you can't. It's every personal helper in one, with priority human support behind her. She never sends, books or buys without the rules you set.", skills: ["Inbox & calendar", "Travel planning", "Shopping & errands", "Phone assistant", "Household management"] },
    systems: ["inbox", "calendar", "travel", "shopping"],
    goals: [o("time_back", "Get hours back every week"), o("one_assistant", "One assistant for everything"), o("never_miss", "Never miss what matters"), o("family", "Keep the family on track"), o("less_stress", "Less stress")],
    name: "Personal Assistant",
    short: "Personal assistant",
    icon: "🌟",
    industry_label: "Personal assistant (Max)",
    tagline: "Your inbox, calendar, travel, shopping and errands — handled by one assistant.",
    color: "#4c1d95",
    accent: "#eab308",
    who: "Executives, business owners, busy parents, agents on the road and anyone who wants the full assistant experience",
    pains: [
      "Your day is spent on email, scheduling and errands",
      "Five different apps and helpers that don't talk to each other",
      "Trips, appointments and bills all tracked in your head",
      "Calls you can't take while you're working",
      "Family logistics that fall through the cracks",
      "You've thought about hiring an assistant but can't justify it",
    ],
    focus: ["Inbox & calendar", "Travel", "Shopping & errands", "Phone & messages", "Household"],
    compliance: [
      "Minerva sends, books, buys or pays only within the rules you approve; anything else waits for your OK.",
      "Email, calendar and accounts connect through official sign-ins — never your passwords — and you can disconnect anytime.",
      "Your information is private to your account and never used to train AI models.",
    ],
    questions: [
      { key: "areas", label: "What should Minerva take over first?", type: "chips", options: [o("inbox", "Email"), o("calendar", "Calendar & scheduling"), o("travel", "Travel"), o("shopping", "Shopping & errands"), o("calls", "Phone calls & messages"), o("bills", "Bills & subscriptions"), o("household", "Household & home maintenance"), o("family", "Family logistics")] },
      { key: "role", label: "Who is this for?", type: "choice", options: [o("me", "Just me"), o("me_business", "Me and my business"), o("family", "Me and my family"), o("executive", "An executive I support")] },
      { key: "accounts", label: "Email and calendar", type: "chips", options: [o("google", "Google"), o("microsoft", "Microsoft 365 / Outlook"), o("icloud", "iCloud"), o("other", "Other")] },
      { key: "autonomy", label: "How hands-on should she be?", type: "choice", options: [o("suggest", "Suggest only"), o("draft", "Draft everything for my approval"), o("routine", "Handle routine items, ask about the rest"), o("trusted", "Act within a spending and sending limit")] },
      { key: "spend_limit", label: "Spending limit without asking", hint: "(optional)", type: "text", placeholder: "$0 — always ask" },
      { key: "notes", label: "What would help most this week?", hint: "(optional)", type: "textarea", placeholder: "Book my trip to Raleigh, sort out the dentist, find a birthday gift for Sarah…" },
    ],
    portal: {
      clientNoun: "user",
      scheduleNoun: "appointment",
      requestTypes: [o("task", "Give Minerva a task"), o("schedule", "Schedule something"), o("trip", "Plan a trip"), o("buy", "Find or buy something"), ...COMMON_REQUESTS],
      features: [o("tasks", "Task list"), o("digest", "Daily brief"), o("calendar", "Calendar"), o("trips", "Trips"), o("orders", "Orders & errands"), o("calls", "Calls & messages")],
      defaultRequests: ["task", "schedule", "trip", "buy", "question"],
      defaultFeatures: ["tasks", "digest", "calendar", "trips", "orders"],
    },
    scheduling: { label: "When should Minerva brief you?", types: [o("morning", "Morning brief"), o("evening", "Evening wrap-up"), o("weekly", "Weekly plan on Sunday")] },
    plan: PERSONAL_PLAN,
    basePackages: [
      pb("pa_portal", "Command center", "personal_portal", "Tasks, your daily brief, calendar, trips, orders and calls in one place.", ["Give Minerva any task", "Daily brief", "Everything she's doing, visible"], 1),
      pb("pa_inbox", "Inbox management", "inbox_manager", "Triage, a daily digest, cleanup and reply drafts across your email accounts.", ["Important mail on top", "Reply drafts in your voice", "Unsubscribe and cleanup"], 2),
      pb("pa_calendar", "Calendar & scheduling", "personal_scheduler", "One calendar, a booking link and the back-and-forth handled for you.", ["Meetings scheduled by email", "Morning plan", "Family calendar"], 3),
      pb("pa_travel", "Travel planning", "trip_planner", "Trips planned, prices watched and itineraries built, booked on your approval.", ["Flights and stays", "Price watch", "Itinerary from email"], 4),
      pb("pa_shopping", "Shopping & errands", "shopping_assistant", "Price comparison, deals, orders and returns, gifts and household restocking.", ["Best price found", "Returns tracked", "Gift and restock reminders"], 5),
      pb("pa_voice", "Phone & voice assistant", "ai_receptionist", "Your own number: Minerva answers, takes messages, and you can call her to add tasks.", ["Call screening and messages", "Add tasks by phone", "Text summaries"], 6),
      pb("pa_family", "Family sharing", "family_sharing", "Up to five family members with their own sign-in and requests.", ["Up to 5 members", "Shared calendar and lists", "Per-person permissions"], 7),
      pb("pa_priority", "Priority human support", "priority_support", "A real person from AI Real Solutions behind Minerva, within one business day.", ["Help by phone or email", "Setup assistance", "Monthly check-in"], 8),
    ],
    industryAddons: [
      ind("pa_bills", "Bills & subscriptions", "Bills tracked to their due dates, subscriptions found and trimmed, and paid on your approval.", ["Bill calendar", "Subscription audit", "Payment reminders"], 1500, 2500, 500, 210, { agents: ["accounting"] }),
      ind("pa_household", "Household manager", "Home maintenance schedules, warranties, service appointments and contractor quotes.", ["Maintenance calendar", "Warranty vault", "Vendor quotes to compare"], 1500, 2500, 500, 220, { agents: ["automation"] }),
      ind("pa_research", "Research on demand", "Short, sourced answers and comparisons on anything — doctors, schools, cars, contractors.", ["Sourced summaries", "Side-by-side comparisons", "Saved for later"], 1900, 2000, 1200, 230, { agents: ["content"] }),
      ind("pa_human_hours", "Human assistant hours", "Five hours a month of a real assistant for calls and tasks an AI can't do.", ["5 hours a month", "Phone calls on your behalf", "Rolls over one month"], 14900, 3000, 0, 240, { approval: true, agents: [] }),
    ],
    signals: ["personal assistant", "executive assistant", "errands", "virtual assistant"],
  },
];

/** New Factory add-ons the packages above point to (existing codes such as crm and scheduling are reused). */
export const NEW_ADDONS: AddonDef[] = [
  { code: "industry_website", name: "Industry Website", category: "Marketing", description: "Mobile website tailored to the industry: services, lead capture, booking and local SEO pages.", setup_credit_estimate: 900, monthly_credit_estimate: 150, external_cost_notes: "Domain and hosting at cost.", billing_mode: "hybrid" },
  { code: "customer_portal", name: "Customer Portal", category: "Customer Operations", description: "Signed-in portal where customers make requests, message the business, see status and documents, and change appointments.", setup_credit_estimate: 1000, monthly_credit_estimate: 250, external_cost_notes: null, billing_mode: "hybrid" },
  { code: "ai_receptionist", name: "AI Receptionist", category: "AI Agents", description: "24/7 chat, text and missed-call answering from the business's knowledge base, with booking and hand-off.", setup_credit_estimate: 600, monthly_credit_estimate: 1500, external_cost_notes: "Phone number and SMS at cost.", billing_mode: "usage" },
  { code: "sms_messaging", name: "Text Messaging", category: "Communications", description: "Reminders, confirmations and two-way texting logged in the CRM.", setup_credit_estimate: 250, monthly_credit_estimate: 300, external_cost_notes: "SMS at carrier cost.", billing_mode: "usage" },
  { code: "review_requests", name: "Review Booster", category: "Marketing", description: "Review requests at the right moment and reply drafts for approval.", setup_credit_estimate: 200, monthly_credit_estimate: 400, external_cost_notes: null, billing_mode: "usage" },
  { code: "personal_portal", name: "Personal Portal", category: "Personal Services", description: "Private dashboard for a person or family: requests, alerts, documents and members they invite.", setup_credit_estimate: 400, monthly_credit_estimate: 150, external_cost_notes: null, billing_mode: "hybrid" },
  { code: "privacy_scan", name: "Privacy Scan & Removal", category: "Personal Services", description: "Data broker scans, removal requests, breach watch and device check-ups.", setup_credit_estimate: 300, monthly_credit_estimate: 300, external_cost_notes: null, billing_mode: "usage" },
  { code: "personal_scheduler", name: "Personal Scheduler", category: "Personal Services", description: "Merged calendars, booking links and a daily plan.", setup_credit_estimate: 300, monthly_credit_estimate: 200, external_cost_notes: null, billing_mode: "usage" },
  { code: "family_care_hub", name: "Family Care Hub", category: "Personal Services", description: "Care calendar, medications, records vault and family coordination.", setup_credit_estimate: 400, monthly_credit_estimate: 300, external_cost_notes: null, billing_mode: "hybrid" },
  { code: "news_briefing", name: "News Briefing", category: "Personal Services", description: "Personal news briefings, topic alerts and story tracking with linked sources.", setup_credit_estimate: 200, monthly_credit_estimate: 400, external_cost_notes: null, billing_mode: "usage" },
  { code: "inbox_manager", name: "Inbox Manager", category: "Personal Services", description: "Inbox triage, daily digest and cleanup through official email sign-in.", setup_credit_estimate: 300, monthly_credit_estimate: 500, external_cost_notes: null, billing_mode: "usage" },
  { code: "trip_planner", name: "Trip Planner", category: "Personal Services", description: "Trip planning, price watch and itineraries built from confirmation emails.", setup_credit_estimate: 300, monthly_credit_estimate: 400, external_cost_notes: "Bookings paid to the airline, hotel or site directly.", billing_mode: "usage" },
  { code: "market_watch", name: "Market Watch", category: "Personal Services", description: "Watchlists, price and news alerts, company research and market recaps (research, not advice).", setup_credit_estimate: 300, monthly_credit_estimate: 500, external_cost_notes: "Market data licensing at cost.", billing_mode: "usage" },
  { code: "shopping_assistant", name: "Shopping Assistant", category: "Personal Services", description: "Price comparison, deal alerts and order and return tracking.", setup_credit_estimate: 200, monthly_credit_estimate: 400, external_cost_notes: null, billing_mode: "usage" },
  { code: "legal_organizer", name: "Legal Organizer", category: "Personal Services", description: "Legal document vault, plain-English explanations, deadline tracking and lawyer matching (legal information, not legal advice).", setup_credit_estimate: 300, monthly_credit_estimate: 500, external_cost_notes: "Attorney fees, if any, are paid to the attorney directly.", billing_mode: "usage" },
  { code: "home_security", name: "Home Security Hub", category: "Personal Services", description: "Camera, lock and alarm alert triage, codes and keys, and security check-ups.", setup_credit_estimate: 300, monthly_credit_estimate: 500, external_cost_notes: "Equipment and monitoring services at cost.", billing_mode: "usage" },
  { code: "home_automation_hub", name: "Home Automation Hub", category: "Personal Services", description: "Home Assistant setup, plain-English automations, backups and update watch.", setup_credit_estimate: 400, monthly_credit_estimate: 400, external_cost_notes: "Hub hardware and Home Assistant Cloud at cost.", billing_mode: "usage" },
  { code: "family_sharing", name: "Family Sharing", category: "Personal Services", description: "Additional household members with their own sign-in and permissions.", setup_credit_estimate: 100, monthly_credit_estimate: 100, external_cost_notes: null, billing_mode: "subscription" },
  { code: "priority_support", name: "Priority Human Support", category: "Support", description: "Human help from AI Real Solutions within one business day.", setup_credit_estimate: 0, monthly_credit_estimate: 0, external_cost_notes: null, billing_mode: "subscription" },
  { code: "bookkeeping_agent", name: "AI Bookkeeping Agent", category: "AI Agents", description: "Categorizes transactions, matches receipts and prepares a monthly close for approval.", setup_credit_estimate: 300, monthly_credit_estimate: 900, external_cost_notes: null, billing_mode: "usage" },
];

// ---------------------------------------------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------------------------------------------

export function industryPackages(def: IndustryDef): PackageDef[] {
  const base: PackageDef[] = def.basePackages ?? BASE_ORDER.map((code) => {
    const m = BASE_META[code];
    const b = def.base?.[code] ?? { summary: m.name, details: [] };
    return {
      code, kind: "base", name: m.name, summary: b.summary, details: b.details, addon_code: m.addon_code,
      agent_codes: m.agent_codes, monthly_price_cents: 0, setup_credits: m.setup, monthly_credits: m.monthly, needs_approval: false, sort_order: m.order,
    };
  });
  // A bundle (the Max plan) already includes some basic add-ons as base packages; those aren't offered again.
  const included = new Set(def.bundle ? base.map((p) => p.addon_code) : []);
  const basic = (def.track === "personal" ? PERSONAL_ADDONS : BASIC_ADDONS).filter((p) => !included.has(p.addon_code));
  const usage = def.track === "personal" ? PERSONAL_USAGE : USAGE_TIERS;
  return [...base, ...basic, ...def.industryAddons, ...usage].sort((a, b) => a.sort_order - b.sort_order);
}

/** The Factory manager: coordinates every specialist and every build. */
export const FACTORY_MANAGER: AgentPersona = {
  name: "Cicero",
  pronoun: "he",
  title: "Factory manager",
  bio: "Cicero runs the AI Real Solutions Factory. He meets you first, sends you to the right specialist, keeps every build on schedule and on budget, and brings in more agents when a project needs them.",
  skills: ["Routes you to the right specialist", "Plans and prices every build", "Coordinates the agent team", "Keeps you updated"],
};

/** Industry add-on factory_addons rows (one per industry add-on). */
export function industryAddonRows(): AddonDef[] {
  return INDUSTRIES.flatMap((d) =>
    d.industryAddons.map((p) => ({
      code: p.addon_code!, name: p.name, category: d.name, description: p.summary,
      setup_credit_estimate: Math.round(p.setup_credits / 10), monthly_credit_estimate: p.monthly_credits, external_cost_notes: null, billing_mode: "hybrid" as const,
    })),
  );
}

export const USD_PER_1000_CREDITS_CENTS = 800;
export const FREE_SITE_SPEC_RUNS = 2;
export const FREE_SYNTHESIS_RUNS = 3;

/** A premium agent the back office can add to any project for a monthly fee (factory_premium_agents). */
export type PremiumAgentDef = {
  code: string; name: string; title: string; specialty_code: string | null; vertical_code: string | null;
  description: string; monthly_price_cents: number; setup_credits: number; monthly_credits: number; sort_order: number;
};

const GENERIC_PREMIUM: [string, string, string, string, number, number, number][] = [
  // code, name, title, description, $/mo, setup credits, monthly credits
  ["marketing", "Marketing strategist", "Marketing", "Plans campaigns, writes ads and landing copy, and reports what's working each month.", 149, 1500, 2500],
  ["seo", "SEO specialist", "SEO", "Local and search optimization: pages, listings, reviews and a monthly ranking report.", 129, 1500, 2000],
  ["content", "Content studio", "Content", "Posts, newsletters, blog articles and short video scripts in your voice, ready to approve.", 99, 1000, 2500],
  ["crm", "CRM specialist", "CRM", "Keeps contacts, pipelines and follow-ups clean and automated.", 99, 1000, 1500],
  ["accounting", "Bookkeeping & numbers", "Accounting", "Categorizes, reconciles and prepares a monthly close and unit-economics report.", 129, 1500, 2000],
  ["automation", "Automation engineer", "Automation", "Builds and runs agentic workflows between your tools.", 149, 2000, 3000],
  ["qa_security", "QA & security", "QA & security", "Tests every release, watches for vulnerabilities and reviews access.", 149, 1500, 1500],
  ["developer", "Dedicated developer agent", "Development", "Ongoing feature work on your project, planned with you each week.", 249, 3000, 6000],
];

/** Premium agents: the named specialists (usable on any project) plus generic specialties. */
export const PREMIUM_AGENTS: PremiumAgentDef[] = [
  ...INDUSTRIES.map((d, i) => ({
    code: `persona_${d.code}`, name: d.agent.name, title: d.agent.title, specialty_code: null, vertical_code: d.code,
    description: d.agent.bio, monthly_price_cents: d.track === "personal" ? 4900 : 9900, setup_credits: 1000, monthly_credits: 2000, sort_order: 10 + i,
  })),
  ...GENERIC_PREMIUM.map(([code, name, title, description, usdMo, setup, monthly], i) => ({
    code, name, title, specialty_code: code, vertical_code: null, description, monthly_price_cents: usdMo * 100, setup_credits: setup, monthly_credits: monthly, sort_order: 100 + i,
  })),
];
