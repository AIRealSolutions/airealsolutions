-- The Office: Schedule Assistant (chat at /office/assistant).
-- Run after office-phase8.sql (uses public.office_can_work()). Safe to run more than once.
--
--   office_assistant_docs          background.md and memory.md, the two documents the assistant reads on every turn
--   office_assistant_doc_versions  every earlier version of those documents, so any change can be undone
--   office_assistant_settings      one row of scheduling settings the assistant (or you) can change
--   office_assistant_threads       chat conversations
--   office_assistant_messages      every message, with Claude's content blocks kept exactly as returned
--   office_assistant_actions       emails and calendar invitations waiting for your approval

-- Documents -------------------------------------------------------------------------------------------
create table if not exists public.office_assistant_docs (
  slug text primary key check (slug in ('background','memory')),
  body text not null default '' check (length(body) <= 60000),
  updated_by text not null default 'owner' check (updated_by in ('owner','assistant')),
  updated_at timestamptz not null default now()
);

create table if not exists public.office_assistant_doc_versions (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.office_assistant_docs(slug) on delete cascade,
  body text not null,
  updated_by text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists office_assistant_doc_versions_idx on public.office_assistant_doc_versions(slug, created_at desc);

/** Keep the previous body every time a document changes. */
create or replace function public.office_assistant_doc_history() returns trigger language plpgsql set search_path = public as $$
begin
  if old.body is distinct from new.body then
    insert into public.office_assistant_doc_versions (slug, body, updated_by) values (old.slug, old.body, old.updated_by);
  end if;
  return new;
end $$;
drop trigger if exists office_assistant_doc_history on public.office_assistant_docs;
create trigger office_assistant_doc_history before update on public.office_assistant_docs
  for each row execute function public.office_assistant_doc_history();

insert into public.office_assistant_docs (slug, body) values
('background', $md$# Background

The assistant reads this on every turn. It is the stable picture of who I am and how I like to work.
Edit it yourself any time; the assistant only changes it when I ask.

## Me
- Owner of AI Real Solutions LLC (North Carolina): AI software, automations, civic tech.
- Licensed real estate broker with my own company, **Lightkeeper Realty**. I specialize in **HUD homes in NC**.
- Referral business with **USAHUDHomes.com**.
- Local sales in **Southeastern NC** through **FindANCHome.com**.
- Building **CemeteryBuilder.ai**: AI agents that lay out cemeteries.
- Run **NCIssues.com**, a watchdog that tracks the NC General Assembly and its bills for voters.
- Time zone: America/New_York.

## How I like my week
- Workday: 8:00 to 5:30 unless I say otherwise.
- Deep work in the morning; calls and showings in the afternoon when possible.
- HUD bid deadlines and closings come first. Never book over a closing or a showing.
- Keep the NC General Assembly session calendar in mind for NCIssues.com.

## Communications
- Draft emails and calendar invitations for my approval; never send without it.
- Tone: friendly, short, professional.

## People
- (Add clients, partners, family commitments and anyone the assistant should know.)
$md$),
('memory', $md$# Memory

The assistant keeps this up to date as we work: decisions, preferences it learned, recurring commitments,
open loops and follow-ups. Newest notes first within each section.

## Preferences learned

## Recurring commitments

## Open loops and follow-ups

## Decisions
$md$)
on conflict (slug) do nothing;

-- Settings ---------------------------------------------------------------------------------------------
create table if not exists public.office_assistant_settings (
  id boolean primary key default true check (id),
  workday_start time not null default '08:00',
  workday_end time not null default '17:30',
  work_days smallint[] not null default '{1,2,3,4,5}',          -- ISO weekdays
  default_meeting_min smallint not null default 30 check (default_meeting_min between 5 and 480),
  buffer_min smallint not null default 10 check (buffer_min between 0 and 120),
  lunch_start time default '12:00',
  lunch_min smallint not null default 45 check (lunch_min between 0 and 180),
  tone text not null default 'friendly, short, professional' check (length(tone) <= 200),
  signature text check (length(signature) <= 500),
  updated_at timestamptz not null default now(),
  check (workday_end > workday_start)
);
insert into public.office_assistant_settings (id) values (true) on conflict (id) do nothing;

-- Conversations ------------------------------------------------------------------------------------------
create table if not exists public.office_assistant_threads (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'New chat' check (length(title) <= 200),
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists office_assistant_threads_recent_idx on public.office_assistant_threads(updated_at desc);

create table if not exists public.office_assistant_messages (
  id bigint generated always as identity primary key,
  thread_id uuid not null references public.office_assistant_threads(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content jsonb not null,          -- Anthropic content blocks, exactly as sent or returned
  created_at timestamptz not null default now()
);
create index if not exists office_assistant_messages_thread_idx on public.office_assistant_messages(thread_id, id);

-- Approvals ----------------------------------------------------------------------------------------------
create table if not exists public.office_assistant_actions (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid references public.office_assistant_threads(id) on delete set null,
  kind text not null check (kind in ('email','calendar_invite','sms')),
  summary text not null check (length(summary) <= 300),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','done','rejected','failed')),
  result text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists office_assistant_actions_pending_idx on public.office_assistant_actions(status, created_at desc);

-- Access: owner and assistant (the same people who can use the Schedule) ----------------------------------
do $$
declare t text;
begin
  foreach t in array array['office_assistant_docs','office_assistant_doc_versions','office_assistant_settings',
                           'office_assistant_threads','office_assistant_messages','office_assistant_actions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_work', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.office_can_work())) with check ((select public.office_can_work()))', t || '_work', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
