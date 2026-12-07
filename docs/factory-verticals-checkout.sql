-- Factory verticals, part 2: self-serve upgrades, revision requests, checkout link and pay-to-unlock.
-- Applied as migration `factory_verticals_checkout`. Builds on docs/factory-verticals.sql.
--
-- Flow: a yard builds its preview free (2 Site Agent runs) -> adds or removes add-ons any time ->
-- "Launch" creates an invoice (server route /api/recycling/checkout, priced from this database) -> the yard pays on
-- /pay/<token> (Stripe) -> when the invoice turns `paid`, a trigger grants the build credits, advances the project
-- and reminds the owner. Manual payments recorded in Billing unlock the project the same way.

alter table public.factory_vertical_projects
  add column if not exists status text not null default 'preview',
  add column if not exists invoice_id uuid references public.bill_invoices(id) on delete set null,
  add column if not exists checkout jsonb not null default '{}'::jsonb,
  add column if not exists paid_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.factory_vertical_projects add constraint factory_vertical_projects_status_check
    check (status in ('preview', 'checkout', 'paid', 'building', 'live'));
exception when duplicate_object then null; end $$;
create index if not exists factory_vertical_projects_invoice on public.factory_vertical_projects(invoice_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- Upgrades: change add-ons and AI usage tier after onboarding (members only)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.factory_vertical_update_packages(p_project uuid, p_packages text[], p_usage_tier text, p_estimate jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  vp public.factory_vertical_projects%rowtype;
  v_packages text[];
  v_unknown text[];
  v_added text[];
  pkg record;
begin
  if v_uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if not private.factory_can_access_project(p_project) then raise exception 'Project not available.' using errcode = '42501'; end if;
  select * into vp from public.factory_vertical_projects where project_id = p_project for update;
  if not found then raise exception 'Not an industry project.' using errcode = '22023'; end if;
  if p_estimate is null or jsonb_typeof(p_estimate) <> 'object' or pg_column_size(p_estimate) > 20000 then
    raise exception 'Invalid estimate.' using errcode = '22023';
  end if;

  select array_agg(x) into v_unknown from unnest(coalesce(p_packages, '{}')) x
  where not exists (select 1 from public.factory_vertical_packages p where p.vertical_code = vp.vertical_code and p.code = x and p.active);
  if v_unknown is not null then raise exception 'Unknown option: %.', array_to_string(v_unknown, ', ') using errcode = '22023'; end if;
  if p_usage_tier is not null and not exists (select 1 from public.factory_vertical_packages p
      where p.vertical_code = vp.vertical_code and p.code = p_usage_tier and p.kind = 'usage' and p.active) then
    raise exception 'Unknown AI usage tier.' using errcode = '22023';
  end if;

  select array_agg(p.code order by p.sort_order) into v_packages
  from public.factory_vertical_packages p
  where p.vertical_code = vp.vertical_code and p.active and p.kind <> 'usage'
    and (p.kind = 'base' or p.code = any(coalesce(p_packages, '{}')));
  if p_usage_tier is not null then v_packages := v_packages || p_usage_tier; end if;
  select array_agg(x) into v_added from unnest(v_packages) x where not (x = any(vp.packages));

  -- Add-ons: approve chosen ones, retire dropped ones (base add-ons are never dropped)
  for pkg in select p.* from public.factory_vertical_packages p where p.vertical_code = vp.vertical_code and p.addon_code is not null loop
    if pkg.code = any(v_packages) then
      insert into public.factory_project_addons(project_id, addon_id, status, configuration, monthly_credit_budget, notes, created_by)
      select p_project, a.id, 'approved',
             jsonb_build_object('vertical', vp.vertical_code, 'package', pkg.code, 'kind', pkg.kind, 'needs_approval', pkg.needs_approval, 'agents', to_jsonb(pkg.agent_codes)),
             pkg.monthly_credits, 'Added as an upgrade', v_uid
      from public.factory_addons a where a.code = pkg.addon_code
      on conflict (project_id, addon_id) do update set status = 'approved', updated_at = now()
        where public.factory_project_addons.status = 'retired';
      if not exists (select 1 from public.factory_features f where f.project_id = p_project and f.name = pkg.name) then
        insert into public.factory_features(project_id, name, description, priority, status, sort_order)
        values (p_project, pkg.name, pkg.summary, case when pkg.kind = 'base' then 'mvp' else 'next' end, 'planned', pkg.sort_order);
      end if;
    else
      update public.factory_project_addons pa set status = 'retired', updated_at = now()
      from public.factory_addons a
      where pa.project_id = p_project and pa.addon_id = a.id and a.code = pkg.addon_code and pa.status <> 'retired';
    end if;
  end loop;

  update public.factory_vertical_projects
     set packages = v_packages, usage_tier = p_usage_tier, estimate = p_estimate, updated_at = now()
   where project_id = p_project;
  insert into public.factory_intake_answers(project_id, section, field_key, answer)
  values (p_project, 'workflow', 'vertical_packages', to_jsonb(v_packages))
  on conflict (project_id, field_key) do update set answer = excluded.answer, updated_at = now();
  insert into public.factory_project_events(project_id, actor_id, event_type, detail)
  values (p_project, v_uid, 'vertical.packages_changed', jsonb_build_object('packages', to_jsonb(v_packages), 'added', to_jsonb(coalesce(v_added, '{}'))));

  return jsonb_build_object('packages', to_jsonb(v_packages), 'usage_tier', p_usage_tier, 'status', vp.status);
end;
$$;
revoke all on function public.factory_vertical_update_packages(uuid, text[], text, jsonb) from public, anon;
grant execute on function public.factory_vertical_update_packages(uuid, text[], text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Revision requests: the owner's notes are added to the intake, so the next Spec Agent and Site Agent runs use them
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.factory_vertical_request_revision(p_project uuid, p_notes text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_notes text := left(btrim(coalesce(p_notes, '')), 2000);
  v_list jsonb;
begin
  if v_uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if not private.factory_can_access_project(p_project) then raise exception 'Project not available.' using errcode = '42501'; end if;
  if not exists (select 1 from public.factory_vertical_projects where project_id = p_project) then
    raise exception 'Not an industry project.' using errcode = '22023';
  end if;
  if length(v_notes) < 3 then raise exception 'Tell us what to change.' using errcode = '22023'; end if;

  select coalesce(answer, '[]'::jsonb) into v_list from public.factory_intake_answers
   where project_id = p_project and field_key = 'revision_requests';
  v_list := coalesce(v_list, '[]'::jsonb);
  if jsonb_typeof(v_list) <> 'array' then v_list := '[]'::jsonb; end if;
  if jsonb_array_length(v_list) >= 20 then raise exception 'Too many revision requests on this project.' using errcode = '22023'; end if;
  v_list := v_list || jsonb_build_array(jsonb_build_object('at', now(), 'notes', v_notes));

  insert into public.factory_intake_answers(project_id, section, field_key, answer)
  values (p_project, 'scope', 'revision_requests', v_list)
  on conflict (project_id, field_key) do update set answer = excluded.answer, updated_at = now();
  insert into public.factory_project_events(project_id, actor_id, event_type, detail)
  values (p_project, v_uid, 'vertical.revision_requested', jsonb_build_object('notes', v_notes));
  return jsonb_array_length(v_list);
end;
$$;
revoke all on function public.factory_vertical_request_revision(uuid, text) from public, anon;
grant execute on function public.factory_vertical_request_revision(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Pay to unlock: when a linked invoice becomes paid (Stripe webhook or a manual payment), grant the build credits,
-- move the project forward and remind the owner. Runs once per invoice.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.factory_vertical_on_invoice_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  vp public.factory_vertical_projects%rowtype;
  p public.factory_projects%rowtype;
  v_credits bigint;
begin
  if new.status <> 'paid' or old.status = 'paid' then return new; end if;
  select * into vp from public.factory_vertical_projects where invoice_id = new.id for update;
  if not found or vp.paid_at is not null then return new; end if;
  select * into p from public.factory_projects where id = vp.project_id;

  v_credits := greatest(0, least(500000, coalesce((vp.checkout->>'setup_credits')::bigint, 0)));
  if v_credits > 0 then
    insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits, balance_bucket, description, idempotency_key, metadata)
    values (p.organization_id, p.id, p.created_by, 'purchase', v_credits, 'purchased',
            'Build credits paid with invoice ' || coalesce(new.number, new.id::text), 'vertical_paid:' || new.id,
            jsonb_build_object('kind', 'vertical_build', 'invoice_id', new.id, 'vertical', vp.vertical_code))
    on conflict (idempotency_key) do nothing;
  end if;

  update public.factory_vertical_projects set status = 'paid', paid_at = now(), updated_at = now() where project_id = vp.project_id;
  update public.factory_projects
     set stage = case when stage in ('discovery', 'prototype') then 'architecture'::public.factory_project_stage else stage end,
         progress = greatest(progress, 35),
         next_action = 'Paid — AI Real Solutions is building the approved preview into the live system.',
         updated_at = now()
   where id = vp.project_id;
  insert into public.factory_project_events(project_id, actor_id, event_type, detail)
  values (vp.project_id, null, 'vertical.paid', jsonb_build_object('invoice_id', new.id, 'number', new.number, 'credits', v_credits, 'total_cents', new.total_cents));
  insert into public.office_reminders(title, remind_at)
  values ('New ' || vp.vertical_code || ' customer paid: ' || p.name || ' (' || coalesce(new.number, 'invoice') || '). Start the build: /factory/projects/' || p.slug, now());
  return new;
end;
$$;
revoke all on function private.factory_vertical_on_invoice_paid() from public, anon, authenticated;

drop trigger if exists factory_vertical_invoice_paid on public.bill_invoices;
create trigger factory_vertical_invoice_paid after update of status on public.bill_invoices
  for each row execute function private.factory_vertical_on_invoice_paid();

-- Status now includes the launch state and the open invoice's pay token (members only, via the existing function).
create or replace function public.factory_vertical_project_status(p_project uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r jsonb;
begin
  if v_uid is null then raise exception 'Sign in first.' using errcode = '28000'; end if;
  if not private.factory_can_access_project(p_project) then raise exception 'Project not available.' using errcode = '42501'; end if;

  select jsonb_build_object(
    'project_id', p.id, 'name', p.name, 'slug', p.slug, 'stage', p.stage, 'progress', p.progress, 'next_action', p.next_action,
    'vertical', vp.vertical_code, 'packages', to_jsonb(vp.packages), 'usage_tier', vp.usage_tier, 'estimate', vp.estimate,
    'launch_status', vp.status, 'paid_at', vp.paid_at, 'checkout', vp.checkout,
    'invoice', (select jsonb_build_object('number', i.number, 'status', i.status, 'total_cents', i.total_cents, 'balance_cents', i.balance_cents, 'pay_token', i.public_token)
                from public.bill_invoices i where i.id = vp.invoice_id),
    'free_phase', private.factory_project_free_phase(p.id),
    'free_site_spec_runs', v.free_site_spec_runs,
    'free_synthesis_runs', v.free_synthesis_runs,
    'site_spec_runs_used', (select count(*) from public.factory_agent_runs ar where ar.project_id = p.id
        and ar.metadata->>'stage' = 'architecture' and ar.metadata->>'free_project' = 'true' and ar.status not in ('failed', 'canceled')),
    'synthesis_runs_used', (select count(*) from public.factory_agent_runs ar where ar.project_id = p.id
        and ar.metadata->>'stage' = 'synthesis' and ar.metadata->>'free_project' = 'true' and ar.status not in ('failed', 'canceled')),
    'running', exists(select 1 from public.factory_agent_runs ar where ar.project_id = p.id and ar.status = 'running' and ar.started_at > now() - interval '10 minutes'),
    'has_approved_synthesis', exists(select 1 from public.factory_product_syntheses s where s.project_id = p.id and s.status = 'approved'),
    'site_spec', (select jsonb_build_object('version', s.version, 'status', s.status, 'source', s.source, 'created_at', s.created_at)
                  from public.factory_site_specs s where s.project_id = p.id order by s.version desc limit 1),
    'approved_site_spec_version', (select max(s.version) from public.factory_site_specs s where s.project_id = p.id and s.status = 'approved'),
    'revisions', coalesce((select jsonb_array_length(a.answer) from public.factory_intake_answers a
                           where a.project_id = p.id and a.field_key = 'revision_requests' and jsonb_typeof(a.answer) = 'array'), 0),
    'credit_balance', (select coalesce(sum(l.credits), 0) from public.factory_credit_ledger l where l.user_id = v_uid)
  ) into r
  from public.factory_projects p
  left join public.factory_vertical_projects vp on vp.project_id = p.id
  left join public.factory_verticals v on v.code = vp.vertical_code
  where p.id = p_project;
  return r;
end;
$$;
revoke all on function public.factory_vertical_project_status(uuid) from public, anon;
grant execute on function public.factory_vertical_project_status(uuid) to authenticated;
