// The five business systems every onboarding improves, the shared goals, and look-and-feel options. Browser-safe.

import type { IndustryDef, Option } from "./catalog-data";

export type SystemCode = "scheduling" | "crm" | "marketing" | "social" | "accounting" | "inbox" | "calendar" | "privacy" | "care" | "news" | "travel" | "investing" | "shopping" | "legal" | "security" | "home";

export const BUSINESS_SYSTEMS: SystemCode[] = ["scheduling", "crm", "marketing", "social", "accounting"];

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
  // Personal services
  {
    code: "inbox", name: "Email", icon: "📧", question: "Where does your email live?",
    tools: [o("gmail", "Gmail"), o("outlook", "Outlook / Microsoft 365"), o("icloud", "iCloud"), o("yahoo", "Yahoo"), o("several", "Several accounts")],
    improve: [o("less_clutter", "Less clutter"), o("important_first", "Important mail first"), o("faster_replies", "Faster replies"), o("unsubscribe", "Unsubscribe from junk"), o("find_fast", "Find things fast"), o("follow_ups", "Follow-up reminders")],
  },
  {
    code: "calendar", name: "Calendar", icon: "🗓️", question: "How do you keep track of plans?",
    tools: [o("google", "Google Calendar"), o("outlook", "Outlook"), o("apple", "Apple Calendar"), o("paper", "Paper or wall calendar"), o("none", "Memory and texts")],
    improve: [o("one_calendar", "One calendar for everything"), o("reminders", "Reminders that work"), o("family_sharing", "Share with family"), o("booking_link", "A booking link"), o("daily_plan", "A daily plan"), o("no_conflicts", "No double-booking")],
  },
  {
    code: "privacy", name: "Privacy & security", icon: "🔒", question: "How are your passwords and accounts handled today?",
    tools: [o("password_manager", "A password manager"), o("browser", "Saved in the browser"), o("same_password", "Mostly the same password"), o("notebook", "Written down"), o("unsure", "Not sure")],
    improve: [o("brokers", "Off people-search sites"), o("breach_alerts", "Breach alerts"), o("strong_logins", "Stronger passwords & 2-step sign-in"), o("scam_calls", "Fewer scam calls"), o("safe_devices", "Safer devices"), o("kids", "Kids' safety")],
  },
  {
    code: "care", name: "Care coordination", icon: "🤝", question: "How does the family coordinate care today?",
    tools: [o("group_text", "Group texts"), o("calls", "Phone calls"), o("shared_doc", "A shared document"), o("care_app", "A care app"), o("one_person", "One person does it all")],
    improve: [o("shared_calendar", "A shared calendar"), o("med_reminders", "Medication reminders"), o("everyone_updated", "Everyone kept updated"), o("split_tasks", "Split the work fairly"), o("records", "Records in one place"), o("checkins", "Daily check-ins")],
  },
  {
    code: "news", name: "News", icon: "📰", question: "How do you get your news today?",
    tools: [o("tv", "TV & radio"), o("social", "Social media"), o("apps", "News apps & sites"), o("paper", "Newspaper"), o("newsletters", "Email newsletters")],
    improve: [o("less_noise", "Less noise"), o("trusted", "Trusted sources"), o("local", "More local news"), o("alerts", "Alerts on my topics"), o("balanced", "Balanced viewpoints"), o("time", "Less time")],
  },
  {
    code: "travel", name: "Travel", icon: "✈️", question: "How do you plan and book trips today?",
    tools: [o("airline_sites", "Airline & hotel sites"), o("expedia", "Expedia / Booking.com"), o("google", "Google Flights"), o("agent", "A travel agent"), o("credit_card", "Credit card travel portal")],
    improve: [o("prices", "Better prices"), o("time", "Less planning time"), o("itinerary", "One itinerary"), o("disruptions", "Help when plans change"), o("points", "Use points well")],
  },
  {
    code: "investing", name: "Investing", icon: "📈", question: "How do you follow your investments today?",
    tools: [o("broker_app", "My brokerage's app"), o("yahoo", "Yahoo Finance / Google Finance"), o("spreadsheet", "A spreadsheet"), o("tv", "Financial TV & news"), o("advisor", "My advisor's reports")],
    improve: [o("one_view", "All accounts in one view"), o("alerts", "Timely alerts"), o("plain_english", "Plain-English research"), o("earnings", "Earnings recaps"), o("time", "Less time")],
  },
  {
    code: "legal", name: "Legal", icon: "⚖️", question: "How do you handle legal paperwork today?",
    tools: [o("paper", "Paper files"), o("email", "Email folders"), o("cloud", "Google Drive / Dropbox"), o("lawyer", "My lawyer keeps it"), o("none", "Nothing organized")],
    improve: [o("understand", "Understand my documents"), o("deadlines", "Never miss a deadline"), o("one_place", "Everything in one place"), o("find_lawyer", "Find the right lawyer"), o("costs", "Know the costs up front")],
  },
  {
    code: "security", name: "Home security", icon: "🔐", question: "How is your home secured today?",
    tools: [o("cameras", "Cameras & doorbell"), o("alarm", "A monitored alarm"), o("locks", "Smart locks"), o("diy", "DIY system (SimpliSafe, Ring Alarm)"), o("none", "Nothing yet")],
    improve: [o("one_feed", "One feed for every device"), o("false_alarms", "Fewer false alarms"), o("codes", "Know who has access"), o("away", "Better coverage when away"), o("accounts", "Safer accounts")],
  },
  {
    code: "home", name: "Smart home", icon: "🏠", question: "How do you control your smart home today?",
    tools: [o("home_assistant", "Home Assistant"), o("alexa", "Alexa"), o("google", "Google Home"), o("apple", "Apple Home"), o("smartthings", "SmartThings"), o("many_apps", "A different app for everything")],
    improve: [o("one_app", "One app for everything"), o("automations", "Automations that work"), o("local", "Works without the internet"), o("energy", "Lower energy use"), o("reliable", "Fewer breakages")],
  },
  {
    code: "shopping", name: "Shopping", icon: "🛒", question: "How do you shop today?",
    tools: [o("amazon", "Mostly Amazon"), o("big_box", "Big-box stores"), o("in_store", "In store"), o("coupon_apps", "Coupon & cash-back apps"), o("mix", "A mix of everything")],
    improve: [o("prices", "Lower prices"), o("compare", "Easier comparing"), o("returns", "Returns tracked"), o("restock", "Never run out"), o("subscriptions", "Fewer forgotten subscriptions")],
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

/** The systems an onboarding asks about. */
export function systemsFor(def: Pick<IndustryDef, "systems">): SystemDef[] {
  const codes = (def.systems as SystemCode[] | undefined) ?? BUSINESS_SYSTEMS;
  return codes.map((c) => SYSTEMS.find((s) => s.code === c)).filter((s): s is SystemDef => !!s);
}

/** The goals an onboarding offers. */
export const goalsFor = (def: Pick<IndustryDef, "goals">): Option[] => def.goals ?? GOALS;
