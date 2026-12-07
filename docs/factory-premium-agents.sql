-- Premium agents: extra AI agents the back office adds to any Factory project as a monthly premium service.
-- Apply to the Factory Supabase project as migration `factory_premium_agents`, BEFORE re-running
-- docs/factory-industry-onboarding.sql (which seeds the catalog from app/lib/onboarding/catalog-data.ts PREMIUM_AGENTS).
--
--   factory_premium_agents          the catalog: named specialists (Vesta, Janus, ...) and generic specialties
--   factory_project_premium_agents  agents added to a project: price, status (active / paused / cancelled), notes
--
-- Customers can read their own projects' agents; only Factory admins add, pause, resume or cancel them, through
-- the factory_admin_premium_agent_* functions, which also log to factory_project_events. A premium agent that maps
-- to an agent specialty also turns that specialty on in factory_project_agents (configuration.premium = true).

create table if not exists public.factory_premium_agents (
  code text primary key,
  name text not null,
  title text not null,
  specialty_code text references public.factory_agent_specialties(code),
  vertical_code text references public.factory_verticals(code),
  description text not null default '',
  monthly_price_cents integer not null check (monthly_price_cents >= 0),
  setup_credits integer not null default 0 check (setup_credits >= 0),
  monthly_credits integer not null default 0 check (monthly_credits >= 0),
  sort_order integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.factory_project_premium_agents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.factory_projects(id) on delete cascade,
  agent_code text not null references public.factory_premium_agents(code),
  display_name text not null,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  monthly_price_cents integer not null check (monthly_price_cents >= 0),
  setup_credits integer not null default 0 check (setup_credits >= 0),
  notes text,
  added_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One live (not cancelled) assignment of an agent per project.
create unique index if not exists factory_project_premium_agents_live
  on public.factory_project_premium_agents(project_id, agent_code) where status <> 'cancelled';
create index if not exists factory_project_premium_agents_project on public.factory_project_premium_agents(project_id);

alter table public.factory_premium_agents enable row level security;
alter table public.factory_project_premium_agents enable row level security;

drop policy if exists factory_premium_agents_read on public.factory_premium_agents;
create policy factory_premium_agents_read on public.factory_premium_agents
  for select to anon, authenticated using (active or (select private.factory_is_admin()));

drop policy if exists factory_project_premium_agents_read on public.factory_project_premium_agents;
create policy factory_project_premium_agents_read on public.factory_project_premium_agents
  for select to authenticated using (
    (select private.factory_is_admin())
    or exists (select 1 from public.factory_projects p
               where p.id = factory_project_premium_agents.project_id
                 and (p.created_by = (select auth.uid()) or (select private.factory_is_org_member(p.organization_id))))
  );

grant select on public.factory_premium_agents to anon, authenticated;
grant select on public.factory_project_premium_agents to authenticated;

-- Projects an admin can add agents to, with their live premium agents.
create or replace function public.factory_admin_premium_projects(p_search text default null, p_limit integer default 200)
returns table(id uuid, name text, slug text, industry text, stage text, created_at timestamptz, owner_email text,
              premium_monthly_cents bigint, agents jsonb)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.name, p.slug, p.industry, p.stage::text, p.created_at, u.email::text,
    coalesce((select sum(a.monthly_price_cents) from public.factory_project_premium_agents a where a.project_id = p.id and a.status = 'active'), 0),
    coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'agent_code', a.agent_code, 'display_name', a.display_name, 'status', a.status,
        'monthly_price_cents', a.monthly_price_cents, 'setup_credits', a.setup_credits, 'notes', a.notes,
        'started_at', a.started_at, 'paused_at', a.paused_at, 'cancelled_at', a.cancelled_at) order by a.started_at desc)
      from public.factory_project_premium_agents a where a.project_id = p.id), '[]'::jsonb)
  from public.factory_projects p
  left join auth.users u on u.id = p.created_by
  where private.factory_is_admin()
    and (p_search is null or p_search = '' or p.name ilike '%' || p_search || '%' or p.slug ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%')
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 1000)
$$;

-- Add a premium agent to a project. Price defaults to the catalog price.
create or replace function public.factory_admin_premium_agent_add(
  p_project uuid, p_agent text, p_monthly_price_cents integer default null, p_display_name text default null, p_notes text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_agent public.factory_premium_agents;
  v_id uuid;
begin
  if not private.factory_is_admin() then raise exception 'Only Factory admins can add premium agents.' using errcode = '42501'; end if;
  select * into v_agent from public.factory_premium_agents where code = p_agent and active;
  if not found then raise exception 'Unknown premium agent %.', p_agent using errcode = 'P0002'; end if;
  if not exists (select 1 from public.factory_projects where id = p_project) then raise exception 'Project not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.factory_project_premium_agents where project_id = p_project and agent_code = p_agent and status <> 'cancelled') then
    raise exception '% is already on this project.', v_agent.name using errcode = '23505';
  end if;
  if p_monthly_price_cents is not null and p_monthly_price_cents < 0 then raise exception 'Price cannot be negative.' using errcode = '22023'; end if;

  insert into public.factory_project_premium_agents(project_id, agent_code, display_name, monthly_price_cents, setup_credits, notes, added_by)
  values (p_project, p_agent, coalesce(nullif(trim(p_display_name), ''), v_agent.name), coalesce(p_monthly_price_cents, v_agent.monthly_price_cents),
          v_agent.setup_credits, nullif(trim(p_notes), ''), auth.uid())
  returning id into v_id;

  if v_agent.specialty_code is not null then
    insert into public.factory_project_agents(project_id, specialty_id, status, configuration, approved_by)
    select p_project, s.id, 'active', jsonb_build_object('premium', true, 'premium_agent_id', v_id), auth.uid()
    from public.factory_agent_specialties s where s.code = v_agent.specialty_code
    on conflict (project_id, specialty_id) do update set status = 'active',
      configuration = public.factory_project_agents.configuration || excluded.configuration, approved_by = excluded.approved_by, updated_at = now();
  end if;

  insert into public.factory_project_events(project_id, actor_id, event_type, detail)
  values (p_project, auth.uid(), 'premium_agent_added', jsonb_build_object('premium_agent_id', v_id, 'agent', p_agent, 'name', v_agent.name,
          'monthly_price_cents', coalesce(p_monthly_price_cents, v_agent.monthly_price_cents)));
  return v_id;
end;
$$;

-- Pause, resume (active) or cancel a project's premium agent.
create or replace function public.factory_admin_premium_agent_set_status(p_id uuid, p_status text, p_notes text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.factory_project_premium_agents;
  v_specialty text;
begin
  if not private.factory_is_admin() then raise exception 'Only Factory admins can change premium agents.' using errcode = '42501'; end if;
  if p_status not in ('active', 'paused', 'cancelled') then raise exception 'Status must be active, paused or cancelled.' using errcode = '22023'; end if;
  select * into v_row from public.factory_project_premium_agents where id = p_id for update;
  if not found then raise exception 'Premium agent not found.' using errcode = 'P0002'; end if;
  if v_row.status = 'cancelled' then raise exception 'A cancelled agent cannot be changed; add it again instead.' using errcode = '22023'; end if;
  if v_row.status = p_status then return; end if;

  update public.factory_project_premium_agents set
    status = p_status,
    paused_at = case when p_status = 'paused' then now() when p_status = 'active' then null else paused_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    notes = coalesce(nullif(trim(p_notes), ''), notes),
    updated_at = now()
  where id = p_id;

  select specialty_code into v_specialty from public.factory_premium_agents where code = v_row.agent_code;
  if v_specialty is not null then
    update public.factory_project_agents pa set
      status = case p_status when 'active' then 'active' when 'paused' then 'paused' else 'retired' end, updated_at = now()
    from public.factory_agent_specialties s
    where s.code = v_specialty and pa.specialty_id = s.id and pa.project_id = v_row.project_id
      and pa.configuration->>'premium_agent_id' = p_id::text;
  end if;

  insert into public.factory_project_events(project_id, actor_id, event_type, detail)
  values (v_row.project_id, auth.uid(), 'premium_agent_' || p_status,
          jsonb_build_object('premium_agent_id', p_id, 'agent', v_row.agent_code, 'name', v_row.display_name, 'from', v_row.status, 'notes', nullif(trim(p_notes), '')));
end;
$$;

revoke all on function public.factory_admin_premium_projects(text, integer) from public, anon;
revoke all on function public.factory_admin_premium_agent_add(uuid, text, integer, text, text) from public, anon;
revoke all on function public.factory_admin_premium_agent_set_status(uuid, text, text) from public, anon;
grant execute on function public.factory_admin_premium_projects(text, integer) to authenticated;
grant execute on function public.factory_admin_premium_agent_add(uuid, text, integer, text, text) to authenticated;
grant execute on function public.factory_admin_premium_agent_set_status(uuid, text, text) to authenticated;
