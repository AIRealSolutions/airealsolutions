-- Golf Buddy: forgotten PIN recovery by email (/golf-recover).
-- Run after golfbuddy-player-login.sql and factory-integrations.sql. Safe to re-run.
--
-- The site emails a Supabase Auth sign-in link to an address that is on a player's profile, or that
-- belongs to a site owner (public.factory_admins). Opening the link proves they own the address:
--   a player gets signed in to Golf Buddy and picks a new PIN;
--   a site owner can also set a new admin PIN, and say which player they are.

create table if not exists golfbuddy.recover_requests (
  id bigint generated always as identity primary key,
  email text not null,
  at timestamptz not null default now()
);
create index if not exists recover_requests_idx on golfbuddy.recover_requests (email, at desc);
alter table golfbuddy.recover_requests enable row level security;

-- Server only: may this address be sent a link? (5 per address and 40 in all per hour.)
create or replace function public.golf_recover_start(p_email text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  if v_email = '' or not (
       exists (select 1 from golfbuddy.players pl where lower(trim(pl.email)) = v_email and coalesce(pl.is_active, true))
    or exists (select 1 from auth.users u join public.factory_admins a on a.user_id = u.id where lower(u.email) = v_email)) then
    return false;
  end if;
  delete from golfbuddy.recover_requests where at < now() - interval '1 day';
  if (select count(*) from golfbuddy.recover_requests r where r.email = v_email and r.at > now() - interval '1 hour') >= 5
     or (select count(*) from golfbuddy.recover_requests r where r.at > now() - interval '1 hour') >= 40 then
    return false;
  end if;
  insert into golfbuddy.recover_requests (email) values (v_email);
  return true;
end;
$$;

-- Called with the emailed link's session. p_action: info | player | admin_pin
create or replace function public.golf_recover(p_action text, p_player integer default null, p_pin text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := (select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null);
  v_admin boolean := coalesce(public.factory_is_admin(), false);
  v_ids integer[];
  tok text;
begin
  if coalesce(v_email, '') = '' then return jsonb_build_object('error', 'This link has expired. Ask for a new one.'); end if;
  select coalesce(array_agg(pl.id), '{}') into v_ids from golfbuddy.players pl
  where lower(trim(pl.email)) = v_email and coalesce(pl.is_active, true);
  -- A site owner can already reach every player from the control panel, so they may pick from the list.
  if v_admin and cardinality(v_ids) = 0 then
    select coalesce(array_agg(pl.id), '{}') into v_ids from golfbuddy.players pl where coalesce(pl.is_active, true);
  end if;

  if p_action = 'info' then
    return jsonb_build_object('admin', v_admin, 'players', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.name) order by pl.name), '[]'::jsonb)
      from golfbuddy.players pl where pl.id = any(v_ids)));

  elsif p_action = 'player' then
    if p_player is null or not p_player = any(v_ids) then return jsonb_build_object('error', 'That player does not use this email address.'); end if;
    delete from golfbuddy.player_login_attempts where player_id = p_player;
    tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into golfbuddy.player_sessions (token_hash, player_id) values (golfbuddy.token_hash(tok), p_player);
    return jsonb_build_object('token', tok);

  elsif p_action = 'admin_pin' then
    if not v_admin then return jsonb_build_object('error', 'Only the site owner can change the admin PIN.'); end if;
    if coalesce(p_pin, '') !~ '^\d{4,8}$' then return jsonb_build_object('error', 'The PIN must be 4 to 8 digits.'); end if;
    if exists (select 1 from golfbuddy.settings s where s.id = 1 and s.group_pin_hash = golfbuddy.pin_hash(p_pin)) then
      return jsonb_build_object('error', 'That is the group PIN. Pick a different number.');
    end if;
    update golfbuddy.settings set admin_pin_hash = golfbuddy.pin_hash(p_pin), updated_at = now() where id = 1;
    delete from golfbuddy.pin_attempts;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('error', 'Unknown action.');
end;
$$;

revoke all on function public.golf_recover_start(text), public.golf_recover(text, integer, text) from public, anon, authenticated;
grant execute on function public.golf_recover_start(text) to service_role;
grant execute on function public.golf_recover(text, integer, text) to authenticated;
