# Industry onboarding and personal agentic services

`/onboarding` is the Factory's custom onboarding for **Real Estate, Financial Advising, Health Care, Home Repair Services
and Construction**, plus a **General** onboarding for any other business, and twelve **personal agentic services**:
Privacy Tools, Scheduling Tools, Elderly Family Care, News Tools, Email Management, Travel Agent, Stock Agent, Shopping Agent, Legal Agent, Security Agent, Home Automation Agent (Home Assistant) and the Personal Assistant (Max plan,
which bundles email, calendar, travel and shopping). **Real Estate Investing** joins the business industries, with
Airbnb/VRBO add-ons and long-term rental management. It builds on the vertical engine
described in [factory-verticals.md](./factory-verticals.md) (the same `factory_vertical_*` RPCs, the same Factory
project, preview and workspace).

## The agents

**Cicero** is the Factory manager: he greets agent-first visitors, routes them to a specialist and coordinates builds.
Each onboarding has its own named specialist (`agent` in `catalog-data.ts`), who introduces the build at registration,
runs the chat and is named in the AI agent's system prompt.

| Onboarding | Agent | Start page |
| --- | --- | --- |
| Real Estate | Vesta | `/start/real-estate` |
| Financial Advising | Moneta | `/start/financial-advising` |
| Health Care | Salus | `/start/health-care` |
| Home Repair Services | Vulcan | `/start/home-repair` |
| Construction | Vitruvius | `/start/construction` |
| General business | Felix | `/start/small-business` |
| Privacy Tools | Janus | `/start/privacy` |
| Scheduling Tools | Aurora | `/start/scheduling` |
| Elderly Family Care | Pia | `/start/family-care` |
| News Tools | Mercury | `/start/news` |
| Email Management | Iris | `/start/email` |
| Travel Agent | Marco | `/start/travel` |
| Stock Agent | Fortuna | `/start/stocks` |
| Shopping Agent | Copia | `/start/shopping` |
| Legal Agent | Justitia | `/start/legal` |
| Security Agent | Custos | `/start/security` |
| Home Automation Agent | Daedalus | `/start/home-automation` |
| Personal Assistant (Max) | Minerva | `/start/personal-assistant` |
| Real Estate Investing | Plutus | `/start/real-estate-investing` |

`/start` lists them all with Cicero. Every start page is static, has its own title and Open Graph tags, and a share box
that copies the link or sends it by email, text, Facebook or LinkedIn. Typing a group name adds `?ref=<group>&utm_source=<group>`,
which registration saves with the build, so the Office shows which group each sign-up came from. The old
`/onboarding/<industry>` pages redirect permanently to `/start/<slug>` (`next.config.ts`).

Personal services (`track: "personal"`) use their own systems (inbox, calendar, privacy, care, news, travel, investing, shopping, legal, security, home in `systems.ts`),
goals, included packages, personal add-ons (family sharing, text alerts, phone assistant, priority support) and two
household usage tiers. The wizard switches its wording ("About you", a private portal, no business hours or service area).

## How a customer starts

| Path | Link | What happens |
| --- | --- | --- |
| Talk to Cicero | `/onboarding/start?path=agent` | The chat is the main panel; Cicero fills in the form while they talk and routes them to a specialist. |
| Pick a specialist | `/start/<slug>` → `/onboarding/start?industry=<code>&path=industry` | Industry or personal questions, portal, add-ons and rules. |
| General business | `/onboarding/start?industry=general&path=general` | The same systems and portal with general questions. |
| Build something special | `/onboarding/start?path=special` | General onboarding, plus a required description of what to build. |

Every path has the onboarding agent beside the form and can switch industry at any time (answers that still apply are kept).

## Registration and tracking

Every build starts with registration: name, business name, optional phone and an email verified with a 6-digit code
(Supabase email OTP — the account is created on first use). Signed-in customers don't register again: they
start a new build with one click (`factory_onboarding_start`, which reuses the details from their latest build). A
customer's first build is free; every later build costs 25 Factory Credits, charged when it starts (ledger
`metadata.kind = 'onboarding_build'`, P0402 on a short balance). "Start over" starts a new build. See
`docs/factory-onboarding-signed-in-start.sql`.

- `factory_onboarding_builds`: one row per build: account, contact details, industry, path, where they came from
  (UTM tags, referrer, landing page), current and furthest step, discovery runs, agent messages, status
  (`started`, `completed`, or `abandoned` after 3 idle days) and the Factory project it became.
- `factory_onboarding_events`: the timeline (registered, each step reached, industry switches, discovery runs, agent
  messages, completed).
- RPCs: `factory_onboarding_register`, `factory_onboarding_start`, `factory_onboarding_start_quote`, `factory_onboarding_track`, `factory_onboarding_complete` (signed-in users, own
  builds only) and `factory_admin_onboarding_builds` (admins). Customers can read only their own rows.
- The AI endpoints only serve registered builds: the browser sends the customer's token and build id, and the endpoint
  records the activity with `factory_onboarding_track` as that user (401 if the build isn't theirs).
- Owner view: **Office → Factory → Onboarding builds** (`/office/onboarding-builds`), with filters and CSV export.

## Steps

1. **Discover**: website, social media, other accounts (Google Business, Zillow, Yelp, Houzz, Healthgrades…) and
   pasted text. `POST /api/onboarding/discover` reads them (SSRF-safe crawler from `app/lib/recycling/server/crawl.ts`)
   and returns a **knowledge base** (services, FAQs, reviews, team, credentials, policies, hours, social, tools, gaps).
   It pre-fills the answers without overwriting anything typed, and suggests the right industry onboarding.
2. **Business**, 3. **Industry** questions, 4. **Systems** (scheduling, CRM, marketing, social media, accounting: tool
   today plus what to improve, booking types, goals), 5. **Customer portal** (request types, channels, reschedule rule and
   notice, industry portal sections, with a live preview), 6. **Plan** (base packages, industry add-ons, basic add-ons,
   usage packs, recommendations), 7. **Look**, 8. **Review** (email-code sign-in, then `factory_vertical_onboard`).

The draft is kept in `localStorage` (`airealsolutions.onboarding.draft.v1`). After submit, the status page is
`/onboarding/start/status?project=<id>`.

## AI agents

- `POST /api/onboarding/discover`: Discovery agent (structured output). Rate limit 8/hour per visitor, 6-hour cache.
- `POST /api/onboarding/agent`: onboarding agent. A strict `update_answers` tool lets it record answers and move steps;
  every update is validated by `applyUpdates` (server and browser). Rate limit 80/hour.
- Model: `ONBOARDING_AI_MODEL` (default in `app/lib/onboarding/server/ai.ts`), key `ANTHROPIC_API_KEY`. Without a key,
  both fall back to rule-based helpers, so onboarding still works.

## Catalog and prices

`app/lib/onboarding/catalog-data.ts` is the single source of truth: industries, questions, portal defaults, compliance
rules, plans, base packages, basic add-ons, industry add-ons and usage packs. The app reads prices from the database
(`factory_vertical_catalog`) and falls back to this file.

After changing it, regenerate and apply the seed:

```sh
node --experimental-strip-types scripts/onboarding-catalog-sql.mts   # writes docs/factory-industry-onboarding.sql
```

Then run the SQL on the Factory Supabase project (after `docs/factory-premium-agents.sql`, which creates the premium agent catalog table). It widens the package `kind` check to `addon`/`industry`, upserts
add-ons, plans, verticals and packages, and deactivates removed codes.

## Premium agents

Any project can get more agents as a monthly premium service, added from the Office at **Factory → Premium agents**
(`/office/premium-agents`). Schema and functions: `docs/factory-premium-agents.sql` (migration `factory_premium_agents`).

- `factory_premium_agents`: the catalog, seeded from `PREMIUM_AGENTS` in `catalog-data.ts` by the catalog script: the
  nineteen named specialists (usable on any project) and eight specialties (marketing, SEO, content, CRM, bookkeeping,
  automation, QA & security, developer).
- `factory_project_premium_agents`: what each project has, with its own monthly price, name, notes and status
  (`active`, `paused`, `cancelled`); one live copy of an agent per project.
- `factory_admin_premium_projects`, `factory_admin_premium_agent_add`, `factory_admin_premium_agent_set_status`: admin
  only (`private.factory_is_admin()`). Adding a specialty agent also turns on that specialty in `factory_project_agents`;
  pausing or cancelling pauses or retires it. Every change is logged to `factory_project_events` (`premium_agent_*`).
- Customers can read their own projects' premium agents (RLS); only admins change them.

## Files

- `app/start/`: shareable start pages and the Cicero index; `app/page.tsx` is the home page with the agent cards.
- `app/onboarding/`: hub, wizard (`_components/Wizard.tsx`), agent chat, discovery panel, portal
  preview, status. Styles are scoped under `.ob` in `onboarding.css`.
- `app/lib/onboarding/`: catalog, answers, knowledge base, estimate, recommendations, brief, site spec (pages `/`,
  `/book`, `/portal`, `/faq`, `/about`, `/contact`; entities for appointments, requests, schedule changes and messages).
- `app/api/onboarding/`: discover and agent routes.
