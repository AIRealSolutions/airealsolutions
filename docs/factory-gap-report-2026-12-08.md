# Factory gap report: F01–F05 (2026-12-08)

The first assignment of *Factory Completion and Commercial Readiness*: inventory, trace, activate, diagnose and secure
the factory before building more. Everything here was checked read-only against the source code on `main` and the
live AIRealSolutions Supabase project (`xqdsmbyealtammgmpsqe`). Nothing was changed in the database.

Status labels: **Working** (verified by runtime evidence) · **Untested** (code exists, no runtime evidence) ·
**Partial** · **Missing** (no code) · **Failing**.

## Headline

1. **There is no build worker.** No code in this repository (or its starter template) reads or writes
   `factory_build_jobs`, `factory_build_iterations`, `factory_build_lease`, `factory_automation_runs`,
   `factory_managed_agents`, `factory_approval_requests`, `factory_subscriptions` or `factory_model_assignments`.
   The tables and the lease function exist in the database only. `docs/factory-build-pipeline-plan.md` already
   marks "Code generation, build/check loop, deployed preview, graduation" as **Not built**. Empty tables here mean
   missing code, not unused code. The audit's "activate, don't rebuild" advice still holds for the *schema*: the job,
   iteration and lease design is sound and should be used as-is by a new worker.
2. **What does work end to end today:** onboarding → project → AI product plan → architecture → AI site preview
   (Site Spec) → shareable preview with working forms → admin provisioning of a GitHub repo. Credits are reserved,
   charged and released correctly at each AI step.
3. **No automated checks guard `main`.** There is no `.github/` folder and the app has no test script; only Vercel's
   build runs on each push. The starter template, by contrast, has typecheck, unit, smoke and RLS tests.
4. **Security is in better shape than the advisor counts suggest** (details in F05). There's one real privacy fix
   (onboarding drafts survive sign-out) and one small database fix (a function with a mutable search path).
5. **Billing wording doesn't match billing rules** (F10). It is the most customer-visible problem found.

## F01: Inventory

### API routes: 61 route handlers

| Area | Routes | Notes |
|---|---|---|
| `office/*` (Back Office: CRM, social, accounting, Plaid, cron, push, assistant…) | 41 | Your own operations app, separate from the Factory pipeline |
| `factory/*` | 4 | `synthesis` (Spec Agent), `site-spec` (Site Agent), `provision` (GitHub/Supabase/Vercel/domain, admin only), `preview-alert` |
| `onboarding/*` | 2 | `agent` (onboarding chat), `discover` (reads a customer's website and accounts) |
| `integrations/*` | 6 | Google OAuth, Gmail, Calendar, platform status |
| `recycling/*`, `pay/*`, `stripe/webhook` | 5 | YardBoost checkout and payment links |

### Background work

| Kind | What exists |
|---|---|
| Vercel crons (`vercel.json`) | `office/cron/morning` (weekdays) and `office/cron/weekly`. Both are Back Office. **No Factory cron or worker.** |
| Long-running agent calls | Run inside request handlers (`maxDuration` 120–300 s). There is no queue, lease or retry. |

### Factory database functions in use

The browser and route handlers call these RPCs: `factory_vertical_onboard`, `factory_onboarding_*`,
`factory_agent_run_reserve`/`_settle`, `factory_project_free_phase`, `factory_my_wallet`,
`factory_my_project_allowance`, `factory_preview_*`, `factory_repo_charge`, `factory_resolve_model`, and the
`factory_admin_*` set.

**Defined but never called:** `factory_build_lease`.

### Row counts that matter

| Table | Rows | Reading |
|---|---|---|
| `factory_projects` | 20 | 4 discovery · 2 architecture · 12 prototype · 1 testing · 1 production |
| `factory_agent_runs` | 7 + | Spec Agent and Site Agent only |
| `factory_site_specs` | 5 + | Instant previews; Spencer Family now has v1 (template), v2 and v3 (AI) |
| `factory_project_infrastructure` | 3 | GitHub repos only. No Vercel project, database or deployment on any of them. |
| `factory_project_assembly` | 30 | Old projects only. The onboarding flow doesn't create these rows (the workspace progress board now derives status from real records instead). |
| build jobs / iterations / automation runs / managed agents / approvals / subscriptions | 0 | No code writes them (see Headline 1) |

## F02: Trace: onboarding → approved build

| Step | Where | Status | Evidence |
|---|---|---|---|
| Register or start a build | `onboarding/_components/Register.tsx` → `factory_onboarding_register` / `factory_onboarding_start` | **Working** | Builds recorded in `factory_onboarding_builds`. The signed-in one-click start and the 25-credit repeat-build charge were tested in a rolled-back transaction. |
| Discovery and onboarding agent | `api/onboarding/discover`, `api/onboarding/agent` | **Working** | Each call is tracked on the build with `factory_onboarding_track` |
| Create project, estimate, template preview | `factory_vertical_onboard` | **Working** | Project, answers, brief, features, add-ons, Site Spec v1 and vertical record are created in one call |
| Charge for project start | trigger `factory_charge_project_start` | **Working** | Spencer Family was charged 50 (`project_start`), the rule for a 3rd+ project |
| AI product plan | `api/factory/synthesis` | **Working** | Spencer Family v1 succeeded on Dec 8 at 01:26, 150 credits |
| Architecture | `ArchitecturePanel.tsx` (rule-based, browser-side) | **Partial** | Saves an `architecture` artifact and creates features and automations, but it's built from templates, not AI. |
| AI site preview | `api/factory/site-spec` | **Working** | Spencer Family v2 and v3 (Dec 8, 01:44 and 01:46, 250 credits each). Those two ran before the architecture-aware Site Agent shipped at 04:09, so they don't reflect the architecture. |
| Share and investor links | `factory_preview_*` | **Untested** | Spencer Family has never had sharing turned on; no recent share or investor activity was checked |
| **Approve development** | — | **Missing** | No "approve the build" action exists. The status page's "Go to build" link only opens the workspace. Nothing creates a build job. |
| Code generation and check loop | — | **Missing** | |
| GitHub repo | `api/factory/provision` `github` action + `factory_repo_charge` | **Working (admin, manual)** | 3 repos created, 100 credits each |
| Database, Vercel, deploy, domain | `provision` actions `supabase`, `vercel`, `link`, `deploy`, `domain` | **Untested** | No infrastructure row has a Vercel URL, database or deployment state |

**The break in the line is "Approve development."** Everything before it works. Everything after it is either
missing or a manual admin action.

## F03: Build worker

- **Status: Missing.** No worker, cron, queue consumer or sandbox code exists for Factory builds.
- **Reusable as-is:** `factory_build_jobs` (versioned spec inputs, attempts, budget and credits, sandbox, lease,
  report), `factory_build_iterations`, `factory_build_lease` (atomic 10–900 s lease on jobs in
  `starting|coding|verifying`), the starter template (`templates/factory-starter`, with tests) and the provisioning
  library (`app/lib/integrations/provision.ts`).
- **Smallest useful next increment (S01–S03):**
  1. Add an "Approve development" action that creates a `factory_build_jobs` row with a credit reservation (reusing
     the reserve/settle pattern) and `max_attempts` and `budget_cents` set.
  2. Add a worker route on a Vercel cron that takes a lease, runs one step, writes a `factory_build_iterations` row
     and settles or releases credits. The first version can just copy the starter template, render `site.json` from
     the approved Site Spec, push it to the project repo and run the starter's own `npm run check`.
  3. Show build jobs on the progress board's *Development* step.

## F04: The two failed agent runs

| Run | When (UTC) | Agent | Error | Charged? |
|---|---|---|---|---|
| 1 | Dec 7, 23:09 | factory_manager (synthesis) | "The Anthropic API key on the server is invalid." | No. The 150-credit reservation was released at once. |
| 2 | Dec 7, 23:11 | factory_manager (synthesis) | same | No. Released. |

**Cause:** a bad `ANTHROPIC_API_KEY` in the Vercel environment at that time. It was corrected before Dec 8 at 01:26,
when the next synthesis succeeded. **Status: resolved.** Every agent run since has succeeded. The failure path
behaved correctly: the run was recorded, the reservation released and a clear error shown.

Remaining gap: nothing alerts you when an agent fails. A failed run is visible only on the project page (the
progress board now shows the latest failure).

## F05: Permissions and tenant isolation

The advisor's 24 + 62 privileged-function warnings broke down as follows:

| Group | Count | Finding |
|---|---|---|
| Callable by anyone (anon) | 24 | **Intended by design.** 6 are Factory public preview and catalog functions (`factory_preview_get/open/records/submit/track`, `factory_vertical_catalog`), designed for public preview links. Their internal share, invite and PIN checks weren't read in this pass and should be before launch. 18 are the golf app; every one takes the group PIN or a player token, including `golf_submit_round`, which checks the PIN carried in its JSON input. |
| Callable by signed-in users only | 38 | **All check the caller.** Each references `auth.uid()`, `private.factory_can_access_project` or an admin/office role check. (This was a source-text check for those calls. It shows each function looks at the caller, not that every check is correct. Reading the `factory_admin_*` set line by line is a follow-up.) |
| Function with mutable search path | 1 | `office_reminder_renotify`. Low risk, simple fix (`set search_path = ''`). **Not applied; needs your OK.** |
| RLS on, no policies | 3 | `factory_managed_agents`, `factory_promo_codes`, `factory_incentive_programs`. This means *deny all* to browsers; they're only reached through security-definer functions. **Correct as is.** |
| Tables without RLS | 0 | |

**Privacy finding (fix recommended): onboarding drafts survive sign-out.** `Wizard.tsx` keeps the full onboarding
answers in `localStorage` under `airealsolutions.onboarding.draft.v1` and only removes them when a project is
submitted. "Use another email" clears the sign-in but not the answers, so on a shared computer the next person sees
the previous business's answers. Fix: clear the draft when the signed-in user changes or signs out, and when the
draft's build belongs to another account.

## Other findings

### F08: Stages don't match deliverables

- *USAHUDHomes.com* is marked **production** and *FindANCHome.com* **testing**, but neither has an infrastructure
  record (no repo, deployment or domain in the Factory). They're real sites built outside the Factory, so their stage
  should be labelled "external" or their infrastructure recorded.
- 12 projects sit at **prototype**. The architecture step sets that stage automatically, before any preview is
  approved or code exists. Stage should follow evidence: an approved preview, a build job, a deployment.

### F10: Free-preview and credit wording doesn't match the rules (customer-facing)

- The free AI runs **are** enforced: `private.factory_project_free_phase` caps them at 3 AI plans and 2 AI previews per
  project (`factory_vertical_free_cap_reached`). But they apply only to an account's first 2 projects, until the
  project gets its GitHub repo. A 3rd+ project costs 50 credits to start and every AI run is charged. Spencer Family
  was a 3rd+ project, so its plan cost 150 credits and each AI preview cost 250. (An earlier draft of this report said
  the cap wasn't enforced; that was wrong.)
- The problem was the wording: the onboarding review step, its consent checkbox, the status page and the onboarding
  agent all promised the AI preview "free" with no conditions, and nothing showed a cost before an AI run.
- Correction to an earlier message in this session: I told you Spencer Family was in its free phase. It wasn't.
- **Fixed (step 1):** the wording now states these rules, and the AI buttons show "(free)" or "(N credits)", priced
  by the same server code that charges for the run.

### F07: No checks on `main`

Add a GitHub Actions workflow running `tsc --noEmit` and `next build` on pull requests, plus
`templates/factory-starter`'s `npm run check`. This also lets pull requests be merged only after checks pass.

## Capability classification (audit workstreams)

| Capability | Status |
|---|---|
| Customer onboarding, registration, repeat builds | Working |
| AI product plan, AI site preview, credit reserve/settle/release | Working |
| Architecture | Partial (rule-based, not AI) |
| Preview sharing and investor links | Untested in recent projects |
| Approve development → build job | Missing |
| Code generation, sandbox, check/repair loop | Missing (schema ready) |
| GitHub repo provisioning | Working (admin, manual) |
| Supabase/Vercel/domain provisioning and deploy | Untested |
| Operational agents (managed agents, tools, schedules, evaluations) | Missing (schema partly ready) |
| Automation execution (`factory_automation_runs`, triggers, approvals) | Missing |
| Subscriptions and recurring billing | Missing (catalog and plans exist; no subscription records or code) |
| Independent QA and release gates | Missing for customer products. The starter template has tests, but nothing runs them for a project. |
| Factory Command Center | Partial (`/factory/admin`, `/office/onboarding-builds`; no build or agent operations views) |
| CI on the platform repo | Missing |

## Progress

| Step | Status |
|---|---|
| 1. F10 wording and onboarding-draft privacy fix | **Done.** Drafts are cleared on sign-out, and when a different account signs in or starts a build. Tested in a browser. |
| 2. F07 CI workflow | **Done.** `.github/workflows/ci.yml` runs platform typecheck and build, plus starter typecheck, unit tests and build. |
| 3. `office_reminder_renotify` search path | **Done.** Migration `office_reminder_renotify_search_path`; trigger verified in a rolled-back transaction. |

## Recommended next increments (in order)

1. **F10 wording fix and the onboarding-draft privacy fix.** Small, customer-facing, no schema changes.
2. **F07 CI workflow.**
3. **`office_reminder_renotify` search-path fix** (one-line migration).
4. **S01–S03 first build loop:** approve development → build job → worker on cron → starter template from the
   approved Site Spec → repo push → `npm run check` → iteration record → settle credits. Do one product first (the
   small-business site and portal, as the plan says).
5. **F08 stage rules:** derive stage from evidence and mark externally built projects.

Then the agent (A01–), automation (W01–) and billing work can reuse the same job, lease and iteration pattern.
