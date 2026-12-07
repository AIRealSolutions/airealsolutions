// Industry onboarding: every industry, its questions, its customer-portal defaults and its packages (with prices).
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

export type IndustryDef = {
  code: string; // factory_verticals.code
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
  base: Record<BaseCode, { summary: string; details: string[] }>;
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

export const INDUSTRIES: IndustryDef[] = [
  {
    code: "real_estate",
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
    plan: { code: "real_estate_base", name: "Real Estate Base", monthly_price_cents: 24900, included_credits: 20000 },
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
    plan: { code: "financial_advising_base", name: "Advisor Practice Base", monthly_price_cents: 34900, included_credits: 25000 },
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
    plan: { code: "health_care_base", name: "Practice Base", monthly_price_cents: 34900, included_credits: 25000 },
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
    name: "Home Repair Services",
    short: "Home repair",
    icon: "🔧",
    industry_label: "Home repair services",
    tagline: "Book more jobs, dispatch faster, get paid on the spot.",
    color: "#22333b",
    accent: "#f4a259",
    who: "Plumbing, HVAC, electrical, roofing, handyman, cleaning and other home service pros",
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
    plan: { code: "home_repair_base", name: "Home Service Pro Base", monthly_price_cents: 19900, included_credits: 15000 },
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
    signals: ["plumb", "hvac", "electric", "roofing", "handyman", "repair", "service call", "free estimate", "licensed and insured", "emergency service", "lawn", "pest"],
  },
  {
    code: "construction",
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
    plan: { code: "construction_base", name: "Builder Base", monthly_price_cents: 29900, included_credits: 20000 },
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
    code: "general",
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
    plan: { code: "general_base", name: "Business Base", monthly_price_cents: 14900, included_credits: 12000 },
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
];

/** New Factory add-ons the packages above point to (existing codes such as crm and scheduling are reused). */
export const NEW_ADDONS: AddonDef[] = [
  { code: "industry_website", name: "Industry Website", category: "Marketing", description: "Mobile website tailored to the industry: services, lead capture, booking and local SEO pages.", setup_credit_estimate: 900, monthly_credit_estimate: 150, external_cost_notes: "Domain and hosting at cost.", billing_mode: "hybrid" },
  { code: "customer_portal", name: "Customer Portal", category: "Customer Operations", description: "Signed-in portal where customers make requests, message the business, see status and documents, and change appointments.", setup_credit_estimate: 1000, monthly_credit_estimate: 250, external_cost_notes: null, billing_mode: "hybrid" },
  { code: "ai_receptionist", name: "AI Receptionist", category: "AI Agents", description: "24/7 chat, text and missed-call answering from the business's knowledge base, with booking and hand-off.", setup_credit_estimate: 600, monthly_credit_estimate: 1500, external_cost_notes: "Phone number and SMS at cost.", billing_mode: "usage" },
  { code: "sms_messaging", name: "Text Messaging", category: "Communications", description: "Reminders, confirmations and two-way texting logged in the CRM.", setup_credit_estimate: 250, monthly_credit_estimate: 300, external_cost_notes: "SMS at carrier cost.", billing_mode: "usage" },
  { code: "review_requests", name: "Review Booster", category: "Marketing", description: "Review requests at the right moment and reply drafts for approval.", setup_credit_estimate: 200, monthly_credit_estimate: 400, external_cost_notes: null, billing_mode: "usage" },
  { code: "bookkeeping_agent", name: "AI Bookkeeping Agent", category: "AI Agents", description: "Categorizes transactions, matches receipts and prepares a monthly close for approval.", setup_credit_estimate: 300, monthly_credit_estimate: 900, external_cost_notes: null, billing_mode: "usage" },
];

// ---------------------------------------------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------------------------------------------

export function industryPackages(def: IndustryDef): PackageDef[] {
  const base: PackageDef[] = BASE_ORDER.map((code) => {
    const m = BASE_META[code];
    return {
      code, kind: "base", name: m.name, summary: def.base[code].summary, details: def.base[code].details, addon_code: m.addon_code,
      agent_codes: m.agent_codes, monthly_price_cents: 0, setup_credits: m.setup, monthly_credits: m.monthly, needs_approval: false, sort_order: m.order,
    };
  });
  return [...base, ...BASIC_ADDONS, ...def.industryAddons, ...USAGE_TIERS].sort((a, b) => a.sort_order - b.sort_order);
}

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
