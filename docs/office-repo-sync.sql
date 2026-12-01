-- The Office: Repo Sync. An AI agent reads a business's GitHub repository and checks off the
-- tasks and readiness items the code shows are already done.
-- Run after office-phase8.sql (uses public.office_can_work()). Safe to run more than once.
--
--   office_businesses.repo   "owner/name" of the business's GitHub repository (overrides the Factory project's repo)
--   office_repo_syncs        one row per sync: the repo and commit read, the agent's proposals, and what was applied

alter table public.office_businesses add column if not exists repo text
  check (repo is null or repo ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$');

create table if not exists public.office_repo_syncs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.office_businesses(id) on delete cascade,
  repo text not null,
  ref text,
  commit_sha text,
  summary text,
  proposals jsonb not null default '[]'::jsonb,   -- [{kind, id, title, new_status, evidence}]
  applied jsonb not null default '[]'::jsonb,     -- the subset the owner accepted
  model text,
  created_at timestamptz not null default now(),
  applied_at timestamptz
);
create index if not exists office_repo_syncs_business_idx on public.office_repo_syncs(business_id, created_at desc);

alter table public.office_repo_syncs enable row level security;
drop policy if exists office_repo_syncs_work on public.office_repo_syncs;
create policy office_repo_syncs_work on public.office_repo_syncs for all to authenticated
  using ((select public.office_can_work())) with check ((select public.office_can_work()));
revoke all on public.office_repo_syncs from anon;
grant select, insert, update, delete on public.office_repo_syncs to authenticated;
