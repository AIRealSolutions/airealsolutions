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

  // Shared, from the five business systems
  if (getIndustry(a.industry).track === "business") {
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
    case "privacy_tools":
      push({ key: "brokers", title: "Get your home address offline", why: "People-search sites sell your address and phone; removal requests take them down and re-scans keep them down.", impact: "high", packages: [] });
      if (has(a, "concerns", "scams") || a.systems.privacy.improve.includes("scam_calls")) push({ key: "scams", title: "Stop the scam calls and texts", why: "Suspicious calls and texts are screened and explained before anyone falls for them.", impact: "high", packages: ["pv_scam_shield"] });
      if (has(a, "concerns", "identity") || !has(a, "already", "credit_freeze")) push({ key: "identity", title: "Freeze your credit and watch your identity", why: "A credit freeze is free and stops most new-account fraud; we walk you through it.", impact: "medium", packages: ["pv_identity_guard"] });
      if (has(a, "protect", "kids") || has(a, "concerns", "kids_online")) push({ key: "kids", title: "Safer devices for the kids", why: "Age-right settings and a weekly summary for parents.", impact: "medium", packages: ["pv_kids_safety"] });
      if (has(a, "protect", "parents")) push({ key: "parents", title: "Protect your parents from scams", why: "Seniors are the top target for phone and gift-card scams; a phone assistant and family alerts help.", impact: "high", packages: ["pv_scam_shield", "voice_assistant", "family_sharing"] });
      break;
    case "scheduling_tools":
      if (has(a, "whose", "family") || has(a, "week", "kids")) push({ key: "family", title: "Carpools and practices handled", why: "School and team emails become calendar events with who's driving.", impact: "high", packages: ["sc_family_coordinator", "family_sharing"] });
      if (has(a, "pain", "back_and_forth") || has(a, "week", "meetings")) push({ key: "meetings", title: "End the back-and-forth", why: "A booking link plus an agent that finds the time by email.", impact: "high", packages: ["sc_meeting_agent"] });
      if (has(a, "pain", "forgetting")) push({ key: "reminders", title: "Reminders that reach you", why: "Text alerts so nothing slips.", impact: "medium", packages: ["text_alerts"] });
      break;
    case "elder_care":
      if (has(a, "living", "alone") || has(a, "needs", "checkins")) push({ key: "checkins", title: "A daily check-in call", why: "A friendly call every day, with family alerted if something seems wrong.", impact: "high", packages: ["ec_checkin_calls"] });
      if (has(a, "careTeam", "siblings")) push({ key: "siblings", title: "Share the load with your siblings", why: "Everyone sees the calendar, signs up for visits and gets a weekly update.", impact: "high", packages: ["family_sharing", "ec_family_updates"] });
      if (has(a, "needs", "bills")) push({ key: "bills", title: "Bills and mail under control", why: "Nothing missed, nothing paid twice, scam mail flagged.", impact: "medium", packages: ["ec_bills_mail"] });
      if (has(a, "careTeam", "paid")) push({ key: "caregivers", title: "Caregiver hours and costs, shared fairly", why: "Shifts, timesheets and a cost split among the family.", impact: "medium", packages: ["ec_caregiver_pay"] });
      push({ key: "benefits", title: "Benefits they may be missing", why: "Medicare, Medicaid, VA and local NC programs checked.", impact: "medium", packages: ["ec_benefits_finder"] });
      break;
    case "news_tools":
      if (has(a, "topics", "nc_politics") || has(a, "topics", "national")) push({ key: "bills", title: "Know before the vote", why: "Bills on your topics tracked with plain-English summaries and how your legislators voted.", impact: "high", packages: ["nw_bill_tracker"] });
      if (has(a, "format", "audio")) push({ key: "audio", title: "Listen on the drive", why: "Your briefing as a private podcast.", impact: "medium", packages: ["nw_audio_briefing"] });
      if (has(a, "balance", "both_sides")) push({ key: "views", title: "See every side", why: "Big stories from several outlets, side by side.", impact: "medium", packages: ["nw_compare_views"] });
      break;
    case "email_management":
      if (has(a, "help", "drafts") || has(a, "volume", "150_400") || has(a, "volume", "400_plus")) push({ key: "replies", title: "Replies drafted for you", why: "Drafts in your voice, ready to approve and send.", impact: "high", packages: ["em_reply_agent"] });
      if (has(a, "help", "follow_up")) push({ key: "followups", title: "Nothing waiting forever", why: "A waiting-for list with gentle follow-ups.", impact: "medium", packages: ["em_follow_up"] });
      if (has(a, "clutter", "receipts") || has(a, "help", "attachments")) push({ key: "receipts", title: "Receipts ready for tax time", why: "Receipts and bills pulled into one report each month.", impact: "medium", packages: ["em_receipts"] });
      break;
    case "travel_agent":
      if (has(a, "help", "disruptions") || has(a, "trips", "business") || has(a, "how_often", "monthly") || has(a, "how_often", "weekly")) push({ key: "disruptions", title: "Help when flights change", why: "Live alerts, rebooking options and compensation claims drafted for you.", impact: "high", packages: ["tr_disruption_help"] });
      if (has(a, "help", "points") || a.industryAnswers.loyalty?.toString().trim()) push({ key: "points", title: "Make your points go further", why: "Your balances in one place and the best award options for each trip.", impact: "medium", packages: ["tr_points_optimizer"] });
      if (has(a, "trips", "group") || has(a, "trips", "family")) push({ key: "group", title: "Group trips without the group text", why: "Polls, a shared itinerary and who-owes-what.", impact: "medium", packages: ["tr_group_trips", "family_sharing"] });
      break;
    case "stock_agent":
      push({ key: "one_view", title: "All your accounts in one view", why: "A read-only connection shows your holdings and allocation across brokerages.", impact: "high", packages: ["st_portfolio_sync"] });
      if (has(a, "help", "earnings")) push({ key: "earnings", title: "Earnings recaps the same day", why: "Reports and calls summarized for the companies you own.", impact: "medium", packages: ["st_earnings_agent"] });
      if (has(a, "help", "dividends") || has(a, "invest_in", "dividends")) push({ key: "dividends", title: "Dividends and cost basis ready for taxes", why: "Dividend calendar, tax lots and a year-end export.", impact: "medium", packages: ["st_dividends_taxes"] });
      if (has(a, "experience", "club")) push({ key: "club", title: "A briefing for your investment club", why: "A shared watchlist and a meeting packet each month.", impact: "medium", packages: ["st_club_briefing"] });
      break;
    case "shopping_agent":
      if (has(a, "help", "reviews") || has(a, "shop_for", "electronics")) push({ key: "reviews", title: "Know which reviews to trust", why: "Real pros and cons, fake-review warnings and recall checks.", impact: "medium", packages: ["sh_review_check"] });
      if (has(a, "help", "restock") || has(a, "shop_for", "household") || has(a, "shop_for", "groceries")) push({ key: "restock", title: "Never run out of the basics", why: "A restock list built from what you use, ready to approve.", impact: "high", packages: ["sh_restock"] });
      if (has(a, "help", "gifts") || has(a, "shop_for", "gifts")) push({ key: "gifts", title: "Gifts handled ahead of time", why: "A gift calendar with ideas in your budget and order-by reminders.", impact: "medium", packages: ["sh_gifts"] });
      if (has(a, "help", "subscriptions")) push({ key: "subs", title: "Cut forgotten subscriptions", why: "Every subscription and auto-ship found, with help canceling.", impact: "high", packages: ["sh_subscriptions"] });
      break;
    case "legal_agent":
      if (has(a, "urgency", "court_soon") || has(a, "urgency", "notice")) push({ key: "lawyer_now", title: "Talk to a lawyer this week", why: "With a court date or notice, a licensed attorney can tell you your options; we'll help you find one and bring a one-page summary.", impact: "high", packages: [] });
      if (has(a, "matters", "contract") || has(a, "matters", "lease") || has(a, "help", "explain")) push({ key: "contracts", title: "Know what you're signing", why: "A clause-by-clause explanation with unusual terms flagged and questions to ask.", impact: "high", packages: ["lg_contract_explainer"] });
      if (has(a, "matters", "small_claims") || has(a, "matters", "debt")) push({ key: "small_claims", title: "Walk into small claims prepared", why: "Your timeline, evidence and filing checklist organized for magistrate court.", impact: "high", packages: ["lg_small_claims"] });
      if (has(a, "matters", "estate")) push({ key: "estate", title: "Get the estate papers attorney-ready", why: "What an estate attorney needs, gathered once, plus a family emergency binder.", impact: "medium", packages: ["lg_estate_organizer", "family_sharing"] });
      if (has(a, "help", "letters")) push({ key: "letters", title: "Letters drafted for your review", why: "Dispute and response letters from your facts, reviewed by you before anything is sent.", impact: "medium", packages: ["lg_letters"] });
      break;
    case "security_agent":
      if (has(a, "worries", "away") || has(a, "help", "away_mode")) push({ key: "away", title: "Feel safe while you travel", why: "A daily all-clear, lights on schedules and a contact for alerts.", impact: "high", packages: ["hs_away_mode"] });
      if (has(a, "worries", "hacked") || has(a, "help", "accounts")) push({ key: "accounts", title: "Lock down your accounts", why: "Two-step sign-in and a password manager stop most account takeovers.", impact: "high", packages: ["hs_account_guard"] });
      if (has(a, "who", "kids") || has(a, "who", "parent")) push({ key: "checkin", title: "Know they got home safe", why: "Arrival notices and no-activity alerts, with their consent.", impact: "high", packages: ["hs_family_checkin", "family_sharing"] });
      if (has(a, "devices", "nothing")) push({ key: "plan", title: "Start with the right equipment", why: "A room-by-room plan for your budget and a local installer.", impact: "medium", packages: ["hs_install_plan"] });
      break;
    case "home_automation":
      if (has(a, "automate", "energy") || has(a, "devices", "solar") || has(a, "devices", "ev")) push({ key: "energy", title: "Cut the power bill", why: "See where energy goes and shift loads to cheaper hours.", impact: "high", packages: ["ha_energy"] });
      if (has(a, "devices", "speakers")) push({ key: "voice", title: "Voice control that stays home", why: "Local voice commands without sending audio to the cloud.", impact: "medium", packages: ["ha_voice"] });
      if (has(a, "automate", "guests")) push({ key: "rental", title: "Guest and rental mode", why: "Codes per booking, thermostat limits and a reset after checkout.", impact: "medium", packages: ["ha_rental_mode"] });
      if (has(a, "hardware", "need") || has(a, "ha_status", "none")) push({ key: "hardware", title: "Get the right hub and parts", why: "A parts list and a local installer if you want one.", impact: "medium", packages: ["ha_install_visit"] });
      break;
    case "personal_assistant":
      if (has(a, "areas", "bills")) push({ key: "bills", title: "Bills paid on time, subscriptions trimmed", why: "Every bill on a calendar and the subscriptions you forgot about found.", impact: "high", packages: ["pa_bills"] });
      if (has(a, "areas", "household")) push({ key: "household", title: "The house on a schedule", why: "Maintenance, warranties and service appointments handled.", impact: "medium", packages: ["pa_household"] });
      if (has(a, "role", "executive") || has(a, "role", "me_business")) push({ key: "human", title: "A real assistant for what AI can't do", why: "Five hours a month of human help for calls and tasks.", impact: "medium", packages: ["pa_human_hours"] });
      break;
    case "re_investor":
      if (has(a, "strategies", "str") || has(a, "platforms", "airbnb") || has(a, "platforms", "vrbo")) {
        push({ key: "str_sync", title: "Every booking on one calendar", why: "Airbnb, VRBO and direct bookings synced — no double bookings.", impact: "high", packages: ["ri_str_sync"] });
        push({ key: "str_ops", title: "Guests answered and turnovers on time", why: "Check-in messages any hour and cleaners scheduled from every checkout.", impact: "high", packages: ["ri_guest_messaging", "ri_turnovers"] });
        push({ key: "pricing", title: "Earn more per night", why: "Rates that follow events and seasons, within your limits.", impact: "medium", packages: ["ri_str_pricing"] });
      }
      if (has(a, "strategies", "ltr") || has(a, "strategies", "mtr")) {
        push({ key: "rent", title: "Rent collected without chasing", why: "Autopay, reminders and late fees within NC limits.", impact: "high", packages: ["ri_rent_collection"] });
        push({ key: "repairs", title: "Repairs handled, costs by property", why: "Photo requests, vendor dispatch on approval, costs posted automatically.", impact: "medium", packages: ["ri_maintenance"] });
        push({ key: "leasing", title: "Fill vacancies with the right tenants", why: "Listings, self-scheduled showings, consistent screening and e-signed leases.", impact: "medium", packages: ["ri_leasing", "ri_tenant_screening"] });
      }
      if (has(a, "strategies", "hud") || has(a, "strategies", "flips") || has(a, "strategies", "brrrr")) push({ key: "deals", title: "Know the numbers before you bid", why: "HUD and foreclosure matches with a deal sheet in minutes.", impact: "high", packages: ["ri_deal_analyzer", "ri_hud_deal_alerts"] });
      break;
    case "barbershop":
      if (has(a, "walkins", "walk_ins") || has(a, "walkins", "both")) push({ key: "waitlist", title: "No more crowded waiting area", why: "Walk-ins join the line from their phone and get a text when they're next.", impact: "high", packages: ["bb_walkin_waitlist"] });
      if (has(a, "noShows", "high") || has(a, "noShows", "medium")) push({ key: "deposits", title: "Protect your prime-time chairs", why: "Deposits or a card on file for busy times end most no-shows.", impact: "high", packages: ["bb_no_show_deposits", "sms_reminders"] });
      push({ key: "rebook", title: "Regulars rebook on time", why: "Each client gets a text when they're due for their next cut and books in one tap.", impact: "high", packages: ["bb_rebook_agent"] });
      push({ key: "memberships", title: "Monthly revenue from memberships", why: "Cut plans on autopay keep regulars in your chair.", impact: "medium", packages: ["bb_memberships"] });
      if (has(a, "model", "booth_rent") || has(a, "model", "mix")) push({ key: "booth", title: "Booth rent and payouts without the math", why: "Rent invoiced automatically and tips and commissions split for you.", impact: "medium", packages: ["bb_booth_rent"] });
      break;
    case "car_detailing":
      push({ key: "quotes", title: "Quote without the back-and-forth", why: "Vehicle size, condition and photos up front, so customers book at a real price.", impact: "high", packages: ["cd_instant_quote"] });
      if (has(a, "setup", "mobile") || has(a, "setup", "both")) {
        push({ key: "routes", title: "Less driving, more detailing", why: "Jobs grouped by area with drive time built into booking.", impact: "high", packages: ["cd_route_planner"] });
        push({ key: "weather", title: "Rain days handled for you", why: "Customers are offered new times before the forecast turns.", impact: "medium", packages: ["cd_weather_reschedule"] });
      }
      push({ key: "plans", title: "Turn one-time details into monthly revenue", why: "Maintenance wash plans after every detail or coating, on autopay.", impact: "high", packages: ["cd_maintenance_plans"] });
      if (has(a, "services", "fleet")) push({ key: "fleet", title: "Win fleet and dealer accounts", why: "Recurring fleet days, per-vehicle records and one monthly invoice.", impact: "medium", packages: ["cd_fleet_accounts"] });
      break;
    case "cleaning_service":
      push({ key: "quotes", title: "Book without a phone call", why: "Instant quotes by home size and extras, booked and paid online.", impact: "high", packages: ["cl_instant_quote"] });
      push({ key: "crew", title: "Every crew knows every home", why: "Today's homes, codes, notes and checklists with photo proof.", impact: "high", packages: ["cl_crew_app"] });
      if (has(a, "services", "str")) push({ key: "turnovers", title: "Turnovers synced from host calendars", why: "Airbnb and VRBO checkouts become jobs automatically.", impact: "high", packages: ["cl_turnover_sync"] });
      if (has(a, "recurringShare", "most") || has(a, "recurringShare", "half")) {
        push({ key: "quality", title: "Keep recurring clients longer", why: "A quick rating after every clean catches problems before a cancellation.", impact: "medium", packages: ["cl_quality_check"] });
        push({ key: "callouts", title: "Call-outs without chaos", why: "Homes reassigned and clients offered new times automatically.", impact: "medium", packages: ["cl_callout_cover"] });
      }
      break;
    case "debris_removal":
      push({ key: "quotes", title: "Price the pile from photos", why: "A load-size estimate and price range you approve before you roll a truck.", impact: "high", packages: ["dr_photo_quote"] });
      if (has(a, "services", "dumpsters")) push({ key: "dumpsters", title: "Every dumpster tracked and billed", why: "Days left, swaps and extra-day fees billed automatically.", impact: "high", packages: ["dr_dumpster_tracker"] });
      push({ key: "routes", title: "Fuller trucks, fewer dump runs", why: "Same-day jobs slotted into routes that fill the truck.", impact: "medium", packages: ["dr_route_loads"] });
      if (has(a, "services", "yard") || has(a, "customers", "government")) push({ key: "storm", title: "Ready for storm season", why: "A storm waitlist, priority triage and mass updates when the calls flood in.", impact: "high", packages: ["dr_storm_mode"] });
      push({ key: "disposal", title: "Know your profit per load", why: "Tipping fees, tonnage and donations logged on every job.", impact: "medium", packages: ["dr_disposal_ledger"] });
      break;
    case "landscaping":
      push({ key: "routes", title: "Tighter routes, more lawns per day", why: "Recurring properties grouped by crew and day, with revenue per hour.", impact: "high", packages: ["ls_route_optimizer"] });
      push({ key: "rain", title: "Rain days that reschedule themselves", why: "The schedule moves forward and every customer gets a text.", impact: "high", packages: ["ls_rain_delay"] });
      push({ key: "upsell", title: "Sell the season, not just the mow", why: "Aeration, mulch, cleanups and treatments offered in the right week.", impact: has(a, "services", "cleanups") || has(a, "services", "treatments") ? "high" : "medium", packages: ["ls_seasonal_upsell"] });
      if (has(a, "services", "design_install") || has(a, "services", "hardscape")) push({ key: "design", title: "Install estimates signed online", why: "Measurements, takeoffs and good-better-best proposals with a deposit.", impact: "high", packages: ["ls_design_estimates"] });
      if (has(a, "services", "treatments")) push({ key: "applications", title: "Application records ready for inspection", why: "Every treatment logged with product, rate and license.", impact: "medium", packages: ["ls_application_log"] });
      break;
    case "sales_rep":
      push({ key: "reorders", title: "Catch every reorder", why: "Each account's buying rhythm is watched, so you call before they run out.", impact: "high", packages: ["sr_reorder_agent"] });
      if (has(a, "sellModel", "indep_rep") || has(a, "sellModel", "company_rep")) {
        push({ key: "commissions", title: "Get paid every commission you earned", why: "Orders matched against manufacturer statements, short-pays flagged.", impact: "high", packages: ["sr_commission_tracker"] });
        push({ key: "routes", title: "Cover the territory in fewer miles", why: "Weekly calls planned by area, with overdue accounts first.", impact: "medium", packages: ["sr_route_planner"] });
      }
      push({ key: "ordering", title: "Let accounts order without calling", why: "A catalog with their pricing, routed to the right manufacturer.", impact: "medium", packages: ["sr_order_portal"] });
      if (has(a, "sellModel", "direct_sales")) push({ key: "events", title: "Fuller parties and demos", why: "RSVPs, host rewards and follow-up for everyone who came.", impact: "high", packages: ["sr_event_manager"] });
      break;
    case "retail_store":
      push({ key: "in_stock", title: "Show what's on the shelf online", why: "One inventory for the register and website, so shoppers see what's in stock.", impact: "high", packages: ["rt_pos_sync", "rt_local_pickup"] });
      push({ key: "loyalty", title: "Bring shoppers back", why: "Points, VIP tiers and birthday rewards tied to the register.", impact: "high", packages: ["rt_loyalty"] });
      push({ key: "reorders", title: "Never run out of best sellers", why: "Draft purchase orders before the shelf is empty.", impact: "medium", packages: ["rt_reorder_alerts"] });
      if (!has(a, "events", "never")) push({ key: "events", title: "Fill the store for every event", why: "Event pages, RSVPs, reminders and posts.", impact: "medium", packages: ["rt_event_promoter"] });
      break;
    case "pet_sitting":
      push({ key: "reports", title: "Visit reports owners love", why: "Check-ins, photos and a note after every visit, sent automatically.", impact: "high", packages: ["ps_visit_reports"] });
      push({ key: "onboarding", title: "New clients ready before the first visit", why: "Meet-and-greet booking, signed agreements and vaccine records online.", impact: "medium", packages: ["ps_meet_greet", "ps_pet_profiles"] });
      if (has(a, "holidays", "overbooked") || has(a, "holidays", "full")) push({ key: "holidays", title: "Holidays booked early, cancellations refilled", why: "Holiday rates, early windows and a waitlist.", impact: "high", packages: ["ps_holiday_planner"] });
      if (!has(a, "team", "solo")) push({ key: "sitters", title: "Sitters scheduled and paid without spreadsheets", why: "Visits by area and availability, with pay calculated.", impact: "high", packages: ["ps_sitter_schedule"] });
      break;
    case "consignment":
      push({ key: "portal", title: "Stop the \"what sold?\" calls", why: "Consignors check items, sales and balance themselves.", impact: "high", packages: ["cs_consignor_portal"] });
      push({ key: "intake", title: "Intake in half the time", why: "Photo intake, suggested prices and printed tags.", impact: "high", packages: ["cs_intake_tags"] });
      push({ key: "markdowns", title: "Inventory that keeps moving", why: "Markdowns by age and expiration notices sent for you.", impact: "medium", packages: ["cs_markdowns"] });
      push({ key: "online", title: "Sell your best pieces online too", why: "One-click listings, held when they sell in store.", impact: "medium", packages: ["cs_online_listings"] });
      push({ key: "payouts", title: "Payouts and 1099s that add up", why: "Splits, payouts and year-end totals by consignor.", impact: "medium", packages: ["cs_payout_ledger"] });
      break;
    case "ecommerce":
      push({ key: "carts", title: "Recover abandoned carts", why: "Reminders in your voice bring back shoppers who almost bought.", impact: "high", packages: ["es_cart_recovery"] });
      if (((a.industryAnswers.platforms as string[] | undefined) ?? []).filter((x) => x !== "none").length > 1) push({ key: "inventory", title: "Never oversell again", why: "One inventory across your site and every marketplace.", impact: "high", packages: ["es_inventory_sync"] });
      if (has(a, "fulfillment", "self") || has(a, "fulfillment", "mix")) push({ key: "shipping", title: "Ship without copy-and-paste", why: "Labels, slips and tracking updates, with order-status questions answered.", impact: "high", packages: ["es_shipping"] });
      if (has(a, "goal", "launch") || has(a, "goal", "conversion")) push({ key: "pages", title: "Product pages that sell", why: "Descriptions and SEO titles drafted from your notes.", impact: "medium", packages: ["es_product_pages"] });
      if (has(a, "goal", "repeat")) push({ key: "subscriptions", title: "Turn buyers into subscribers", why: "Subscribe-and-save and reorder reminders.", impact: "high", packages: ["es_subscriptions"] });
      break;
    case "social_builder":
      push({ key: "content", title: "A full calendar without the grind", why: "A month of posts for every platform, drafted for your approval.", impact: "high", packages: ["sm_content_engine"] });
      push({ key: "inbox", title: "Turn comments and DMs into leads", why: "Common replies handled in your voice, leads tagged for follow-up.", impact: "medium", packages: ["sm_inbox_agent"] });
      if (has(a, "monetize", "brand_deals")) push({ key: "deals", title: "Brand deals run like a business", why: "Rates, contracts, deliverables and disclosures in one place.", impact: "high", packages: ["sm_brand_deals"] });
      if (has(a, "role", "manager")) push({ key: "reports", title: "Client reports in minutes", why: "Branded monthly reports for every client.", impact: "high", packages: ["sm_client_reports"] });
      if (has(a, "platforms", "youtube") || has(a, "platforms", "tiktok")) push({ key: "repurpose", title: "One video, every platform", why: "Long videos cut into captioned shorts and carousels.", impact: "medium", packages: ["sm_repurpose"] });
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
