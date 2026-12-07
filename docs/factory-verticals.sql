-- Factory industry verticals, starting with Recycling & Scrap.
-- Apply to the AIrealsolutions.com Supabase project (the Factory database), as migration `factory_verticals_recycling`.
--
-- What it adds
--   * factory_verticals / factory_vertical_packages: an industry's onboarding catalog (base plan + upsells), readable by
--     anyone so the public wizard can show it. Prices live here so they can change without a redeploy.
--   * factory_vertical_projects: which vertical, packages, usage tier and estimate a project was onboarded with.
--   * New Factory add-ons for the recycling packages, and a "Recycling Center Base" plan.
--   * factory_vertical_onboard(): one call from the wizard creates the Factory project (or charges for it, same rule as
--     every project), intake answers, build brief, features, add-ons and a template Site Spec (v1, instant preview).
--   * factory_vertical_project_status(): what the onboarding status page shows.
--   * Free preview cap: a vertical project in its free phase gets N free Site Agent runs (default 2 = the free preview and
--     one revision) and M free Spec Agent runs (default 3). After that the project leaves its free phase, so every further
--     agent run is charged to the owner as usual. Implemented by adding one clause to private.factory_project_free_phase.

-- ---------------------------------------------------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------------------------------------------------

create table if not exists public.factory_verticals (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null,
  industry_label text not null,
  tagline text,
  plan_code text references public.factory_plans(code) on update cascade,
  free_site_spec_runs integer not null default 2 check (free_site_spec_runs between 0 and 10),
  free_synthesis_runs integer not null default 3 check (free_synthesis_runs between 0 and 10),
  usd_per_1000_credits_cents integer not null default 800 check (usd_per_1000_credits_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.factory_vertical_packages (
  id uuid primary key default gen_random_uuid(),
  vertical_code text not null references public.factory_verticals(code) on delete cascade,
  code text not null check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  kind text not null check (kind in ('base', 'agent', 'operations', 'usage')),
  name text not null,
  summary text not null,
  details text[] not null default '{}',
  addon_code text references public.factory_addons(code) on update cascade,
  agent_codes text[] not null default '{}',
  monthly_price_cents integer not null default 0 check (monthly_price_cents >= 0),
  setup_credits integer not null default 0 check (setup_credits >= 0),
  monthly_credits integer not null default 0 check (monthly_credits >= 0),
  needs_approval boolean not null default false,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (vertical_code, code)
);

create table if not exists public.factory_vertical_projects (
  project_id uuid primary key references public.factory_projects(id) on delete cascade,
  vertical_code text not null references public.factory_verticals(code),
  packages text[] not null default '{}',
  usage_tier text,
  model_preference text,
  estimate jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.factory_verticals enable row level security;
alter table public.factory_vertical_packages enable row level security;
alter table public.factory_vertical_projects enable row level security;

drop policy if exists factory_verticals_read on public.factory_verticals;
create policy factory_verticals_read on public.factory_verticals for select to anon, authenticated using (active);
drop policy if exists factory_vertical_packages_read on public.factory_vertical_packages;
create policy factory_vertical_packages_read on public.factory_vertical_packages for select to anon, authenticated
  using (active and exists (select 1 from public.factory_verticals v where v.code = vertical_code and v.active));
drop policy if exists factory_vertical_projects_read on public.factory_vertical_projects;
create policy factory_vertical_projects_read on public.factory_vertical_projects for select to authenticated
  using ((select private.factory_can_access_project(project_id)));
-- No insert/update/delete policies: rows are written only by factory_vertical_onboard (security definer).

grant select on public.factory_verticals, public.factory_vertical_packages to anon, authenticated;
grant select on public.factory_vertical_projects to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Recycling seed: plan, add-ons, vertical, packages
-- ---------------------------------------------------------------------------------------------------------------------

insert into public.factory_plans(code, name, monthly_price_cents, included_credits, overage_enabled, overage_price_per_1000_credits_cents, active)
values ('recycling_base', 'Recycling Center Base', 29900, 25000, true, 800, true)
on conflict (code) do nothing;

insert into public.factory_addons(code, name, category, description, setup_credit_estimate, monthly_credit_estimate, external_cost_notes, billing_mode)
values
  ('recycling_website', 'Recycling Website Upgrade', 'Marketing',
   'Mobile website with a live price board, "Can I recycle this?" checker, prep guides, container requests and local SEO pages.',
   1200, 150, 'Domain and hosting at cost.', 'hybrid'),
  ('market_price_research', 'Market Price Research', 'AI & Data',
   'Weekly report comparing scrap market indicators with your buy prices, with suggested price changes for staff to approve.',
   400, 600, 'Paid market-data feeds optional.', 'usage'),
  ('buyer_research', 'Buyer Research', 'AI & Data',
   'Finds and ranks mills, foundries, brokers and exporters for your processed material and loads them into the CRM.',
   500, 500, null, 'usage'),
  ('yard_assistant', 'AI Yard Assistant', 'AI Agents',
   '24/7 chat on your website and Facebook that answers "do you take…", today''s prices, hours and prep rules from your own data.',
   600, 1500, null, 'usage'),
  ('social_autopilot', 'Social Autopilot Agent', 'AI Agents',
   'Drafts posts for price changes, accepted-material tips and community news; you approve before anything is posted.',
   300, 1200, null, 'usage'),
  ('price_watch_agent', 'Price Watch Agent', 'AI Agents',
   'Watches market indicators daily and alerts you when your margin on a grade is squeezed or a price change is due.',
   300, 900, null, 'usage'),
  ('buyer_outreach_agent', 'Buyer Outreach Agent', 'AI Agents',
   'Drafts quote requests to buyers, tracks replies and compares offers per load; sending needs your approval.',
   400, 1500, 'Email sending at cost.', 'usage'),
  ('seller_price_alerts', 'Seller Price Alerts', 'Communications',
   'Sellers sign up for a text or email when the grades they care about move.',
   300, 400, 'SMS at carrier cost.', 'usage'),
  ('scale_checkin', 'Scale-House Pre-Check-In', 'Operations',
   'Sellers register ID and vehicle before arriving; staff see a queue and today''s volume. Supports state record-keeping.',
   900, 300, null, 'hybrid'),
  ('container_dispatch', 'Container Dispatch Board', 'Operations',
   'Container requests, "full" pickups, a daily route list and where every container is.',
   800, 250, null, 'hybrid')
on conflict (code) do update set
  name = excluded.name, category = excluded.category, description = excluded.description,
  setup_credit_estimate = excluded.setup_credit_estimate, monthly_credit_estimate = excluded.monthly_credit_estimate,
  external_cost_notes = excluded.external_cost_notes, billing_mode = excluded.billing_mode, updated_at = now();

insert into public.factory_verticals(code, name, industry_label, tagline, plan_code, free_site_spec_runs, free_synthesis_runs, usd_per_1000_credits_cents)
values ('recycling', 'Recycling & Scrap', 'Recycling & scrap metal',
        'More sellers, faster scale house, better prices for what you ship.', 'recycling_base', 2, 3, 800)
on conflict (code) do nothing;

insert into public.factory_vertical_packages
  (vertical_code, code, kind, name, summary, details, addon_code, agent_codes, monthly_price_cents, setup_credits, monthly_credits, needs_approval, sort_order)
values
  -- Base plan: always included
  ('recycling', 'website', 'base', 'Website upgrade',
   'A mobile site that shows prices and exactly what to bring.',
   array['Live price board staff update from a phone', '"Can I recycle this?" checker with prep rules', 'Container request and contact forms', 'Local SEO pages for every material'],
   'recycling_website', array['marketing','seo','content'], 0, 15000, 150, false, 10),
  ('recycling', 'accounting', 'base', 'Accounting upgrade',
   'Books set up for a scrap business: purchases, sales to mills, cash payouts.',
   array['Scrap-specific chart of accounts', 'Daily scale-ticket payout reconciliation', 'Margin by grade and by buyer'],
   'accounting_core', array['accounting'], 0, 4000, 150, false, 20),
  ('recycling', 'crm', 'base', 'CRM',
   'One list of sellers, commercial accounts, container customers and buyers.',
   array['Commercial account pipeline', 'Container customer history', 'Buyer contacts and quotes'],
   'crm', array['crm'], 0, 4000, 180, false, 30),
  ('recycling', 'social', 'base', 'Social media tools',
   'Post price updates and "what we take" tips without starting from scratch.',
   array['Post templates for price changes', 'Content calendar', 'Facebook and Google Business posting'],
   'social_media', array['content','marketing'], 0, 3000, 220, false, 40),
  ('recycling', 'price_research', 'base', 'Market price research',
   'Know when your buy prices are out of line with the market.',
   array['Weekly market report by grade', 'Suggested buy-price changes for you to approve', 'Competitor posted-price check'],
   'market_price_research', array['accounting'], 0, 5000, 600, true, 50),
  ('recycling', 'buyer_research', 'base', 'Buyer research',
   'Find better buyers for the material you process.',
   array['Ranked list of mills, foundries, brokers and exporters', 'Freight distance and grade fit', 'Loaded into your CRM'],
   'buyer_research', array['crm','marketing'], 0, 5000, 500, false, 60),
  -- AI agent upsells
  ('recycling', 'yard_assistant', 'agent', 'AI Yard Assistant',
   'Answers customers 24/7 from your own prices and rules.',
   array['Website and Facebook chat', 'Knows today''s prices and prep rules', 'Hands off to staff when unsure'],
   'yard_assistant', array['automation'], 9900, 8000, 1500, false, 110),
  ('recycling', 'social_autopilot', 'agent', 'Social Autopilot',
   'Drafts and schedules posts every time prices change.',
   array['Drafts in your voice', 'You approve before posting', 'Weekly performance summary'],
   'social_autopilot', array['content','automation'], 7900, 4000, 1200, true, 120),
  ('recycling', 'price_watch', 'agent', 'Price Watch Agent',
   'Daily margin alerts per grade.',
   array['Daily market check', 'Alert when margin is squeezed', 'Suggested new buy price'],
   'price_watch_agent', array['accounting','automation'], 6900, 4000, 900, true, 130),
  ('recycling', 'buyer_outreach', 'agent', 'Buyer Outreach Agent',
   'Gets quotes from buyers for each load and compares them.',
   array['Drafts quote requests', 'Tracks replies and offers', 'You approve every send'],
   'buyer_outreach_agent', array['crm','automation'], 12900, 6000, 1500, true, 140),
  -- Operations upsells
  ('recycling', 'price_alerts', 'operations', 'Seller price alerts',
   'Text or email sellers when their grades move.',
   array['Sign-up on your price board', 'Alerts by grade', 'Opt-out handled'],
   'seller_price_alerts', array['automation'], 3900, 4000, 400, false, 210),
  ('recycling', 'scale_checkin', 'operations', 'Scale-house pre-check-in',
   'Shorter lines and cleaner records.',
   array['ID and vehicle captured before arrival', 'Live queue for staff', 'Daily volume dashboard'],
   'scale_checkin', array['developer'], 7900, 10000, 300, false, 220),
  ('recycling', 'container_dispatch', 'operations', 'Container dispatch board',
   'Every container, request and pickup in one place.',
   array['Request and "full" pickups', 'Daily route list', 'Container locations'],
   'container_dispatch', array['developer'], 5900, 9000, 250, false, 230),
  -- Token-based AI usage tiers (pick one)
  ('recycling', 'usage_light', 'usage', 'AI usage: Light',
   'For a small yard using the base tools.', array['5,000 extra AI credits a month'], null, '{}', 3900, 0, 5000, false, 310),
  ('recycling', 'usage_standard', 'usage', 'AI usage: Standard',
   'For a yard running one or two agents.', array['15,000 extra AI credits a month'], null, '{}', 9900, 0, 15000, false, 320),
  ('recycling', 'usage_heavy', 'usage', 'AI usage: Heavy',
   'For multi-site yards running several agents.', array['40,000 extra AI credits a month'], null, '{}', 24900, 0, 40000, false, 330)
on conflict (vertical_code, code) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- Free preview cap
-- ---------------------------------------------------------------------------------------------------------------------

-- True once a vertical project has used its free Site Agent runs or its free Spec Agent runs.
-- Failed or canceled runs are refunded by factory_agent_run_settle and do not count.
create or replace function private.factory_vertical_free_cap_reached(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select
      (select count(*) from public.factory_agent_runs r
        where r.project_id = pid and r.metadata->>'stage' = 'architecture' and r.metadata->>'free_project' = 'true'
          and r.status not in ('failed', 'canceled')) >= v.free_site_spec_runs
      or
      (select count(*) from public.factory_agent_runs r
        where r.project_id = pid and r.metadata->>'stage' = 'synthesis' and r.metadata->>'free_project' = 'true'
          and r.status not in ('failed', 'canceled')) >= v.free_synthesis_runs
    from public.factory_vertical_projects vp
    join public.factory_verticals v on v.code = vp.vertical_code
    where vp.project_id = pid
  ), false);
$$;
revoke all on function private.factory_vertical_free_cap_reached(uuid) from public, anon, authenticated;

-- Same definition as migration `factory_project_allowance`, plus the vertical cap clause at the end.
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
                   where l.project_id = pid and l.metadata->>'kind' = 'github_repo'), 0) <= 0
     and not private.factory_vertical_free_cap_reached(pid);
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------------------------------------------------

create or replace function public.factory_vertical_onboard(
  p_vertical text,
  p_name text,
  p_summary text,
  p_answers jsonb,
  p_packages text[],
  p_usage_tier text,
  p_model_preference text,
  p_brief text,
  p_site_spec jsonb,
  p_estimate jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_vertical public.factory_verticals%rowtype;
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_org uuid;
  v_project uuid;
  v_slug text;
  v_packages text[];
  v_unknown text[];
  v_free boolean;
  v_answer jsonb;
  v_section text;
  v_key text;
  v_count int := 0;
  pkg record;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select * into v_vertical from public.factory_verticals where code = p_vertical and active;
  if not found then
    raise exception 'Unknown industry.' using errcode = '22023';
  end if;
  if length(v_name) < 2 then
    raise exception 'Enter your business name.' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) > 120 then
    raise exception 'Invalid answers.' using errcode = '22023';
  end if;
  if p_site_spec is null or jsonb_typeof(p_site_spec) <> 'object' or pg_column_size(p_site_spec) > 200000 then
    raise exception 'Invalid site preview.' using errcode = '22023';
  end if;
  if length(coalesce(p_brief, '')) > 40000 or length(coalesce(p_summary, '')) > 2000 then
    raise exception 'Brief too long.' using errcode = '22023';
  end if;
  if p_estimate is null or jsonb_typeof(p_estimate) <> 'object' or pg_column_size(p_estimate) > 20000 then
    raise exception 'Invalid estimate.' using errcode = '22023';
  end if;

  -- Packages: base packages always, plus valid upsells, plus at most one usage tier.
  select array_agg(x) into v_unknown
  from unnest(coalesce(p_packages, '{}')) x
  where not exists (select 1 from public.factory_vertical_packages p
                    where p.vertical_code = p_vertical and p.code = x and p.active);
  if v_unknown is not null then
    raise exception 'Unknown option: %.', array_to_string(v_unknown, ', ') using errcode = '22023';
  end if;
  if p_usage_tier is not null and not exists (select 1 from public.factory_vertical_packages p
      where p.vertical_code = p_vertical and p.code = p_usage_tier and p.kind = 'usage' and p.active) then
    raise exception 'Unknown AI usage tier.' using errcode = '22023';
  end if;
  select array_agg(p.code order by p.sort_order) into v_packages
  from public.factory_vertical_packages p
  where p.vertical_code = p_vertical and p.active and p.kind <> 'usage'
    and (p.kind = 'base' or p.code = any(coalesce(p_packages, '{}')));
  if p_usage_tier is not null then
    v_packages := v_packages || p_usage_tier;
  end if;

  -- Organization: the caller's first organization they own or administer, else a new one.
  select m.organization_id into v_org
  from public.factory_memberships m
  join public.factory_organizations o on o.id = m.organization_id
  where m.user_id = v_uid and m.role in ('owner', 'admin')
  order by o.created_at
  limit 1;
  if v_org is null then
    insert into public.factory_organizations(name, slug, created_by)
    values (v_name, left(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), 40) || '-' || substr(md5(gen_random_uuid()::text), 1, 6), v_uid)
    returning id into v_org;
  end if;

  -- Project (the start-charge trigger applies the normal 2-free-projects rule and may raise P0402).
  v_slug := btrim(left(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), 40), '-') || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
  insert into public.factory_projects(organization_id, name, slug, industry, summary, stage, progress, infrastructure_mode,
    data_classification, created_by, project_type, next_action, automation_summary)
  values (v_org, v_name, v_slug, v_vertical.industry_label, nullif(left(btrim(coalesce(p_summary, '')), 2000), ''), 'discovery', 20, 'shared',
    'business_confidential', v_uid, 'client_build',
    'Review your instant preview, then generate the AI version (free preview + 1 revision).',
    (select string_agg(p.name, ', ' order by p.sort_order) from public.factory_vertical_packages p
      where p.vertical_code = p_vertical and p.code = any(v_packages) and p.kind in ('agent', 'operations')))
  returning id into v_project;

  -- Intake answers
  for v_answer in select value from jsonb_array_elements(p_answers) loop
    v_section := v_answer->>'section';
    v_key := v_answer->>'field_key';
    if v_section is null or v_section not in ('idea', 'discovery', 'users', 'workflow', 'data', 'scope')
       or v_key is null or v_key !~ '^[a-z][a-z0-9_]{0,59}$' or pg_column_size(v_answer->'answer') > 8000 then
      raise exception 'Invalid answer %.', coalesce(v_key, '?') using errcode = '22023';
    end if;
    insert into public.factory_intake_answers(project_id, section, field_key, answer)
    values (v_project, v_section, v_key, coalesce(v_answer->'answer', 'null'::jsonb))
    on conflict (project_id, field_key) do update set answer = excluded.answer, updated_at = now();
  end loop;
  insert into public.factory_intake_answers(project_id, section, field_key, answer)
  values (v_project, 'workflow', 'vertical_packages', to_jsonb(v_packages)),
         (v_project, 'scope', 'model_preference', to_jsonb(coalesce(p_model_preference, 'balanced')))
  on conflict (project_id, field_key) do update set answer = excluded.answer, updated_at = now();

  -- Build brief v1 (the Spec Agent reads the latest brief)
  insert into public.factory_build_briefs(project_id, version, content, structured_brief, created_by)
  values (v_project, 1, coalesce(nullif(p_brief, ''), v_name),
    jsonb_build_object('vertical', p_vertical, 'packages', to_jsonb(v_packages), 'usage_tier', p_usage_tier,
                       'model_preference', p_model_preference, 'estimate', p_estimate, 'factoryVersion', 1),
    v_uid);

  -- Features and add-ons from the packages
  for pkg in select * from public.factory_vertical_packages p
             where p.vertical_code = p_vertical and p.code = any(v_packages) order by p.sort_order loop
    v_count := v_count + 1;
    if pkg.kind <> 'usage' then
      insert into public.factory_features(project_id, name, description, priority, status, sort_order)
      values (v_project, pkg.name, pkg.summary || case when array_length(pkg.details, 1) > 0
                then E'\n- ' || array_to_string(pkg.details, E'\n- ') else '' end,
              case when pkg.kind = 'base' then 'mvp' else 'next' end, 'planned', v_count * 10);
    end if;
    if pkg.addon_code is not null then
      insert into public.factory_project_addons(project_id, addon_id, status, configuration, monthly_credit_budget, notes, created_by)
      select v_project, a.id, 'approved',
             jsonb_build_object('vertical', p_vertical, 'package', pkg.code, 'kind', pkg.kind, 'needs_approval', pkg.needs_approval,
                                'agents', to_jsonb(pkg.agent_codes)),
             pkg.monthly_credits, 'Chosen in ' || v_vertical.name || ' onboarding', v_uid
      from public.factory_addons a where a.code = pkg.addon_code
      on conflict (project_id, addon_id) do nothing;
    end if;
  end loop;

  -- Template Site Spec v1: the instant preview. The preview renderer sanitizes it on every read.
  insert into public.factory_site_specs(project_id, version, content, status, source, created_by)
  values (v_project, 1, p_site_spec, 'draft', 'template', v_uid);

  insert into public.factory_vertical_projects(project_id, vertical_code, packages, usage_tier, model_preference, estimate, created_by)
  values (v_project, p_vertical, v_packages, p_usage_tier, left(p_model_preference, 40), p_estimate, v_uid);

  insert into public.factory_project_events(project_id, actor_id, event_type, detail)
  values (v_project, v_uid, 'vertical.onboarded',
          jsonb_build_object('vertical', p_vertical, 'packages', to_jsonb(v_packages), 'usage_tier', p_usage_tier)),
         (v_project, v_uid, 'site_spec.generated', jsonb_build_object('version', 1, 'source', 'template'));

  select s.free into v_free from private.factory_project_starts s where s.project_id = v_project;

  return jsonb_build_object('project_id', v_project, 'slug', v_slug, 'organization_id', v_org,
                            'free_project', coalesce(v_free, false), 'site_spec_version', 1, 'packages', to_jsonb(v_packages));
end;
$$;
revoke all on function public.factory_vertical_onboard(text, text, text, jsonb, text[], text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.factory_vertical_onboard(text, text, text, jsonb, text[], text, text, text, jsonb, jsonb) to authenticated;

-- What the onboarding status page shows. Members only.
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
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  if not private.factory_can_access_project(p_project) then
    raise exception 'Project not available.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'project_id', p.id, 'name', p.name, 'slug', p.slug, 'stage', p.stage, 'progress', p.progress, 'next_action', p.next_action,
    'vertical', vp.vertical_code, 'packages', to_jsonb(vp.packages), 'usage_tier', vp.usage_tier, 'estimate', vp.estimate,
    'free_phase', private.factory_project_free_phase(p.id),
    'free_site_spec_runs', v.free_site_spec_runs,
    'free_synthesis_runs', v.free_synthesis_runs,
    'site_spec_runs_used', (select count(*) from public.factory_agent_runs ar where ar.project_id = p.id
        and ar.metadata->>'stage' = 'architecture' and ar.metadata->>'free_project' = 'true' and ar.status not in ('failed', 'canceled')),
    'synthesis_runs_used', (select count(*) from public.factory_agent_runs ar where ar.project_id = p.id
        and ar.metadata->>'stage' = 'synthesis' and ar.metadata->>'free_project' = 'true' and ar.status not in ('failed', 'canceled')),
    'has_approved_synthesis', exists(select 1 from public.factory_product_syntheses s where s.project_id = p.id and s.status = 'approved'),
    'site_spec', (select jsonb_build_object('version', s.version, 'status', s.status, 'source', s.source, 'created_at', s.created_at)
                  from public.factory_site_specs s where s.project_id = p.id order by s.version desc limit 1),
    'approved_site_spec_version', (select max(s.version) from public.factory_site_specs s where s.project_id = p.id and s.status = 'approved'),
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

-- Public catalog for the wizard in one call: the vertical, its active packages and its plan (factory_plans is readable
-- only by signed-in users, so the plan's public price is exposed through here).
create or replace function public.factory_vertical_catalog(p_vertical text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'vertical', jsonb_build_object('code', v.code, 'name', v.name, 'industry_label', v.industry_label, 'tagline', v.tagline,
      'plan_code', v.plan_code, 'free_site_spec_runs', v.free_site_spec_runs, 'free_synthesis_runs', v.free_synthesis_runs,
      'usd_per_1000_credits_cents', v.usd_per_1000_credits_cents),
    'plan', (select jsonb_build_object('code', p.code, 'name', p.name, 'monthly_price_cents', p.monthly_price_cents,
                                       'included_credits', p.included_credits)
             from public.factory_plans p where p.code = v.plan_code and p.active),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('code', k.code, 'kind', k.kind, 'name', k.name, 'summary', k.summary,
        'details', to_jsonb(k.details), 'addon_code', k.addon_code, 'agent_codes', to_jsonb(k.agent_codes),
        'monthly_price_cents', k.monthly_price_cents, 'setup_credits', k.setup_credits, 'monthly_credits', k.monthly_credits,
        'needs_approval', k.needs_approval, 'sort_order', k.sort_order) order by k.sort_order)
      from public.factory_vertical_packages k where k.vertical_code = v.code and k.active), '[]'::jsonb))
  from public.factory_verticals v
  where v.code = p_vertical and v.active;
$$;
revoke all on function public.factory_vertical_catalog(text) from public;
grant execute on function public.factory_vertical_catalog(text) to anon, authenticated;
