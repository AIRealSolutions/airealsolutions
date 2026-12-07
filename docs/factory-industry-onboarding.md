# Industry onboarding

`/onboarding` is the Factory's custom onboarding for **Real Estate, Financial Advising, Health Care, Home Repair Services
and Construction**, plus a **General** onboarding for any other business. It builds on the vertical engine described in
[factory-verticals.md](./factory-verticals.md) (the same `factory_vertical_*` RPCs, the same Factory project, preview and
workspace).

## How a customer starts

| Path | Link | What happens |
| --- | --- | --- |
| Start with the onboarding agent | `/onboarding/start?path=agent` | The chat is the main panel; the agent fills in the form while they talk. |
| Pick an industry | `/onboarding/<industry>` → `/onboarding/start?industry=<code>&path=industry` | Industry questions, portal, add-ons and rules. |
| General business | `/onboarding/start?industry=general&path=general` | The same systems and portal with general questions. |
| Build something special | `/onboarding/start?path=special` | General onboarding, plus a required description of what to build. |

Every path has the onboarding agent beside the form and can switch industry at any time (answers that still apply are kept).

## Registration and tracking

Every build starts with registration: name, business name, optional phone and an email verified with a 6-digit code
(Supabase email OTP — the account is created on first use). Signed-in customers only confirm their details. "Start
over" starts a new build, which is registered again.

- `factory_onboarding_builds`: one row per build: account, contact details, industry, path, where they came from
  (UTM tags, referrer, landing page), current and furthest step, discovery runs, agent messages, status
  (`started`, `completed`, or `abandoned` after 3 idle days) and the Factory project it became.
- `factory_onboarding_events`: the timeline (registered, each step reached, industry switches, discovery runs, agent
  messages, completed).
- RPCs: `factory_onboarding_register`, `factory_onboarding_track`, `factory_onboarding_complete` (signed-in users, own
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

Then run the SQL on the Factory Supabase project. It widens the package `kind` check to `addon`/`industry`, upserts
add-ons, plans, verticals and packages, and deactivates removed codes.

## Files

- `app/onboarding/`: hub, industry pages, wizard (`_components/Wizard.tsx`), agent chat, discovery panel, portal
  preview, status. Styles are scoped under `.ob` in `onboarding.css`.
- `app/lib/onboarding/`: catalog, answers, knowledge base, estimate, recommendations, brief, site spec (pages `/`,
  `/book`, `/portal`, `/faq`, `/about`, `/contact`; entities for appointments, requests, schedule changes and messages).
- `app/api/onboarding/`: discover and agent routes.
