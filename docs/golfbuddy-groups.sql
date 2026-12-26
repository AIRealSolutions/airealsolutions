-- Golf Buddy: many groups, each walled off from the others, and public or private matches.
-- Run after every earlier golfbuddy-*.sql. Safe to re-run. Works with the site before and after its update.
--
-- How the wall works: the tables that belong to a group are renamed to <table>_all and get a group_id.
-- A view with the old name shows (and accepts) only the current group's rows, so every existing function
-- keeps working and cannot reach another group. The current group comes from the x-golf-group request
-- header (the group's link name). No header = group 1, the original group; an unknown one = no group.
--
-- Do not re-run older golfbuddy-*.sql files after this one.

begin;

create table if not exists golfbuddy.groups (
  id integer generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  name text not null check (char_length(name) between 2 and 60),
  owner_email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table golfbuddy.groups enable row level security;
insert into golfbuddy.groups (slug, name)
select 'marcs-group-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6), 'Marc''s Group'
where not exists (select 1 from golfbuddy.groups);

-- Limits for the early days. Change them here any time, e.g.: update golfbuddy.platform set max_groups = 50;
create table if not exists golfbuddy.platform (
  id smallint primary key default 1 check (id = 1),
  max_groups integer not null default 25,
  live_rounds_per_day integer not null default 3,
  card_scans_per_day integer not null default 6
);
alter table golfbuddy.platform enable row level security;
insert into golfbuddy.platform default values on conflict do nothing;

create table if not exists golfbuddy.scan_uses (group_id integer not null references golfbuddy.groups(id) on delete cascade, at timestamptz not null default now());
alter table golfbuddy.scan_uses enable row level security;

-- The current group. golf.gid is only ever set inside these functions; a request cannot set it.
create or replace function golfbuddy.gid() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  v_set text := nullif(current_setting('golf.gid', true), '');
  v_slug text;
begin
  if v_set is not null then return v_set::integer; end if;
  v_slug := nullif(current_setting('request.headers', true), '')::json->>'x-golf-group';
  if v_slug is null then return 1; end if;
  return (select g.id from golfbuddy.groups g where g.slug = v_slug and g.is_active);
end;
$$;
revoke all on function golfbuddy.gid() from public, anon, authenticated;

do $$
declare
  t text;
  pk text;
begin
  -- players: contact permission, and names are unique within a group instead of everywhere.
  if to_regclass('golfbuddy.players_all') is null then
    alter table golfbuddy.players add column if not exists contact_ok_at timestamptz;
  end if;
  if to_regclass('golfbuddy.rounds_all') is null then
    alter table golfbuddy.rounds add column if not exists is_public boolean not null default false;
  end if;
  foreach t in array array['settings', 'players', 'rounds', 'round_players', 'player_sessions', 'pin_attempts', 'chat_messages'] loop
    if to_regclass('golfbuddy.' || t || '_all') is null then
      execute format('alter table golfbuddy.%I rename to %I', t, t || '_all');
      execute format('alter table golfbuddy.%I add column group_id integer not null default 1 references golfbuddy.groups(id) on delete cascade', t || '_all');
      execute format('alter table golfbuddy.%I alter column group_id set default golfbuddy.gid()', t || '_all');
      execute format('create index on golfbuddy.%I (group_id)', t || '_all');
      execute format('alter table golfbuddy.%I enable row level security', t || '_all');
      execute format('create view golfbuddy.%I as select * from golfbuddy.%I where group_id = (select golfbuddy.gid()) with check option', t, t || '_all');
      execute format('revoke all on golfbuddy.%I from public, anon, authenticated', t);
    end if;
  end loop;
  -- One settings row per group (id stays 1 because the functions look for it).
  select conname into pk from pg_constraint where conrelid = 'golfbuddy.settings_all'::regclass and contype = 'p';
  if pk is not null and pg_get_constraintdef((select oid from pg_constraint where conrelid = 'golfbuddy.settings_all'::regclass and contype = 'p')) = 'PRIMARY KEY (id)' then
    execute format('alter table golfbuddy.settings_all drop constraint %I', pk);
    alter table golfbuddy.settings_all add primary key (group_id);
  end if;
end $$;
-- Names and emails only have to be unique inside a group: drop any older rule that covered everyone.
do $$
declare r record;
begin
  for r in select i.indexrelid::regclass as idx, c.conname from pg_index i left join pg_constraint c on c.conindid = i.indexrelid and c.contype = 'u'
           where i.indrelid = 'golfbuddy.players_all'::regclass and i.indisunique and not i.indisprimary
             and i.indexrelid is distinct from to_regclass('golfbuddy.players_group_name_key') loop
    if r.conname is not null then execute format('alter table golfbuddy.players_all drop constraint %I', r.conname);
    else execute format('drop index %s', r.idx); end if;
  end loop;
  -- Saving a scanned course needs one row per hole.
  if not exists (select 1 from golfbuddy.holes group by course_id, hole_number having count(*) > 1) then
    create unique index if not exists holes_course_number_key on golfbuddy.holes (course_id, hole_number);
  end if;
end $$;
create unique index if not exists players_group_name_key on golfbuddy.players_all (group_id, lower(trim(name)));

alter table golfbuddy.broadcasts add column if not exists group_id integer not null default 1 references golfbuddy.groups(id) on delete cascade;
alter table golfbuddy.broadcasts alter column group_id set default golfbuddy.gid();
alter table golfbuddy.broadcasts add column if not exists is_public boolean not null default false;
-- Courses are shared by everyone. group_id = the group that added it; null = Golf Buddy's own.
alter table golfbuddy.courses add column if not exists updated_at timestamptz not null default now();
alter table golfbuddy.courses add column if not exists group_id integer references golfbuddy.groups(id) on delete set null;

create or replace function golfbuddy.limit_players() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from golfbuddy.players_all p where p.group_id = new.group_id) >= 100 then raise exception 'A group can have up to 100 players'; end if;
  return new;
end;
$$;
drop trigger if exists limit_players on golfbuddy.players_all;
create trigger limit_players before insert on golfbuddy.players_all for each row execute function golfbuddy.limit_players();

-- ---------- Existing functions that need to know about groups ----------
create or replace function golfbuddy.public_settings() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('betPerPoint', s.bet_per_point, 'defaultGame', s.default_game, 'games', s.games,
                            'pinRequired', s.group_pin_hash is not null,
                            'group', (select jsonb_build_object('slug', g.slug, 'name', g.name) from golfbuddy.groups g where g.id = golfbuddy.gid()))
  from golfbuddy.settings s where s.id = 1;
$$;

create or replace function golfbuddy.me_json(p_id integer) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', pl.id, 'name', pl.name, 'nickname', pl.nickname, 'tees', pl.tees,
    'email', pl.email, 'phone', pl.phone, 'handicap', pl.handicap, 'hasPin', pl.login_pin_hash is not null,
    'contactOk', pl.contact_ok_at is not null)
  from golfbuddy.players pl where pl.id = p_id;
$$;

-- golf.open = '1': the caller holds a match's own code, which is enough to open that match.
create or replace function golfbuddy.can_view(p_pin text) returns boolean
language plpgsql volatile set search_path = '' as $$
begin
  if current_setting('golf.open', true) = '1' then return true; end if;
  if (select s.group_pin_hash is null from golfbuddy.settings s where s.id = 1) then return true; end if;
  if coalesce(p_pin, '') = '' then return false; end if;
  if golfbuddy.pin_locked() then return false; end if;
  return golfbuddy.pin_role(p_pin) is not null;
end;
$$;

-- Courses are the same for everyone, so they need no PIN.
create or replace function public.golf_courses(p_pin text default null) returns jsonb
language sql stable security definer set search_path = '' as $$ select golfbuddy.golf_courses(); $$;

-- A round's link always opens it, public or private. "mine": the reader is in that group.
create or replace function public.golf_round(p_id uuid, p_pin text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  r golfbuddy.rounds_all;
  v_here integer := golfbuddy.gid();
begin
  select * into r from golfbuddy.rounds_all where id = p_id;
  if not found then return null; end if;
  perform set_config('golf.gid', r.group_id::text, true);
  return golfbuddy.golf_round(p_id) || jsonb_build_object('public', r.is_public, 'mine', v_here is not distinct from r.group_id,
    'group', (select g.name from golfbuddy.groups g where g.id = r.group_id));
end;
$$;

create or replace function public.golf_broadcast_photos(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', n.name, 'jpeg', encode(ph.jpeg, 'base64'))), '[]'::jsonb)
  from golfbuddy.broadcasts b
  cross join lateral (select distinct x as name from jsonb_array_elements_text(b.players) x) n
  join golfbuddy.players_all pl on pl.group_id = b.group_id and lower(trim(pl.name)) = lower(trim(n.name))
  join golfbuddy.player_photos ph on ph.player_id = pl.id
  where b.code = upper(coalesce(p_code, '')) and b.created_at > now() - interval '2 days';
$$;

-- Two phones on one card: the card's code is enough. The control panel's shared-course edits get a check.
do $$
declare f text;
begin
  foreach f in array array['golf_team_card_get(text, text)', 'golf_team_card_save(text, text, text, integer, jsonb)', 'golf_team_card_close(text, text)',
                           'golf_admin(text, text, jsonb)', 'golf_admin_save_course(text, jsonb)'] loop
    if to_regprocedure('golfbuddy.' || f) is null then
      execute format('alter function public.%s set schema golfbuddy', f);
    end if;
    execute format('revoke all on function golfbuddy.%s from public, anon, authenticated', f);
  end loop;
end $$;

create or replace function public.golf_team_card_get(p_pin text, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform set_config('golf.open', '1', true);
  return golfbuddy.golf_team_card_get(p_pin, p_code);
end;
$$;
create or replace function public.golf_team_card_save(p_pin text, p_code text, p_team text, p_hole integer, p_entry jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform set_config('golf.open', '1', true);
  return golfbuddy.golf_team_card_save(p_pin, p_code, p_team, p_hole, p_entry);
end;
$$;
create or replace function public.golf_team_card_close(p_pin text, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform set_config('golf.open', '1', true);
  return golfbuddy.golf_team_card_close(p_pin, p_code);
end;
$$;

create or replace function public.golf_admin(p_pin text, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_action = 'save_layout' and golfbuddy.gid() is distinct from 1 and not exists (
       select 1 from golfbuddy.courses c where c.id::text = p->>'courseId' and c.group_id = golfbuddy.gid()) then
    raise exception 'This course is shared with other groups. You can map courses your group added.';
  end if;
  return golfbuddy.golf_admin(p_pin, p_action, p);
end;
$$;

create or replace function public.golf_admin_save_course(p_pin text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_gid integer := golfbuddy.gid();
  v_new boolean := not exists (select 1 from golfbuddy.courses c where lower(c.name) = lower(left(trim(coalesce(p->>'name', '')), 255)));
  r jsonb;
begin
  if v_gid is null then return jsonb_build_object('error', 'Open your group first.'); end if;
  if v_gid <> 1 then
    if not v_new and not exists (select 1 from golfbuddy.courses c where lower(c.name) = lower(trim(p->>'name')) and c.group_id = v_gid) then
      return jsonb_build_object('error', 'This course is already in the list, shared with other groups. You can start a round on it now.');
    end if;
    if v_new and (select count(*) from golfbuddy.courses c where c.group_id = v_gid) >= 20 then
      return jsonb_build_object('error', 'Your group has added its limit of 20 courses.');
    end if;
  end if;
  r := golfbuddy.golf_admin_save_course(p_pin, p);
  if v_new and v_gid <> 1 and r ? 'id' then update golfbuddy.courses set group_id = v_gid where id = (r->>'id')::int; end if;
  return r;
end;
$$;

-- Posting and going live: public or private, with daily limits for groups other than the first.
create or replace function public.golf_submit_round(p jsonb, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  if golfbuddy.session_player(p_token) is null then return jsonb_build_object('error', 'signed_out'); end if;
  if golfbuddy.gid() <> 1 and (select count(*) from golfbuddy.rounds x where x.created_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('error', 'Your group has posted 20 rounds today. Try again tomorrow.');
  end if;
  r := golfbuddy.golf_submit_round(p);
  if jsonb_typeof(r) = 'string' and p->>'public' = 'true' then update golfbuddy.rounds set is_public = true where id = (r#>>'{}')::uuid; end if;
  return r;
end;
$$;

create or replace function public.golf_broadcast_start(p_pin text, p jsonb, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  if golfbuddy.session_player(p_token) is null then return jsonb_build_object('error', 'signed_out'); end if;
  if golfbuddy.gid() <> 1 and (select count(*) from golfbuddy.broadcasts b where b.group_id = golfbuddy.gid() and b.created_at > now() - interval '1 day')
       >= (select live_rounds_per_day from golfbuddy.platform) then
    return jsonb_build_object('error', 'Your group has used its live rounds for today. You can still keep score and post the round.');
  end if;
  r := golfbuddy.golf_broadcast_start(p_pin, p);
  if r ? 'code' and p->>'public' = 'true' then update golfbuddy.broadcasts set is_public = true where code = r->>'code'; end if;
  return r;
end;
$$;

-- ---------- New ----------
-- Is this broadcast from the reader's own group? (Its chat is for the group.)
create or replace function public.golf_broadcast_mine(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from golfbuddy.broadcasts b where b.code = upper(coalesce(p_code, '')) and b.group_id = golfbuddy.gid());
$$;

create or replace function public.golf_round_visibility(p_token text, p_id uuid, p_public boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if golfbuddy.session_player(p_token) is null then return jsonb_build_object('error', 'signed_out'); end if;
  update golfbuddy.rounds set is_public = coalesce(p_public, false) where id = p_id;
  if not found then return jsonb_build_object('error', 'That round belongs to another group.'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.golf_me_contact(p_token text, p_ok boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare pid integer := golfbuddy.session_player(p_token);
begin
  if pid is null then return jsonb_build_object('error', 'signed_out'); end if;
  update golfbuddy.players set contact_ok_at = case when p_ok then coalesce(contact_ok_at, now()) end where id = pid;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.golf_group_rename(p_pin text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text := trim(coalesce(p_name, ''));
begin
  if golfbuddy.pin_locked() then return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(golfbuddy.pin_role(p_pin), '') <> 'admin' then return jsonb_build_object('error', 'Wrong admin PIN.'); end if;
  if char_length(v_name) not between 2 and 60 then return jsonb_build_object('error', 'Group names are 2 to 60 characters.'); end if;
  update golfbuddy.groups set name = v_name where id = golfbuddy.gid();
  return jsonb_build_object('ok', true, 'name', v_name);
end;
$$;

-- Matches groups chose to make public, live ones first.
create or replace function public.golf_public_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'live', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select jsonb_build_object('code', b.code, 'title', b.title, 'course', b.course, 'group', g.name) x
      from golfbuddy.broadcasts b join golfbuddy.groups g on g.id = b.group_id and g.is_active
      where b.is_public and b.ended_at is null and b.updated_at > now() - interval '3 hours'
      order by b.updated_at desc limit 20) l),
    'rounds', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select jsonb_build_object('id', r.id, 'format', r.format, 'playedOn', r.played_on, 'course', c.name, 'group', g.name,
        'black', r.team_points->'black', 'white', r.team_points->'white') x
      from golfbuddy.rounds_all r join golfbuddy.groups g on g.id = r.group_id and g.is_active join golfbuddy.courses c on c.id = r.course_id
      where r.is_public order by r.played_on desc, r.created_at desc limit 30) l));
$$;

-- One AI scorecard scan. Checks the admin PIN and the daily limit.
create or replace function public.golf_claim_scan(p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if golfbuddy.pin_locked() then return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(golfbuddy.pin_role(p_pin), '') <> 'admin' then return jsonb_build_object('error', 'Wrong admin PIN.', 'pin', true); end if;
  delete from golfbuddy.scan_uses where at < now() - interval '2 days';
  if golfbuddy.gid() <> 1 and (select count(*) from golfbuddy.scan_uses u where u.group_id = golfbuddy.gid() and u.at > now() - interval '1 day')
       >= (select card_scans_per_day from golfbuddy.platform) then
    return jsonb_build_object('error', 'Your group has used its scorecard scans for today. Try again tomorrow.');
  end if;
  insert into golfbuddy.scan_uses (group_id) values (golfbuddy.gid());
  return jsonb_build_object('ok', true);
end;
$$;

-- Starts a group. Server only. p: { group, name, email, pin, contactOk }
-- The organizer becomes the first player; the PIN signs them in and opens the control panel.
create or replace function public.golf_group_create(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_group text := trim(coalesce(p->>'group', ''));
  v_name text := trim(coalesce(p->>'name', ''));
  v_email text := lower(trim(coalesce(p->>'email', '')));
  v_pin text := coalesce(p->>'pin', '');
  v_slug text;
  v_gid integer;
  pid integer;
  tok text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if char_length(v_group) not between 2 and 60 then return jsonb_build_object('error', 'Give your group a name (2 to 60 characters).'); end if;
  if char_length(v_name) not between 1 and 40 then return jsonb_build_object('error', 'Enter your name (up to 40 characters).'); end if;
  if char_length(v_email) > 120 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('error', 'Enter your email address.'); end if;
  if v_pin !~ '^\d{4,8}$' then return jsonb_build_object('error', 'Your PIN must be 4 to 8 digits.'); end if;
  perform pg_advisory_xact_lock(hashtext('golf_group_create'));
  if (select count(*) from golfbuddy.groups g where g.is_active) >= (select max_groups from golfbuddy.platform) then
    return jsonb_build_object('full', true);
  end if;
  if (select count(*) from golfbuddy.groups g where g.created_at > now() - interval '1 hour') >= 6 then
    return jsonb_build_object('error', 'A lot of groups are starting right now. Try again in an hour.');
  end if;
  if (select count(*) from golfbuddy.groups g where g.owner_email = v_email) >= 3 then
    return jsonb_build_object('error', 'That email already runs 3 groups.');
  end if;
  v_slug := left(coalesce(nullif(trim(both '-' from regexp_replace(lower(v_group), '[^a-z0-9]+', '-', 'g')), ''), 'group'), 40)
            || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  insert into golfbuddy.groups (slug, name, owner_email) values (v_slug, v_group, v_email) returning id into v_gid;
  perform set_config('golf.gid', v_gid::text, true);
  insert into golfbuddy.settings_all (group_id) values (v_gid);
  update golfbuddy.settings set admin_pin_hash = golfbuddy.pin_hash(v_pin) where id = 1;
  insert into golfbuddy.players (name, email, is_active, contact_ok_at)
  values (v_name, v_email, true, case when p->>'contactOk' = 'true' then now() end) returning id into pid;
  update golfbuddy.players set login_pin_hash = golfbuddy.player_secret_hash(pid, v_pin) where id = pid;
  insert into golfbuddy.player_sessions (token_hash, player_id) values (golfbuddy.token_hash(tok), pid);
  return jsonb_build_object('slug', v_slug, 'name', v_group, 'token', tok);
end;
$$;

-- ---------- Forgotten PINs: one email can belong to several groups ----------
create or replace function public.golf_recover_start(p_email text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  if v_email = '' or not (
       exists (select 1 from golfbuddy.players_all pl where lower(trim(pl.email)) = v_email and coalesce(pl.is_active, true))
    or exists (select 1 from golfbuddy.groups g where g.owner_email = v_email)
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

drop function if exists public.golf_recover(text, integer, text);
create or replace function public.golf_recover(p_action text, p_player integer default null, p_pin text default null, p_group text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := (select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null);
  v_owner boolean := coalesce(public.factory_is_admin(), false); -- the site owner runs group 1
  v_list jsonb;
  g jsonb;
  tok text;
begin
  if coalesce(v_email, '') = '' then return jsonb_build_object('error', 'This link has expired. Ask for a new one.'); end if;
  -- Every group where this address is a player or the organizer. An organizer who isn't listed under this
  -- address may say which player they are, because the control panel already reaches every player.
  select coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'name', x.name, 'admin', x.is_admin, 'players', (
           select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.name) order by pl.name), '[]'::jsonb)
           from golfbuddy.players_all pl
           where pl.group_id = x.id and coalesce(pl.is_active, true)
             and (lower(trim(pl.email)) = v_email or (x.is_admin and not x.is_player)))) order by x.id), '[]'::jsonb)
    into v_list
  from (select gr.id, gr.slug, gr.name,
               coalesce(gr.owner_email = v_email, false) or (v_owner and gr.id = 1) as is_admin,
               exists (select 1 from golfbuddy.players_all p where p.group_id = gr.id and coalesce(p.is_active, true) and lower(trim(p.email)) = v_email) as is_player
        from golfbuddy.groups gr where gr.is_active) x
  where x.is_admin or x.is_player;

  if p_action = 'info' then
    -- "admin" and "players" describe group 1, for the page as it was before groups.
    select e into g from jsonb_array_elements(v_list) e where e->>'slug' = (select slug from golfbuddy.groups where id = 1);
    return jsonb_build_object('groups', v_list, 'admin', coalesce((g->>'admin')::boolean, false), 'players', coalesce(g->'players', '[]'::jsonb));
  end if;

  select e into g from jsonb_array_elements(v_list) e
  where e->>'slug' = coalesce(p_group, (select slug from golfbuddy.groups where id = 1));
  if g is null then return jsonb_build_object('error', 'That group does not use this email address.'); end if;
  perform set_config('golf.gid', (select id::text from golfbuddy.groups where slug = g->>'slug'), true);

  if p_action = 'player' then
    if p_player is null or not exists (select 1 from jsonb_array_elements(g->'players') e where (e->>'id')::int = p_player) then
      return jsonb_build_object('error', 'That player does not use this email address.');
    end if;
    delete from golfbuddy.player_login_attempts where player_id = p_player;
    tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into golfbuddy.player_sessions (token_hash, player_id) values (golfbuddy.token_hash(tok), p_player);
    return jsonb_build_object('token', tok, 'slug', g->>'slug');

  elsif p_action = 'admin_pin' then
    if not (g->>'admin')::boolean then return jsonb_build_object('error', 'Only the organizer can change the admin PIN.'); end if;
    if coalesce(p_pin, '') !~ '^\d{4,8}$' then return jsonb_build_object('error', 'The PIN must be 4 to 8 digits.'); end if;
    if exists (select 1 from golfbuddy.settings s where s.id = 1 and s.group_pin_hash = golfbuddy.pin_hash(p_pin)) then
      return jsonb_build_object('error', 'That is the group PIN. Pick a different number.');
    end if;
    update golfbuddy.settings set admin_pin_hash = golfbuddy.pin_hash(p_pin), updated_at = now() where id = 1;
    delete from golfbuddy.pin_attempts;
    return jsonb_build_object('ok', true, 'slug', g->>'slug');
  end if;
  return jsonb_build_object('error', 'Unknown action.');
end;
$$;

-- ---------- Who may call what ----------
do $$
declare f text;
begin
  foreach f in array array[
    'golf_courses(text)', 'golf_round(uuid, text)', 'golf_broadcast_photos(text)', 'golf_team_card_get(text, text)',
    'golf_team_card_save(text, text, text, integer, jsonb)', 'golf_team_card_close(text, text)', 'golf_admin(text, text, jsonb)',
    'golf_admin_save_course(text, jsonb)', 'golf_submit_round(jsonb, text)', 'golf_broadcast_start(text, jsonb, text)',
    'golf_broadcast_mine(text)', 'golf_round_visibility(text, uuid, boolean)', 'golf_me_contact(text, boolean)',
    'golf_group_rename(text, text)', 'golf_public_matches()', 'golf_claim_scan(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
revoke all on function public.golf_group_create(jsonb), public.golf_recover_start(text) from public, anon, authenticated;
grant execute on function public.golf_group_create(jsonb), public.golf_recover_start(text) to service_role;
revoke all on function public.golf_recover(text, integer, text, text) from public, anon, authenticated;
grant execute on function public.golf_recover(text, integer, text, text) to authenticated;

commit;
notify pgrst, 'reload schema';
