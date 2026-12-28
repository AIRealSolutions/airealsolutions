// Product marketing pages: one page per product at airealsolutions.com/<slug>.
// Each slug has a matching folder under app/ (e.g. app/paradesoftware/page.tsx).
// The same names and blurbs are used for the Google Business Profile
// "Products" and "Services" listings (see docs/google-business-products.md).
// Product images (public/products/<slug>.jpg) come from scripts/product-images.mts,
// and product videos (public/videos/<slug>.mp4) from scripts/product-videos.mts.

import { agentPortrait } from "../onboarding/AgentFace";
import { SPECIALIZED, startPath } from "../onboarding/industries";
import type { BaseCode, IndustryDef } from "../onboarding/catalog-data";

export type ProductDef = {
  slug: string;
  /** The name used on the page and in Google Business Profile. */
  name: string;
  /** Short Google-style category, e.g. "Parade Management Software". */
  category: string;
  headline: string;
  intro: string;
  /** Who the product is for. */
  audience: string[];
  features: { title: string; text: string }[];
  /** What a demo covers. */
  demo: string[];
  /** A live site or app, if there is one. */
  liveUrl?: string;
  liveLabel?: string;
  /** Shown as a badge when the product is still being finished. */
  status?: string;
  color: string;
  group: "software" | "agent";
  /** Product image for Google and social sharing (public/products/<slug>.jpg). */
  image: string;
  /** Agent products: the agent's portrait and starting price. */
  portrait?: string | null;
  agentName?: string;
  icon?: string;
  price?: string;
};

type SoftwareDef = Omit<ProductDef, "group" | "image">;

const SOFTWARE: SoftwareDef[] = [
  {
    slug: "paradesoftware",
    icon: "🎉",
    name: "ParadeMarshal Live",
    category: "Parade & Festival Management Software",
    headline: "Run your parade from line-up to last float, live.",
    intro:
      "ParadeMarshal Live is a festival and parade portal with online unit registration, an admin back office and a real-time parade manager. Marshals check units in from PIN-protected stations, and families can follow the parade and find their unit from a phone.",
    audience: ["Festival committees", "Parade organizers", "Shriners and civic clubs", "Towns and chambers of commerce"],
    features: [
      { title: "Online registration", text: "Parade units, Shriners, vendors and volunteers register online. Every entry lands in one back office instead of a stack of paper forms." },
      { title: "Live parade manager", text: "See the line-up as it moves. Marshals update unit status in real time, and every screen refreshes at once." },
      { title: "Marshal PIN stations", text: "Staging and route marshals sign in with a simple PIN on any phone or tablet. No accounts or app installs needed." },
      { title: "Find My Unit", text: "Spectators and participants search for a unit and see where it is in the line-up and when it will pass." },
      { title: "Admin back office", text: "Approve entries, assign line-up order, manage volunteers and print staging lists from one dashboard." },
      { title: "Public festival site", text: "Schedule, maps, sponsors and announcements on a public site your committee can update itself." },
    ],
    demo: ["Registering a parade unit", "Building the line-up in the back office", "A marshal checking units in from a phone", "Find My Unit on parade day"],
    color: "#b42318",
  },
  {
    slug: "clerksoftware",
    icon: "🏛️",
    name: "VirtualClerk.ai",
    category: "AI Clerk Software for Local Government",
    headline: "An AI clerk for your board, council or committee.",
    intro:
      "VirtualClerk.ai handles the routine work of public bodies: meetings and agendas, AI-drafted minutes and action items, committees, tasks, documents and a public transparency portal, all in one secure system for each organization.",
    audience: ["Town and county clerks", "Boards and commissions", "Nonprofit boards", "HOAs and committees"],
    features: [
      { title: "Meetings and agendas", text: "Build agendas, attach documents and publish meetings to the public calendar in a few clicks." },
      { title: "AI minutes", text: "Turn meeting notes into draft minutes with motions and action items, ready for the clerk to review and approve." },
      { title: "Action items and tasks", text: "Every action item becomes a task with an owner and due date, so nothing is forgotten between meetings." },
      { title: "Committees", text: "Each committee gets its own members, meetings and documents, under one organization." },
      { title: "Calendar sync", text: "Meetings sync with Google Calendar so members always see the current schedule." },
      { title: "Transparency portal", text: "A public portal for agendas, minutes and documents helps you meet open-records expectations." },
    ],
    demo: ["Creating a meeting and agenda", "Drafting minutes with AI", "Tracking action items", "The public transparency portal"],
    liveUrl: "https://virtualclerk.ai",
    liveLabel: "Visit VirtualClerk.ai",
    color: "#1d4ed8",
  },
  {
    slug: "billtrackingsoftware",
    icon: "📜",
    name: "NCIssues Bill Tracker",
    category: "Legislative Bill Tracking Software",
    headline: "Know when a bill that matters to you moves.",
    intro:
      "NCIssues Bill Tracker follows the North Carolina General Assembly so you don't have to. It organizes bills by issue, tracks them through committees and votes, and alerts members, voters and advocates when something changes.",
    audience: ["Advocacy groups", "Trade associations", "Local governments", "Engaged voters"],
    features: [
      { title: "Bill tracking", text: "Follow bills through introduction, committee, floor votes and the governor's desk." },
      { title: "Issue watchlists", text: "Group bills by the issues your members care about, such as housing, taxes, education or elections." },
      { title: "Change alerts", text: "Get notified when a tracked bill is scheduled, amended, voted on or signed." },
      { title: "Plain-language summaries", text: "AI-assisted summaries explain what a bill does and who it affects, in everyday words." },
      { title: "Shareable updates", text: "Share bill pages and issue updates with members, followers or your newsletter list." },
      { title: "Built for NC", text: "Designed around the NC General Assembly's process and calendar, and ready to extend to other states." },
    ],
    demo: ["Setting up an issue watchlist", "Following a bill through committee", "The alert a member receives", "Sharing an update"],
    liveUrl: "https://ncissues.com",
    liveLabel: "Visit NCIssues.com",
    color: "#0f766e",
  },
  {
    slug: "campaignsoftware",
    icon: "🗳️",
    name: "ElectionAgents",
    category: "AI Campaign Management Software",
    headline: "AI agents that help run your campaign.",
    intro:
      "ElectionAgents gives candidates and campaign teams a set of AI-assisted tools for outreach, communication, events, volunteers, fundraising follow-up and scheduling, so a small team can work like a big one.",
    audience: ["Local and state candidates", "Campaign managers", "Party and civic organizations", "Ballot initiative groups"],
    features: [
      { title: "Outreach and messaging", text: "Draft emails, texts and social posts in the candidate's voice, reviewed by a person before anything goes out." },
      { title: "Events and scheduling", text: "Plan events, manage the candidate's calendar and send reminders to volunteers and attendees." },
      { title: "Volunteer management", text: "Sign up volunteers, assign shifts and keep everyone informed from one place." },
      { title: "Fundraising follow-up", text: "Track donors and prospects and get reminders for thank-you notes and follow-up calls." },
      { title: "Digital activity", text: "Plan and schedule content across your channels and see what is working." },
      { title: "Human in charge", text: "Agents suggest and draft. Your team approves every message that goes out." },
    ],
    demo: ["Drafting a campaign message", "Planning an event", "The volunteer board", "Donor follow-up reminders"],
    liveUrl: "https://electionagents.com",
    liveLabel: "Visit ElectionAgents.com",
    color: "#7c3aed",
  },
  {
    slug: "cemeterysoftware",
    icon: "🕊️",
    name: "CemeteryBuilder.ai",
    category: "Cemetery Mapping & Records Software",
    headline: "Map every plot. Keep every record. Share the history.",
    intro:
      "CemeteryBuilder.ai gives cemeteries an interactive plot map, burial records, a community family tree and a committee portal. AI agents help lay out sections and turn old paper records into a searchable digital archive.",
    audience: ["Cemetery associations", "Churches", "Towns and counties", "Historical and genealogy societies"],
    features: [
      { title: "Interactive plot map", text: "An online map of every section and plot, showing which plots are occupied, reserved or available." },
      { title: "AI layout builder", text: "AI agents help draw sections and plots from surveys, sketches or aerial images." },
      { title: "Burial records", text: "Searchable records for each plot, with names, dates, photos and notes." },
      { title: "Family tree", text: "Connect burial records into family trees so visitors can trace relatives across the cemetery." },
      { title: "Committee portal", text: "Meetings, agendas, goals and change requests for the cemetery's board or committee." },
      { title: "Audit log", text: "Every change to a plot or record is logged, so the history of the records is never lost." },
    ],
    demo: ["Searching the plot map", "Opening a burial record", "The family tree", "Building a new section with AI"],
    liveUrl: "https://cemeterybuilder.ai",
    liveLabel: "Visit CemeteryBuilder.ai",
    color: "#4d7c0f",
  },
  {
    slug: "signshopsoftware",
    icon: "🪧",
    name: "SignForge",
    category: "Sign & Print Shop Production Software",
    headline: "From quote to finished sign, in one system.",
    intro:
      "SignForge is a production system for sign, screen-print and sublimation shops. It brings customers, quotes, design proofs, approvals and the production queue together, and connects to the cutters and printers on your shop floor.",
    audience: ["Sign shops", "Screen printers", "Sublimation and apparel shops", "Promotional products companies"],
    features: [
      { title: "Customers and quotes", text: "Keep every customer and job in one place and build quotes quickly from your own pricing." },
      { title: "Design studio", text: "Start from a template library and send proofs to customers for approval." },
      { title: "Approvals", text: "Customers approve proofs online, and the job moves to production automatically." },
      { title: "Production queue", text: "See what is in production, what is next and what is waiting on the customer." },
      { title: "Equipment integration", text: "A shop-floor engine sends jobs to cutters and printers and reports back when they are done." },
      { title: "Notifications", text: "Customers hear when their job is approved, in production and ready for pickup." },
    ],
    demo: ["Building a quote", "Sending a proof for approval", "The production queue", "The virtual cutter"],
    status: "Early access",
    color: "#c2410c",
  },
  {
    slug: "realestatesoftware",
    icon: "🏡",
    name: "Broker Back Office",
    category: "Real Estate Brokerage CRM & Website",
    headline: "A website and back office for your whole brokerage.",
    intro:
      "Broker Back Office is the system behind FindANCHome.com: a fast local real estate website with IDX search, plus a broker back office for leads, clients, listings, deals, calendar and messaging, and a portal where clients follow their transaction.",
    audience: ["Independent brokerages", "Real estate teams", "Solo agents", "Property managers"],
    features: [
      { title: "IDX website", text: "A local website with MLS search, community pages and buyer and seller guides." },
      { title: "Lead management", text: "Every inquiry becomes a lead with follow-up reminders, so none slip through." },
      { title: "Deals pipeline", text: "Track every deal from first showing to closing, with a shared workspace for each deal." },
      { title: "Listings", text: "Manage your listings and spot new listing opportunities in your market." },
      { title: "Client portal", text: "Clients log in to see documents, dates and messages for their transaction." },
      { title: "Calendar and messaging", text: "Showings, deadlines and client messages in one place for the whole team." },
    ],
    demo: ["The public IDX website", "A lead moving into the pipeline", "A shared deal workspace", "The client portal"],
    liveUrl: "https://findanchome.com",
    liveLabel: "See FindANCHome.com",
    color: "#0e7490",
  },
  {
    slug: "backofficesoftware",
    icon: "🗂️",
    name: "AI Back Office",
    category: "Small Business Back Office Software",
    headline: "Your CRM, billing, books and schedule, with AI agents on staff.",
    intro:
      "AI Back Office runs the day-to-day of a small business: contacts and deals, quotes and invoices with online payment, bookkeeping, a daily agenda, content and social posts, and AI agents that draft, remind and follow up for you.",
    audience: ["Small businesses", "Professional services firms", "Contractors", "Owners running several businesses"],
    features: [
      { title: "CRM", text: "Contacts, deals and a timeline of every email and call. Website leads arrive automatically." },
      { title: "Billing", text: "Quotes, invoices and recurring billing, with online card payment." },
      { title: "Accounting", text: "Bank feeds, AI-suggested categories, a journal and reports for month-end close." },
      { title: "Today and schedule", text: "One daily agenda of tasks, goals, reminders and appointments, with a morning brief." },
      { title: "Content studio", text: "Plan, write and publish posts and videos to your social channels." },
      { title: "AI agents", text: "Agents draft emails, suggest next steps and handle follow-up. You approve what goes out." },
    ],
    demo: ["The daily agenda", "A lead turning into a paid invoice", "AI-assisted bookkeeping", "Working with an agent"],
    color: "#1e40af",
  },
  {
    slug: "automationsoftware",
    icon: "⚙️",
    name: "Automation Factory",
    category: "Custom Business Automation Software",
    headline: "Tell us the work. We build the software that does it.",
    intro:
      "The Automation Factory turns a description of your business into working software. AI agents learn your business, plan the build and produce a free preview of your site, portal and automations before you pay anything.",
    audience: ["Businesses with repetitive work", "Organizations replacing spreadsheets", "Trade groups and associations", "Anyone with an idea for an app"],
    features: [
      { title: "Industry agents", text: "Specialist agents for real estate, health care, construction, home repair and more learn how your industry works." },
      { title: "Guided onboarding", text: "Talk it through with an agent. Your answers become the plan and the price." },
      { title: "Free preview", text: "See a working preview of your site and portal before anything is billed." },
      { title: "Automations", text: "Triggers, approvals, reminders, document flows and scheduled jobs that run on their own." },
      { title: "Integrations", text: "Connect Google, email, payments, social media and your existing tools." },
      { title: "You own it", text: "Your project is delivered on its own code, database and hosting, under your account." },
    ],
    demo: ["Onboarding with an industry agent", "How the plan and price are built", "A free preview site", "Automations at work"],
    liveUrl: "/build",
    liveLabel: "Start a build",
    color: "#0f2f78",
  },
  {
    slug: "golfsoftware",
    icon: "⛳",
    name: "Golf Buddy",
    category: "Golf Group Scoring App",
    headline: "Scorecards, side games and a season leaderboard for your golf group.",
    intro:
      "Golf Buddy is a mobile scoring app for golf groups and leagues. Score Wolf and team points games on your phone, track shots with GPS, share round recaps and follow a season leaderboard, with a live announcer for the big moments.",
    audience: ["Weekly golf groups", "Leagues and outings", "Golf clubs", "Charity tournaments"],
    features: [
      { title: "Wolf and team points", text: "Scorecards that handle the side games and settle up automatically at the end of the round." },
      { title: "GPS and course maps", text: "Distances on every hole and shot tracking on a course map." },
      { title: "Scan a card", text: "Take a photo of a paper scorecard and it is entered for you." },
      { title: "Round recaps", text: "Every round gets a shareable recap with scores, comments and a shot map." },
      { title: "Leaderboard and stats", text: "Season standings, player profiles and stats for the whole group." },
      { title: "Live broadcast", text: "A live round page with announcer voices for birdies, wolves and big swings." },
    ],
    demo: ["Scoring a Wolf round", "GPS and the shot map", "A round recap", "Setting it up for your club"],
    liveUrl: "/golf",
    liveLabel: "Try Golf Buddy",
    color: "#15803d",
  },
];

// Specialty agents: one product per industry specialist, built from the onboarding catalog.
const AGENT_META: Record<string, { slug: string; label: string; audience: string[] }> = {
  real_estate: { slug: "realestateaiagent", label: "Real Estate", audience: ["Brokerages", "Real estate teams", "Solo agents", "Property managers"] },
  financial_advising: { slug: "financialadvisoraiagent", label: "Financial Advisor", audience: ["RIAs and independent advisors", "Insurance agencies", "Planning practices", "Tax-planning firms"] },
  health_care: { slug: "healthcareaiagent", label: "Health Care", audience: ["Medical clinics", "Dental offices", "Therapy and chiropractic", "Med spas and home health"] },
  home_repair: { slug: "homerepairaiagent", label: "Home Repair", audience: ["Plumbing and HVAC", "Electrical and roofing", "Handyman services", "Painting contractors"] },
  construction: { slug: "constructionaiagent", label: "Construction", audience: ["General contractors", "Home builders", "Remodelers", "Specialty subcontractors"] },
  re_investor: { slug: "realestateinvestoraiagent", label: "Real Estate Investor", audience: ["Rental investors", "Airbnb and VRBO hosts", "House flippers", "Small property managers"] },
  barbershop: { slug: "barbershopaiagent", label: "Barbershop", audience: ["Barbershops", "Chair-renting barbers", "Mobile barbers", "Grooming studios"] },
  car_detailing: { slug: "cardetailingaiagent", label: "Car Detailing", audience: ["Mobile detailers", "Detail shops", "Ceramic coating pros", "Boat and RV detailers"] },
  cleaning_service: { slug: "cleaningserviceaiagent", label: "Cleaning Service", audience: ["House cleaners and maid services", "Move-out cleaners", "Vacation rental turnovers", "Office and janitorial crews"] },
  debris_removal: { slug: "junkremovalaiagent", label: "Junk Removal", audience: ["Junk removal crews", "Dumpster rental", "Storm cleanup", "Cleanouts and light demo"] },
  landscaping: { slug: "landscapingaiagent", label: "Landscaping", audience: ["Lawn care companies", "Landscapers", "Hardscaping and irrigation", "Tree and shrub care"] },
  sales_rep: { slug: "salesrepaiagent", label: "Sales Rep", audience: ["Independent reps", "Manufacturer's reps", "Distributor outside sales", "Direct-sales consultants"] },
  retail_store: { slug: "retailstoreaiagent", label: "Retail Store", audience: ["Boutiques and gift shops", "Hardware and outdoor stores", "Bookstores", "Specialty food shops"] },
  pet_sitting: { slug: "petsittingaiagent", label: "Pet Sitting", audience: ["Pet sitters", "Dog walkers", "Overnight house sitters", "In-home boarding"] },
  consignment: { slug: "consignmentaiagent", label: "Consignment Shop", audience: ["Consignment boutiques", "Furniture consignment", "Kids' resale", "Vintage and antique dealers"] },
  ecommerce: { slug: "ecommerceaiagent", label: "E-commerce", audience: ["Online stores", "Makers and brands", "Etsy and Amazon sellers", "Retailers going online"] },
  social_builder: { slug: "socialmediaaiagent", label: "Social Media", audience: ["Creators and influencers", "Social media managers", "Agencies", "Brand-building businesses"] },
};

const FEATURE_ORDER: { code: BaseCode; title: string }[] = [
  { code: "portal", title: "Customer portal" }, { code: "scheduling", title: "Scheduling" }, { code: "crm", title: "CRM" },
  { code: "marketing", title: "Marketing" }, { code: "website", title: "Website" }, { code: "accounting", title: "Accounting" },
];

const usdMonthly = (cents: number) => `From $${Math.round(cents / 100)}/mo`;

function agentProduct(d: IndustryDef): ProductDef {
  const m = AGENT_META[d.code];
  if (!m) throw new Error(`No product entry for agent ${d.code}`);
  const slug = m.slug;
  return {
    slug,
    name: `${d.agent.name}, ${m.label} AI Agent`,
    category: `${m.label} AI Agent`,
    headline: d.tagline,
    intro: d.agent.bio,
    audience: m.audience,
    features: FEATURE_ORDER.filter((f) => d.base?.[f.code]).map((f) => ({ title: f.title, text: d.base![f.code].summary })),
    demo: d.agent.skills,
    liveUrl: startPath(d.code),
    liveLabel: `Start with ${d.agent.name}`,
    color: d.color,
    group: "agent",
    image: `/products/${slug}.jpg`,
    portrait: agentPortrait(d.agent.name),
    agentName: d.agent.name,
    icon: d.icon,
    price: usdMonthly(d.plan.monthly_price_cents),
  };
}

export const SOFTWARE_PRODUCTS: ProductDef[] = SOFTWARE.map((p) => ({ ...p, group: "software", image: `/products/${p.slug}.jpg` }));
export const AGENT_PRODUCTS: ProductDef[] = SPECIALIZED.map(agentProduct);
export const PRODUCTS: ProductDef[] = [...SOFTWARE_PRODUCTS, ...AGENT_PRODUCTS];

export const getProduct = (slug: string) => {
  const p = PRODUCTS.find((x) => x.slug === slug);
  if (!p) throw new Error(`Unknown product: ${slug}`);
  return p;
};
