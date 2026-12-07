# Factory industry verticals — YardBoost (recycling & scrap)

`/recycling` is the Factory's first **industry vertical**: a branded front door where a recycling center or scrap yard designs its own system, then hands it to the normal Factory pipeline (synthesis → Site Spec → preview → build → launch).

- Pages: `app/recycling/` (landing, `/recycling/start` wizard, `/recycling/start/status`). Styles in `app/recycling/recycling.css`, all scoped under `.yb`.
- Logic: `app/lib/recycling/` (catalog and estimate, opportunity snapshot, build brief, recycling Site Spec template built on `app/lib/site-spec.ts`).
- **Site Review agent**: `POST /api/recycling/site-review { url }` (`app/lib/recycling/server/`). It safely crawls the yard's current site (public addresses only, checked when connecting) and Claude reads it. With no `ANTHROPIC_API_KEY`, a rule-based reader runs instead. The wizard is pre-filled from what it finds, and old content, rules, history and redirects are carried into the intake, the brief and the instant preview.
- **Database**: `docs/factory-verticals.sql`, applied as migration `factory_verticals_recycling` (2026-12-07). It adds `factory_verticals` and `factory_vertical_packages` (prices live here), `factory_vertical_projects`, and the functions `factory_vertical_catalog`, `factory_vertical_onboard` and `factory_vertical_project_status`. It also adds a free-preview limit for vertical projects: 2 Site Agent runs and 3 Spec Agent runs, after which the project leaves its free phase.
- Sign-in shares the Factory session (`airealsolutions.factory.session.v1`).
- Source of record and tests: GitHub `AIRealSolutions/recycle` (17 unit tests, 33 database checks). That repo can also run as a standalone site on its own domain.
