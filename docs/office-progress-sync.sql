-- The Office: Progress Agent. Reads progress.md in each business's GitHub repository and adds the
-- next steps it names to the Schedule as Office tasks (source 'ai'). Runs every weekday morning
-- (cron/morning) and from "Pull next steps" on the Schedule page.
-- Run after office-repo-sync.sql (uses office_businesses.repo). Safe to run more than once.
--
--   office_progress_syncs   one row per business per read: the file and blob read, the agent's summary,
--                           and the tasks it created. A file whose blob hasn't changed is not re-read.

create table if not exists public.office_progress_syncs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.office_businesses(id) on delete cascade,
  repo text not null,
  path text not null,
  blob_sha text not null,
  summary text,
  steps jsonb not null default '[]'::jsonb,       -- [{title, detail, due_on, estimate_min, priority, task_id}]
  model text,
  created_at timestamptz not null default now()
);
create index if not exists office_progress_syncs_business_idx on public.office_progress_syncs(business_id, created_at desc);

alter table public.office_progress_syncs enable row level security;
drop policy if exists office_progress_syncs_work on public.office_progress_syncs;
create policy office_progress_syncs_work on public.office_progress_syncs for all to authenticated
  using ((select public.office_can_work())) with check ((select public.office_can_work()));
revoke all on public.office_progress_syncs from anon;
grant select, insert, update, delete on public.office_progress_syncs to authenticated;
