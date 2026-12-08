-- Signed-in customers start new onboarding builds without registering again; repeat builds cost credits.
-- Applied to the AIrealsolutions.com Supabase project as migration `factory_onboarding_signed_in_start`.
--
-- Rules
--   * A customer's first build is free (it is their registration).
--   * Every later build costs private.factory_onboarding_build_cost() credits (25), charged to the user's wallet
--     when the build row is created. A short balance blocks the start (P0402).
--   * factory_onboarding_start: one click for signed-in users. Contact details are copied from their latest build.
--   * factory_onboarding_register charges the same way, so the fee can't be skipped by calling it directly.
--   * factory_onboarding_start_quote: what the next build costs, the balance, and the details we'll reuse.

create or replace function private.factory_onboarding_build_cost()
returns bigint language sql immutable set search_path = '' as $$ select 25::bigint $$;

-- Charge for a new build (call after inserting it). Free for the user's first build.
create or replace function private.factory_onboarding_charge(p_uid uuid, p_build uuid, p_label text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cost bigint := private.factory_onboarding_build_cost();
  v_balance bigint;
  v_org uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('factory_wallet:' || p_uid::text, 0));
  if not exists (select 1 from public.factory_onboarding_builds where user_id = p_uid and id <> p_build) then
    return 0;
  end if;
  select coalesce(sum(credits), 0) into v_balance from public.factory_credit_ledger where user_id = p_uid;
  if v_balance < v_cost then
    raise exception 'Not enough Factory Credits: starting a new build costs %. Your balance is %.', v_cost, v_balance
      using errcode = 'P0402';
  end if;
  select m.organization_id into v_org
  from public.factory_memberships m join public.factory_organizations o on o.id = m.organization_id
  where m.user_id = p_uid and m.role in ('owner', 'admin') order by o.created_at limit 1;
  if v_org is null then
    select organization_id into v_org from public.factory_credit_ledger where user_id = p_uid order by created_at desc limit 1;
  end if;
  insert into public.factory_credit_ledger(organization_id, user_id, entry_type, credits, balance_bucket, description,
    idempotency_key, metadata)
  values (v_org, p_uid, 'usage', -v_cost, 'included', 'New build: ' || left(coalesce(p_label, 'onboarding'), 160),
    'onboarding_build:' || p_build, jsonb_build_object('kind', 'onboarding_build', 'build_id', p_build))
  on conflict (idempotency_key) do nothing;
  return v_cost;
end;
$$;
revoke all on function private.factory_onboarding_charge(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.factory_onboarding_start_quote()
returns table(cost bigint, balance bigint, contact_name text, business_name text, phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select 1 from public.factory_onboarding_builds b where b.user_id = x.uid)
              then private.factory_onboarding_build_cost() else 0 end,
         (select coalesce(sum(l.credits), 0)::bigint from public.factory_credit_ledger l where l.user_id = x.uid),
         lb.contact_name, lb.business_name, lb.phone
  from (select (select auth.uid()) uid) x
  left join lateral (select b.contact_name, b.business_name, b.phone from public.factory_onboarding_builds b
                     where b.user_id = x.uid order by b.started_at desc limit 1) lb on true
  where x.uid is not null;
$$;
revoke all on function public.factory_onboarding_start_quote() from public, anon;
grant execute on function public.factory_onboarding_start_quote() to authenticated;

-- One-click start for signed-in users. Details default to their latest build, then to their email.
create or replace function public.factory_onboarding_start(p_industry text, p_path text, p_contact_name text default null,
  p_business_name text default null, p_phone text default null, p_source jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid(); v_email text; v_id uuid; v_recent int;
  v_name text; v_business text; v_phone text;
begin
  if v_uid is null then raise exception 'Sign in to start a build' using errcode = '28000'; end if;
  select email into v_email from auth.users where id = v_uid;
  select b.contact_name, b.business_name, b.phone into v_name, v_business, v_phone
  from public.factory_onboarding_builds b where b.user_id = v_uid order by b.started_at desc limit 1;
  v_name := coalesce(nullif(trim(p_contact_name), ''), v_name, split_part(coalesce(v_email, ''), '@', 1), 'Customer');
  v_business := coalesce(nullif(trim(p_business_name), ''), v_business, v_name);
  v_phone := coalesce(nullif(trim(p_phone), ''), v_phone);
  if not exists (select 1 from public.factory_verticals where code = p_industry) then p_industry := 'general'; end if;
  if p_path not in ('industry','general','special','agent') then p_path := 'general'; end if;
  select count(*) into v_recent from public.factory_onboarding_builds where user_id = v_uid and started_at > now() - interval '1 day';
  if v_recent >= 20 then raise exception 'Too many builds started today' using errcode = '54000'; end if;
  insert into public.factory_onboarding_builds (user_id, email, contact_name, business_name, phone, industry, path, source)
  values (v_uid, coalesce(v_email,''), left(v_name,120), left(v_business,160), nullif(left(coalesce(v_phone,''),40),''),
          p_industry, p_path, coalesce(case when jsonb_typeof(p_source) = 'object' and pg_column_size(p_source) < 4000 then p_source end, '{}'::jsonb))
  returning id into v_id;
  perform private.factory_onboarding_charge(v_uid, v_id, v_business);
  insert into public.factory_onboarding_events (build_id, event, detail)
  values (v_id, 'registered', jsonb_build_object('industry', p_industry, 'path', p_path, 'signed_in', true));
  insert into public.factory_account_profiles (user_id, referral_source)
  values (v_uid, left(coalesce(p_source->>'utm_source', p_source->>'referrer', 'onboarding'),200))
  on conflict (user_id) do nothing;
  return v_id;
end $$;
revoke all on function public.factory_onboarding_start(text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.factory_onboarding_start(text, text, text, text, text, jsonb) to authenticated;

-- Registration charges repeat builds the same way.
create or replace function public.factory_onboarding_register(p_industry text, p_path text, p_contact_name text, p_business_name text, p_phone text DEFAULT NULL::text, p_source jsonb DEFAULT '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_email text; v_id uuid; v_recent int;
begin
  if v_uid is null then raise exception 'Sign in to start a build' using errcode = '28000'; end if;
  select email into v_email from auth.users where id = v_uid;
  if coalesce(trim(p_contact_name),'') = '' or coalesce(trim(p_business_name),'') = '' then raise exception 'Name and business name are required' using errcode = '22023'; end if;
  if not exists (select 1 from public.factory_verticals where code = p_industry) then p_industry := 'general'; end if;
  if p_path not in ('industry','general','special','agent') then p_path := 'general'; end if;
  select count(*) into v_recent from public.factory_onboarding_builds where user_id = v_uid and started_at > now() - interval '1 day';
  if v_recent >= 20 then raise exception 'Too many builds started today' using errcode = '54000'; end if;
  insert into public.factory_onboarding_builds (user_id, email, contact_name, business_name, phone, industry, path, source)
  values (v_uid, coalesce(v_email,''), left(trim(p_contact_name),120), left(trim(p_business_name),160), nullif(left(trim(coalesce(p_phone,'')),40),''),
          p_industry, p_path, coalesce(case when jsonb_typeof(p_source) = 'object' and pg_column_size(p_source) < 4000 then p_source end, '{}'::jsonb))
  returning id into v_id;
  perform private.factory_onboarding_charge(v_uid, v_id, p_business_name);
  insert into public.factory_onboarding_events (build_id, event, detail) values (v_id, 'registered', jsonb_build_object('industry', p_industry, 'path', p_path));
  insert into public.factory_account_profiles (user_id, referral_source) values (v_uid, left(coalesce(p_source->>'utm_source', p_source->>'referrer', 'onboarding'),200))
  on conflict (user_id) do nothing;
  return v_id;
end $function$;
