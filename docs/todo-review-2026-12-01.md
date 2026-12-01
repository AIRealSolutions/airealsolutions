# Todo review against the code — 2026-12-01

A one-time review of every business's GitHub repo (default branch) against its open Office tasks and readiness checklist items.
Only items with concrete evidence in the code were changed. Unmerged branches did not count.

| Business | Open before | → done | → doing |
|---|---|---|---|
| AI Real Solutions | 50 | 0 | 4 |
| Golf Buddy | 45 | 0 | 9 |
| SignForge | 84 | 0 | 0 |
| VirtualClerk.ai | 45 | 0 | 11 |
| USAHUDHomes.com | 19 | 1 | 10 |
| FindANCHome.com | 19 | 1 | 8 |
| Fat Daddy Floors | 19 | 0 | 0 |
| Northwood Cemetery | 19 | 0 | 7 |
| NC 4th of July Festival | 19 | 0 | 6 |
| Take the Time | 19 | 0 | 1 |
| John N. Smith Digital Archive | 19 | 0 | 0 |
| CemeteryBuilder.ai | 64 | – | – |
| NCIssues.com | 42 | – | – |
| ElectionAgents.com | 45 | – | – |
| Lightkeeper Realty | 19 | – | – |

Not reviewed: **CemeteryBuilder.ai** (its GitHub repo is empty), **NCIssues.com**, **ElectionAgents.com** and **Lightkeeper Realty** (no repo linked).

From now on, use **Office → Incubator → (business) → Repo sync** to repeat this for any business.

## AI Real Solutions

Repo: `airealsolutions (default branch main @ 3a81b88)`

Next.js 16 App Router site for airealsolutions.com combining the public marketing site (home, services, products, about, contact, build), the Factory (customer project builder with credits, Supabase auth, GitHub/Vercel/Supabase provisioning, previews), the Office back office (agenda, CRM, billing/quotes/invoices with Stripe Checkout and webhook, accounting, Incubator with readiness checklists, Content Studio, Assistant) and Golf Buddy at /golf. It is well along: ~37 merged PRs, Supabase schema in docs/*.sql with row-level security enabled on essentially every table, Vercel crons, Resend email; still missing legal pages, analytics, error monitoring, published pricing, tests and user docs.

- **Product website or landing page** → doing: Marketing site live in code: app/page.tsx, app/services, app/products, app/about, app/contact (ContactForm posts to /api/office/leads), app/build and app/factory. No published pricing or license/buy terms yet, so not done.
- **Billing set up** → doing: Office billing (price list, quotes, invoices) app/office/billing, app/lib/office/billing.ts; public pay page app/pay/[token] with Stripe Checkout; signature-verified webhook app/api/stripe/webhook (commit d9061a9). Actual products/prices and live Stripe keys can't be confirmed from code.
- **Security and privacy review** → doing: RLS enabled on all tables in docs/factory-*.sql, docs/office-*.sql, docs/golfbuddy-*.sql (loops: alter table ... enable row level security + admin policies, revoke from anon); only NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY/SITE_URL exposed to browser; docs/resend-supabase-auth.md forbids secrets in NEXT_PUBLIC vars. No written review document, so not done.
- **MVP is feature-complete for the first buyers** → doing: Core workflows built and merged: Factory project builder/credits/provisioning (#18-#36), Office phases 0-8 (#22-#28, docs/back-office-plan.md says phases 0-8 live/built), Stripe pay (#22). No QA/test suite or sign-off evidence, so doing only.

## Golf Buddy

Repo: `AIRealSolutions/airealsolutions (app/golf, docs/golfbuddy-*.sql) + AIRealSolutions/golfbuddy (legacy, never built)`

Golf Buddy is a mobile-first group golf scoring app at airealsolutions.com/golf inside the main Next.js 16 site: Wolf and Team Points (Dots) scorecards, round recaps with sharing, leaderboard, player profiles and stats, GPS shot tracking and course maps, a group PIN gate, player sign-in and an admin panel, backed by the golfbuddy schema in the shared Supabase project (16 'Golf Buddy:' commits, #2-#17). The older standalone golfbuddy repo is an unfinished Vite/Express Wolf scorecard with no package.json and a committed service-role JWT in BUSINESS-SETUP.md. docs/golfbuddy-feature-plan.md frames it as a free community/promo tool, not a commercial product line, so no pricing, legal pages, billing, licensing or sales material exists.

- **MVP is feature-complete for the first buyers** → doing: Core group workflows built and live: app/golf/wolf, app/golf/points, app/golf/rounds/[id], app/golf/leaderboard, app/golf/players, app/golf/stats, app/golf/me, app/golf/admin (commits 2a2605f..003ff23). No buyer/licensee features (pricing, multi-tenant), so not done.
- **Security and privacy review** → doing: docs/golfbuddy-database.sql drops public-read policies on legacy tables, enables RLS with no policies on new tables, access only via SECURITY DEFINER public.golf_* functions with revoke/grant; PIN gate (docs/golfbuddy-pin-gate.sql, app/golf/PinGate.tsx), hashed PINs/login codes and attempt throttling (golfbuddy-admin.sql, golfbuddy-player-login.sql). No review doc; service-role JWT still committed in golfbuddy/BUSINESS-SETUP.md (plan says rotate).
- **Data protection checked** → doing: Feature plan identifies players' email/phone as personal data; docs/golfbuddy-database.sql removes 'Allow public read' on golfbuddy.players/matches/games/scores; whole site behind group PIN (commit d9d7bf1). Legacy tables holes/match_players/yearly_leaderboards/game_results have no RLS enable in golfbuddy/db-schema-golfbuddy.sql; no formal check documented.
- **Secrets and keys set in production only** → doing: Current app uses only the publishable key + env vars (app/golf/lib/api.ts NEXT_PUBLIC_SUPABASE_*); no secret key in app/golf. But the service-role JWT is committed in the public legacy repo (golfbuddy/BUSINESS-SETUP.md, commit 2b115c9); rotation not evidenced.
- **Production database with backups** → doing: Production Supabase golfbuddy schema with migrations in docs/golfbuddy-*.sql and RLS on all new tables (rounds, round_players, round_holes, settings, pin_attempts, player_sessions, player_login_attempts). Backups not confirmed; RLS on some legacy tables not shown.
- **Production hosting and deploys** → doing: Deployed as part of the airealsolutions Next.js site on Vercel (vercel.json at repo root; feature plan 'one codebase, one Vercel project'; PR-merged commits #2-#17; commit 401d30e shares the public airealsolutions.com link). Preview-deploy setup not documented in repo.
- **SEO and sharing basics** → doing: Title template/description in app/golf/layout.tsx, per-page metadata (all golf pages), generateMetadata on rounds/[id] and players/[name], /golf and /golf/leaderboard in app/sitemap.ts, share button (rounds/[id]/ShareButton.tsx). No golf OG image (planned opengraph-image.tsx absent) or Search Console evidence.
- **Product website or landing page** → doing: Landing page app/golf/page.tsx explains the app and starts rounds; no pricing or how-to-buy/license content.
- **Launch scope agreed and signed off** → doing: docs/golfbuddy-feature-plan.md defines phased scope (Phases 0-4) but section 5 'Decisions needed from Marc' is still open; no sign-off recorded.

## SignForge

Repo: `AIRealSolutions/signforge (signforge, branch main @ 9564447)`

SignForge is an early-stage production/business system for sign, screen-print and dye-sublimation shops: a Next.js app (apps/web) with a landing page and front-end-only Dashboard, Customers, Quotes, Design Studio, template library and Virtual Cutter simulator pages using hard-coded sample data, plus a Rust Linux/Raspberry Pi engine (engine/) that queues production-job JSON in SQLite. There is no database/Supabase, auth, billing, email, analytics, legal pages or tests yet (customers page says 'The form is visual only until Supabase is connected'); deployment is a vercel.json monorepo config. It is a prototype, far from sale-ready.

- No changes: nothing open is proven done by the code yet.

## VirtualClerk.ai

Repo: `virtualclerk (AIRealSolutions/virtualclerk, branch master)`

Multi-tenant Next.js 14 + Supabase + OpenAI SaaS that acts as an AI clerk for local governments, nonprofits and boards: meetings/agendas, AI minutes and action items, committees, tasks, calendar with Google sync, documents library, per-org settings and a public transparency portal. Phases 1-6 of agent/PLAN.md are built; document upload, motions/votes, minutes approval, user management, email notifications and Stripe billing are still unbuilt. agent/PROGRESS.md (2026-03-19) says it is deployed on Vercel at virtualclerk.ai with auto-deploy from master.

- **Security and privacy review** → doing: supabase/rls.sql enables RLS on all 16 schema.sql tables, and each of the 3 migrations enables RLS on its new table; SUPABASE_SERVICE_ROLE_KEY/OPENAI_API_KEY only used in API routes, server pages and src/lib/org-settings.ts (no 'use client' files). No review doc; PROGRESS.md notes an unpatched next@14.2.16 vulnerability.
- **Data protection checked** → doing: Role-based access (org_admin/clerk/board_member/etc.) enforced via RLS helper functions in supabase/rls.sql; public data limited to /public/[org] portal. No formal personal-data audit.
- **Production database with backups** → doing: supabase/schema.sql + rls.sql (RLS on every table) marked applied in agent/PROGRESS.md; 2 migrations (calendar_and_tasks, organization_settings) listed as not yet applied; backups not confirmed.
- **Secrets and keys set in production only** → doing: .env.local.example + README say keys go in Vercel env vars; secrets read server-side only. But per-org OpenAI/Google keys are stored in the organization_settings DB table (supabase/migrations/organization_settings.sql, src/app/api/settings/route.ts).
- **Production hosting and deploys** → doing: agent/PROGRESS.md: 'Host: Vercel (auto-deploys on push to master)', Live https://virtualclerk.ai; vercel.json with cron. Preview deploys not documented/verified.
- **Product website or landing page** → doing: src/app/page.tsx landing page with hero, features and 'Start free trial' -> /register; no pricing or licensing info.
- **SEO and sharing basics** → doing: src/app/layout.tsx sets title and description metadata; no sitemap, robots, or OG images.
- **MVP is feature-complete for the first buyers** → doing: agent/PLAN.md phases 1-6 complete (meetings, agendas, AI minutes, committees, tasks, calendar, settings); phases 7-12 (document upload, motions/votes, minutes approval, user mgmt, email, billing) open.
- **Launch features complete** → doing: Same as MVP: core routes under src/app/[org]/ and src/app/api/ built; document upload, votes, minutes approval, email unbuilt (agent/PROGRESS.md 'Up Next').
- **User guide and admin documentation** → doing: README.md covers setup, deploy, roles/permissions table and public portal; agent/PLAN.md documents modules and env vars. No end-user guide.
- **Repeatable deployment for each customer** → doing: Multi-tenant design: organizations/organization_users tables, org-scoped [org] routes, RLS by organization_id, onboarding creates a workspace (src/app/api/onboarding/route.ts), per-org API keys.

## USAHUDHomes.com

Repo: `usahudhomes-app`

React/Vite single-page app on Vercel with Supabase backend: nationwide HUD home search, state/city landing pages, property detail pages with offer builder and price-cut projections, lead/referral CRM for admins and partner brokers (Broker Finder, NC Form 730 referral agreements), and an automated listing-video pipeline with YouTube/Google video SEO. Very far along and live in production (migrations noted as applied to production Oct 2026; ~500 commits, latest Nov 2026). Gaps visible in code: no privacy policy/terms pages, no analytics or error monitoring, no documented support process.

- **Production hosting and deploys** → done: vercel.json configures production build, rewrites, serverless functions (api/*.js) and daily crons; VERCEL_DEPLOYMENT_GUIDE.md documents production from main and preview deploys for other branches/PRs; history shows merged PRs deployed (e.g. 'Deploy mobile menu to production').
- **SEO and sharing basics** → doing: index.html title/description/OG/Twitter tags + JSON-LD; dynamic sitemap (api/sitemap.js via /sitemap.xml) and video sitemap; per-listing OG images (api/og-image.js) and bot meta (api/property-meta.js, api/geo-meta.js); public/robots.txt (commit 7cd84017). Google Search Console verification not found in repo.
- **Production database with backups** → doing: database/migration_rls_lockdown.sql ('Applied to production 2026-10-03. Enable RLS on every remaining table'), migration_users_rls.sql, migration_customers_consultations_lockdown.sql, migration_guard_rpc_functions.sql. Backups not confirmed in repo.
- **Data protection checked** → doing: Role-based RLS policies (admin/broker/assigned-broker) in database/migration_rls_lockdown.sql; users table locked against role self-promotion (commit cfebbc02); RLS-bypassing functions guarded (e7da615e, af551ef0); src/utils/addressPrivacy.js hides addresses until sign-in. No formal review doc.
- **Secrets and keys set in production only** → doing: Server keys (SUPABASE_SERVICE_KEY, RESEND_API_KEY, OPENAI_API_KEY, TWILIO_*, GMAIL_APP_PASS, CRON_SECRET) read from process.env in api/; only the Supabase anon key appears in client code/.env (decoded role=anon). Note: .env and public/test.html with anon key are committed; Vercel env setup not verifiable from code.
- **Email sending works** → doing: Email sending implemented via Gmail SMTP/nodemailer and Resend in api/notifications.js, api/leads.js, api/broker-finder.js; RESEND_EMAIL_SETUP.md covers domain verification; commits 2d9218f8 'Actually send email and texts to leads', 6c882565 visible delivery errors. Deliverability/domain verification not provable.
- **Domain and DNS live with HTTPS** → doing: Code uses https://www.usahudhomes.com as canonical (index.html OG/JSON-LD, sitemap, video pages); VERCEL_DEPLOYMENT_GUIDE.md has custom-domain DNS steps. DNS/cert state not provable from repo.
- **Go-live sign-off and rollback plan** → doing: DEPLOYMENT_CHECKLIST.md has a launch checklist and a Rollback Plan (promote previous Vercel deployment, restore Supabase backup), but it is written for the agent-onboarding feature, unchecked, and has no go-live date/sign-off.
- **Fast enough** → doing: Bundle work: dc4cdb91 (manualChunks, main bundle 865kB -> 484kB), f85a1f0f (charts off startup bundle), lazy() routes in src/App.jsx, optimized images in public/. No phone page-speed check recorded.
- **Tested on phone and desktop** → doing: Mobile fixes from real use: e55895f2 'Fix menus that wouldn't close on phones', 6902902c mobile menu, mobile Facebook share fixes (fd201e39, f874a885). No test plan/results doc.
- **Launch features complete** → doing: Core workflows built and running in production (search, property pages, offers, leads/referrals, broker portal, videos); TODO.md/todo.md still list unchecked end-to-end tests and items (e.g. referral detail view, test admin/broker workflow end-to-end).

## FindANCHome.com

Repo: `findanchome`

Next.js 16 + Supabase site for Lightkeeper Realty covering Southeastern NC (Onslow, Pender, New Hanover, Brunswick, Columbus): public pages for buyers/sellers/HUD/communities/lifestyle guides with Flexmls IDX search, plus a broker back office (leads, clients, listings and listing opportunities, deals pipeline and shared deal workspace, calendar, messaging, admin control center by department) and a client portal. Actively developed (115 commits, latest Nov 2026) with a security hardening pass and an accessibility pass done; no privacy/terms pages, analytics or error monitoring in code.

- **Accessibility basics** → done: Commit 43f347c 'Accessibility pass toward WCAG 2.1/2.2 AA': axe-core scan of 28 public routes at desktop and mobile widths went to zero failures; contrast fixes, skip link + main landmark, focus-visible ring, focus traps (lib/hooks/useFocusTrap.ts), 56 labels linked, aria-labels, heading order.
- **Production database with backups** → doing: Every table created in supabase-migrations/ has ENABLE ROW LEVEL SECURITY; supabase-migrations/security_hardening.sql ('applied October 2026') locks legacy tables and role helpers in a private schema. Backups not confirmed in repo.
- **Data protection checked** → doing: Role-based RLS (private.fanc_is_admin/fanc_is_staff) and block on self-promotion in security_hardening.sql; public sign-up removed (3770d12); public debug page and leaks fixed (709525e); robots.ts disallows /admin, /crm, /dashboard, /debug, /api. No formal review doc.
- **Secrets and keys set in production only** → doing: No .env or keys committed; server secrets (RESEND_API_KEY, FLEXMLS_API_KEY/SECRET, IDX_API_KEY) read from process.env server-side only; only NEXT_PUBLIC Supabase URL/anon key in browser; README/IDX-INTEGRATION.md say to set vars in Vercel. Vercel setup not verifiable.
- **Email sending works** → doing: Resend-based notifications in app/api/consultation, deal-notify, message-notify, client-invite, listing-opportunity routes; app/api/email-status + components/EmailStatusNotice.tsx surface delivery problems; 709525e fixed silent email failures. Domain verification/deliverability not provable.
- **Production hosting and deploys** → doing: README.md 'Deployment to Vercel' section; commits c054425 'Trigger Vercel deployment', 0d6261b replacing default Vercel favicon; feature branches merged into main. No vercel.json/project config in repo to confirm main-branch prod and previews.
- **SEO and sharing basics** → doing: app/layout.tsx metadataBase/title/description; app/sitemap.ts (/sitemap.xml) + /site-map page (eb70964); app/robots.ts; openGraph metadata on lifestyle and community pages (3fadbe5 'SEO-optimized lifestyle guide pages'). No site-wide social preview image or Search Console verification found.
- **Tested on phone and desktop** → doing: Axe scan run at desktop and mobile widths (43f347c); mobile fixes 155672a 'Fix mobile menu not appearing when tapped', f09556b mobile logo, 8546505 phone-specific hero video. No device test plan/results doc.
- **Launch features complete** → doing: Public site and broker back office built (app/ routes for leads, clients, deals, listings, messages, calendar, client portal incl. My Home 77b9453); multi-tenancy migration noted 'not yet applied' (091633c) and TODO.md is stale/unchecked, so completeness on production data is unproven.

## Fat Daddy Floors

Repo: `fatdaddyfloors`

Hardwood floors and restoration customer portal. The default branch (main) contains only a one-line README (single 'Initial commit'). An unmerged branch claude/happy-noether-7o5y1u has a Next.js business hub build (CRM, jobs, scheduling, invoicing, customer portal, insurance-claim tracking, branding), but it is not merged so it does not count.

- No changes: nothing open is proven done by the code yet.

## Northwood Cemetery

Repo: `northwood`

Cemetery management system for Northwood Cemetery (Southport, NC): Next.js 16 + Supabase + NextAuth, with an interactive canvas plot map (sections A-H), burial records, community family tree and connections, committee portal (meetings, agendas, goals, change requests), audit log, admin plot/deceased/user management, and password recovery by email. About 116 commits on the default branch 'cemetery' (latest ad7eadb, plot numbering fix). It deploys to Vercel (northwood-seven.vercel.app). Unmerged branches: main, agent/gh-ownership-mapping, claude/fix-plot-numbering-K5Bqf.

- **Production hosting and deploys** → doing: vercel.json (nextjs framework); fallback URL https://northwood-seven.vercel.app in src/app/api/auth/forgot-password/route.ts; commits 853862c 'Trigger: Re-deploy', 500f011 'Node >=20 for Vercel'. Branch-based preview flow and a custom domain are not shown.
- **Production database with backups** → doing: Supabase in src/lib/supabase.ts; RLS is enabled in supabase-migration.sql (5 tables) and database/family_tree_schema.sql (2), but not in database/auth_media_schema.sql (10 tables), committee_schema.sql (6) or committee_members_schema.sql (1). No backup evidence.
- **Email sending works** → doing: Password-reset email sent through the Resend API in src/app/api/auth/forgot-password/route.ts (commits a0dab60 and others, 'Add secure password recovery flow'). The default sender is onboarding@resend.dev, so the domain is not shown as verified.
- **Data protection checked** → doing: NextAuth sessions with roles (src/lib/auth.ts); admin API routes check getServerSession; bcrypt passwords; hashed one-time reset tokens; audit log (src/lib/audit.ts). RLS is missing on many tables and there is no review doc.
- **Secrets and keys set in production only** → doing: Keys come from env (SUPABASE_SERVICE_ROLE_KEY and RESEND_API_KEY are server-only; only the anon key is NEXT_PUBLIC); no .env is committed and no 'use client' file uses the service key. Vercel env setup is not provable.
- **SEO and sharing basics** → doing: src/app/layout.tsx sets metadata title and description; no sitemap, robots or Open Graph image.
- **Launch features complete** → doing: Extensive working app: src/app/cemetery-map, records, plot/[id], family-tree, cemetery-committee, admin/* (plots, records, users, committee, audit-log), 23 admin API routes. Active fixes are still landing (ad7eadb plot numbering), and the README still says admin tools are 'coming soon'.

## NC 4th of July Festival

Repo: `nc4thofjuly`

Full-stack festival portal (React 19 + Express/tRPC + Socket.IO + Drizzle/MySQL, built from a Manus template): public site, parade/Shriners/volunteer registration, admin back office, and a real-time live parade manager with marshal PIN stations and Find My Unit search. Phases 2-11 in todo.md are checked off (last commit 2026-07-03), with 21 Vitest tests; a 'Staging Marshal Hardening' list remains open. Uses MySQL, not Supabase; README documents Railway/Vercel deployment but the repo shows no proof of a production deploy.

- **Launch features complete** → doing: todo.md Phases 2-11 all [x] (public pages, registration, admin portal, live parade manager, marshal PINs, Find My Unit; commit e7335fb). Open: 'Staging Marshal Hardening' items in todo.md.
- **Launch scope agreed and signed off** → doing: Scope is laid out phase by phase in todo.md and README 'Live Features'; no sign-off recorded.
- **Analytics in place** → doing: Umami analytics script wired in client/index.html (VITE_ANALYTICS_ENDPOINT / VITE_ANALYTICS_WEBSITE_ID); env config and key-action tracking are not shown in the repo.
- **SEO and sharing basics** → doing: client/index.html has a meta description; no sitemap, robots, or Open Graph/social tags found.
- **Data protection checked** → doing: server/routers.ts uses adminProcedure (27 uses) for back-office data; AdminGuard.tsx plus a marshal PIN gate. Known gap in todo.md: stagingAddUnit is only gated in the client.
- **Secrets and keys set in production only** → doing: server/_core/env.ts reads DATABASE_URL, JWT_SECRET and the Forge API key from env; no .env is committed and no hardcoded keys were found. Production env setup is not provable from the repo.

## Take the Time

Repo: `takethetime`

Guided greeting-card platform for an artist-led card studio. The repo is planning-only (13 commits, 2026-05-18): README plus project-docs (objectives, design, business rules, glossary, database-schema plan, wireframes, progress tracker). No app code yet; progress.md lists 'Initialize Next.js app', Vercel and Supabase setup as still to do.

- **Launch scope agreed and signed off** → doing: MVP scope drafted in project-docs/objectives.md (Phase 1 Foundation list) and project-docs/progress.md 'Suggested MVP pages'; no sign-off recorded.

## John N. Smith Digital Archive

Repo: `john-n-smith-digital-arcive`

Repository is an empty placeholder: main holds only a title-only README.md from a single 'Initial commit', and there are no other remote branches. No product work has started in code.

- No changes: nothing open is proven done by the code yet.
