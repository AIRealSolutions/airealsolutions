-- Two free projects per user, then 50 credits to start each new one.
-- Applied to the AIrealsolutions.com Supabase project as migration `factory_project_allowance`.
--
-- Rules
--   * Each user's first 2 projects are free to start. Every later project costs 50 credits, charged to its
--     owner (factory_projects.created_by) when the project row is inserted. A short balance blocks the save (P0402).
--   * A free project stays free up to its GitHub repository: agent runs on it (Product Synthesis, Site Spec, ...)
--     reserve and charge 0 credits until the repo exists or has been paid for.
--   * The GitHub repository itself always costs 100 (factory_repo_charge, docs/factory-repo-credits.sql).
--   * The count is of every project a user has ever started, kept in private.factory_project_starts with no
--     foreign key, so deleting a project does not hand back a free slot.

create table if not exists private.factory_project_starts (
  project_id uuid primary key,
  user_id uuid not null,
  credits bigint not null default 0,
  free boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists factory_project_starts_user on private.factory_project_starts(user_id);

-- Existing projects: each owner's first two (oldest first) count as their free ones.
insert into private.factory_project_starts(project_id, user_id, credits, free, created_at)
select id, created_by, 0, rn <= 2, created_at
from (select id, created_by, created_at, row_number() over (partition by created_by order by created_at, id) rn
      from public.factory_projects where created_by is not null) p
on conflict (project_id) do nothing;

-- True while a free project has not yet reached its GitHub repository.
create or replace function private.factory_project_free_phase(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(select 1 from private.factory_project_starts s where s.project_id = pid and s.free)
     and not exists(select 1 from public.factory_project_infrastructure i where i.project_id = pid and i.github_repo is not null)
     and coalesce((select -sum(l.credits) from public.factory_credit_ledger l
                   where l.project_id = pid and l.metadata->>'kind' = 'github_repo'), 0) <= 0;
$$;

-- Same answer for the signed-in user, only for projects they can access.
create or replace function public.factory_project_free_phase(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.factory_can_access_project(p_project) and private.factory_project_free_phase(p_project);
$$;
revoke all on function public.factory_project_free_phase(uuid) from public, anon;
grant execute on function public.factory_project_free_phase(uuid) to authenticated, service_role;

-- What the signed-in user's next project will cost.
create or replace function public.factory_my_project_allowance()
returns table(free_used int, free_left int, next_cost int)
language sql
stable
security definer
set search_path = ''
as $$
  select least(count(*), 2)::int, greatest(2 - count(*), 0)::int, (case when count(*) < 2 then 0 else 50 end)::int
  from private.factory_project_starts where user_id = (select auth.uid());
$$;
revoke all on function public.factory_my_project_allowance() from public, anon;
grant execute on function public.factory_my_project_allowance() to authenticated;

-- Charge (or record the free start) whenever a project is created. Raising here undoes the insert.
create or replace function private.factory_charge_project_start()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_started bigint;
  v_balance bigint;
begin
  if new.created_by is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('factory_wallet:' || new.created_by::text, 0));
  select count(*) into v_started from private.factory_project_starts where user_id = new.created_by;
  if v_started < 2 then
    insert into private.factory_project_starts(project_id, user_id, credits, free) values (new.id, new.created_by, 0, true);
    return new;
  end if;
  select coalesce(sum(credits), 0) into v_balance from public.factory_credit_ledger where user_id = new.created_by;
  if v_balance < 50 then
    raise exception 'Not enough Factory Credits: your 2 free projects are used, and starting a new project costs 50. Your balance is %.', v_balance
      using errcode = 'P0402';
  end if;
  insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits,
    balance_bucket, description, idempotency_key, metadata)
  values (new.organization_id, new.id, new.created_by, 'usage', -50, 'included',
    'New project: ' || new.name, 'project_start:' || new.id, jsonb_build_object('kind', 'project_start'));
  insert into private.factory_project_starts(project_id, user_id, credits, free) values (new.id, new.created_by, 50, false);
  return new;
end;
$$;

drop trigger if exists factory_project_start_charge on public.factory_projects;
create trigger factory_project_start_charge after insert on public.factory_projects
  for each row execute function private.factory_charge_project_start();

-- Agent runs on a project in its free phase reserve and charge nothing.
create or replace function public.factory_agent_run_reserve(p_project uuid, p_agent text, p_stage text, p_model text, p_credits bigint, p_summary text DEFAULT NULL::text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_balance bigint;
  v_run uuid;
  v_free boolean;
  v_credits bigint := p_credits;
begin
  if v_uid is null then
    raise exception 'Sign in to the Factory first.' using errcode = '28000';
  end if;
  if not private.factory_can_access_project(p_project) then
    raise exception 'Project not available.' using errcode = '42501';
  end if;
  v_free := private.factory_project_free_phase(p_project);
  if v_free then
    v_credits := 0;
  elsif p_credits is null or p_credits <= 0 or p_credits > 10000 then
    raise exception 'Invalid credit reservation.' using errcode = '22023';
  end if;
  select organization_id into v_org from public.factory_projects where id = p_project;

  if not v_free then
    perform pg_advisory_xact_lock(hashtextextended('factory_wallet:' || v_uid::text, 0));
    select coalesce(sum(credits), 0) into v_balance from public.factory_credit_ledger where user_id = v_uid;
    if v_balance < v_credits then
      raise exception 'Not enough Factory Credits: this step needs %, your balance is %.', v_credits, v_balance
        using errcode = 'P0402';
    end if;
  end if;

  insert into public.factory_agent_runs(
    organization_id, project_id, requested_by, status, provider, model, runtime, model_source,
    credits_reserved, request_summary, started_at, metadata)
  values (v_org, p_project, v_uid, 'running', 'anthropic', p_model, 'api', 'factory_resolve_model',
    v_credits, left(p_summary, 500), now(), jsonb_build_object('agent', p_agent, 'stage', p_stage, 'free_project', v_free))
  returning id into v_run;

  if v_credits > 0 then
    insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits,
      balance_bucket, description, idempotency_key, metadata)
    values (v_org, p_project, v_uid, 'reserve', -v_credits, 'included',
      'Reserved for ' || coalesce(p_agent, 'agent') || ' run', 'agent_run:' || v_run || ':reserve',
      jsonb_build_object('agent_run_id', v_run, 'stage', p_stage));
  end if;

  return v_run;
end;
$function$;

-- Settling a run that reserved nothing writes no release row (the charge is already capped at the reservation).
create or replace function public.factory_agent_run_settle(p_run uuid, p_status text, p_model text, p_input_tokens bigint, p_output_tokens bigint, p_cost_micros bigint, p_credits_charged bigint, p_result_summary text, p_metadata jsonb DEFAULT '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  r public.factory_agent_runs%rowtype;
  v_charge bigint;
begin
  if p_status not in ('succeeded', 'failed', 'canceled') then
    raise exception 'Invalid final status %.', p_status using errcode = '22023';
  end if;
  select * into r from public.factory_agent_runs where id = p_run for update;
  if not found then
    raise exception 'Agent run not found.' using errcode = 'P0002';
  end if;
  if r.status not in ('running', 'reserved', 'queued') then
    return;
  end if;
  v_charge := greatest(0, least(coalesce(p_credits_charged, 0), r.credits_reserved));

  update public.factory_agent_runs set
    status = p_status,
    model = coalesce(p_model, model),
    input_tokens = coalesce(p_input_tokens, 0),
    output_tokens = coalesce(p_output_tokens, 0),
    provider_cost_micros = coalesce(p_cost_micros, 0),
    credits_charged = v_charge,
    result_summary = left(p_result_summary, 2000),
    metadata = metadata || coalesce(p_metadata, '{}'::jsonb),
    finished_at = now()
  where id = p_run;

  if r.credits_reserved > 0 then
    insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits,
      balance_bucket, description, idempotency_key, metadata)
    values (r.organization_id, r.project_id, r.requested_by, 'release', r.credits_reserved, 'included',
      'Released reservation', 'agent_run:' || p_run || ':release', jsonb_build_object('agent_run_id', p_run))
    on conflict (idempotency_key) do nothing;
  end if;

  if v_charge > 0 then
    insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits,
      balance_bucket, description, idempotency_key, metadata)
    values (r.organization_id, r.project_id, r.requested_by, 'usage', -v_charge, 'included',
      coalesce(r.metadata->>'agent', 'agent') || ' run', 'agent_run:' || p_run || ':usage',
      jsonb_build_object('agent_run_id', p_run))
    on conflict (idempotency_key) do nothing;
  end if;
end;
$function$;
