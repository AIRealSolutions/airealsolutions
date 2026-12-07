// The five business systems every onboarding improves, the shared goals, and look-and-feel options. Browser-safe.

import type { Option } from "./catalog-data";

export type SystemCode = "scheduling" | "crm" | "marketing" | "social" | "accounting";

export type SystemDef = { code: SystemCode; name: string; icon: string; question: string; tools: Option[]; improve: Option[] };

const o = (value: string, label: string, hint?: string): Option => ({ value, label, ...(hint ? { hint } : {}) });

export const SYSTEMS: SystemDef[] = [
  {
    code: "scheduling", name: "Scheduling", icon: "📅", question: "How do customers book with you today?",
    tools: [o("phone", "Phone, text & email"), o("calendar", "Google / Outlook calendar"), o("booking_app", "Calendly, Acuity or similar"), o("industry_software", "Industry software"), o("other", "Something else")],
    improve: [o("online_booking", "Online self-booking"), o("reminders", "Automatic reminders"), o("self_reschedule", "Customers reschedule themselves"), o("team_calendar", "One calendar for the team"), o("no_shows", "Fewer no-shows"), o("waitlist", "Fill cancellations")],
  },
  {
    code: "crm", name: "CRM", icon: "🤝", question: "Where do your customer and lead records live?",
    tools: [o("none", "In our heads / inbox"), o("spreadsheet", "Spreadsheet or notebook"), o("industry_crm", "Industry CRM"), o("general_crm", "HubSpot, Salesforce or similar"), o("other", "Something else")],
    improve: [o("one_list", "One list of every customer"), o("follow_ups", "Follow-up reminders"), o("pipeline", "A clear sales pipeline"), o("nurture", "Automatic lead nurture"), o("referrals", "Referral tracking"), o("history", "Full customer history")],
  },
  {
    code: "marketing", name: "Marketing", icon: "📣", question: "How do you market today?",
    tools: [o("word_of_mouth", "Word of mouth only"), o("email_tool", "Mailchimp, Constant Contact or similar"), o("ads", "Paid ads"), o("agency", "An agency or freelancer"), o("other", "Something else")],
    improve: [o("more_leads", "More leads"), o("email_campaigns", "Regular email campaigns"), o("local_seo", "Show up on Google locally"), o("repeat", "More repeat business"), o("track_roi", "Know what's working"), o("referral_program", "A referral program")],
  },
  {
    code: "social", name: "Social media", icon: "💬", question: "How active are you on social media?",
    tools: [o("inactive", "Not really active"), o("occasional", "Post now and then"), o("regular", "Post regularly"), o("agency", "Someone posts for us")],
    improve: [o("consistent", "Post consistently"), o("ideas", "Content ideas"), o("engagement", "More engagement"), o("reviews", "More reviews"), o("video", "Short videos / reels"), o("google_business", "Google Business posts")],
  },
  {
    code: "accounting", name: "Accounting", icon: "🧾", question: "How are your books kept?",
    tools: [o("paper", "Paper or spreadsheet"), o("quickbooks", "QuickBooks"), o("xero", "Xero"), o("accountant", "Our accountant handles it"), o("other", "Something else")],
    improve: [o("current_books", "Books always up to date"), o("invoicing", "Faster invoicing"), o("get_paid", "Get paid faster"), o("expenses", "Expense & receipt tracking"), o("profitability", "Know profit by job or client"), o("tax_ready", "Tax-ready every quarter")],
  },
];

export const GOALS: Option[] = [
  o("more_leads", "More new customers"), o("repeat", "More repeat & referral business"), o("save_time", "Less time on admin"),
  o("no_missed_calls", "Never miss a call or lead"), o("get_paid", "Get paid faster"), o("reviews", "Better reviews & reputation"),
  o("online", "A stronger online presence"), o("clean_books", "Clean, current books"), o("client_experience", "A better customer experience"),
];

export const TIMELINES: Option[] = [o("asap", "As soon as possible"), o("30_days", "Within 30 days"), o("quarter", "This quarter"), o("exploring", "Just exploring")];

export const PORTAL_CHANNELS: Option[] = [o("messages", "Secure in-portal messages"), o("email", "Email"), o("sms", "Text messages"), o("video", "Video calls"), o("phone", "Phone call-backs")];

export const RESCHEDULE_RULES: Option[] = [
  o("self_serve", "Customers reschedule or cancel themselves", "Within your notice window; you're notified"),
  o("request", "Customers request a change, staff approve", "Good when schedules are tight"),
  o("staff_only", "Staff make all changes", "Customers message you instead"),
];

export const NOTICE_HOURS: Option[] = [o("2", "2 hours"), o("12", "12 hours"), o("24", "24 hours"), o("48", "48 hours")];

export const MODEL_PREFERENCES: Option[] = [
  o("economy", "Economy", "Fastest, lowest credit use"),
  o("balanced", "Balanced", "Recommended"),
  o("max", "Maximum quality", "Best results on hard work"),
];

export const TONES: Option[] = [o("friendly", "Friendly & local"), o("professional", "Professional"), o("warm", "Warm & caring"), o("straight", "Straight-talking")];

export const labelOf = (list: Option[] | undefined, value: string) => list?.find((x) => x.value === value)?.label ?? value;
