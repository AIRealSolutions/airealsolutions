-- Golf Buddy: split scoring. Each Dots team keeps its own score on its own phone.
-- Run after golfbuddy-broadcast.sql. Safe to re-run. Adds two tables and four functions; changes nothing else.
--
-- The scorekeeper's phone opens a team card and gets a 6-character code. The other team opens
-- /golf/team/CODE. Each phone saves only its own team's side of a hole and reads the other side.
-- The scorekeeper's phone still posts the finished round with golf_submit_round.
--
--   golf_team_card_start (group PIN)         -> share code
--   golf_team_card_get   (group PIN + code)  -> the setup and every saved hole; what both phones poll
--   golf_team_card_save  (group PIN + code)  -> saves one team's side of one hole
--   golf_team_card_close (group PIN + code)  -> stops saving (round posted, or back to one phone)
--
-- A bad PIN answers { error, pin: true }. The phones stop polling on it, because every wrong PIN
-- counts toward the group lockout.

create table if not exists golfbuddy.team_cards (
  code text primary key,
  setup jsonb not null check (octet_length(setup::text) <= 8000), -- course, date, players, teams, rules, hostTeam
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table golfbuddy.team_cards enable row level security;

create table if not exists golfbuddy.team_card_holes (
  code text not null references golfbuddy.team_cards(code) on delete cascade,
  team text not null check (team in ('black', 'white')),
  hole smallint not null check (hole between 0 and 17), -- index on the card, not the hole number
  entry jsonb not null check (octet_length(entry::text) <= 12000),
  updated_at timestamptz not null default now(),
  primary key (code, team, hole)
);
alter table golfbuddy.team_card_holes enable row level security;

create or replace function public.golf_team_card_start(p_pin text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text;
begin
  if not golfbuddy.can_view(p_pin) then
    return jsonb_build_object('error', 'Enter the group PIN to split the scoring.', 'pin', true);
  end if;
  if jsonb_typeof(p->'players') is distinct from 'array' or jsonb_typeof(p->'teams') is distinct from 'array'
     or jsonb_array_length(p->'players') not between 2 and 8
     or jsonb_array_length(p->'players') <> jsonb_array_length(p->'teams')
     or coalesce(p->>'hostTeam', '') not in ('black', 'white') then
    return jsonb_build_object('error', 'Set up the players and teams first.');
  end if;
  delete from golfbuddy.team_cards where created_at < now() - interval '14 days';
  loop
    v_code := golfbuddy.new_broadcast_code();
    exit when not exists (select 1 from golfbuddy.team_cards where code = v_code);
  end loop;
  insert into golfbuddy.team_cards (code, setup) values (v_code, p);
  return jsonb_build_object('code', v_code);
end;
$$;

create or replace function public.golf_team_card_get(p_pin text, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c golfbuddy.team_cards;
begin
  if not golfbuddy.can_view(p_pin) then
    return jsonb_build_object('error', 'Enter the group PIN again.', 'pin', true);
  end if;
  select * into c from golfbuddy.team_cards
  where code = upper(coalesce(p_code, '')) and created_at > now() - interval '2 days';
  if not found then return jsonb_build_object('error', 'No team card has that code.', 'missing', true); end if;
  return jsonb_build_object(
    'code', c.code,
    'setup', c.setup,
    'closed', c.closed_at is not null,
    'holes', (select coalesce(jsonb_agg(jsonb_build_object('team', h.team, 'hole', h.hole, 'entry', h.entry) order by h.hole, h.team), '[]'::jsonb)
              from golfbuddy.team_card_holes h where h.code = c.code));
end;
$$;

create or replace function public.golf_team_card_save(p_pin text, p_code text, p_team text, p_hole integer, p_entry jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c golfbuddy.team_cards;
begin
  if not golfbuddy.can_view(p_pin) then
    return jsonb_build_object('error', 'Enter the group PIN again.', 'pin', true);
  end if;
  if coalesce(p_team, '') not in ('black', 'white') or p_hole is null or p_hole not between 0 and 17
     or jsonb_typeof(p_entry) is distinct from 'object' then
    return jsonb_build_object('error', 'That score could not be saved.');
  end if;
  -- Locks the card so a save cannot slip in after it is closed.
  select * into c from golfbuddy.team_cards
  where code = upper(coalesce(p_code, '')) and created_at > now() - interval '2 days' for update;
  if not found then return jsonb_build_object('error', 'No team card has that code.', 'missing', true); end if;
  if c.closed_at is not null then return jsonb_build_object('closed', true); end if;
  insert into golfbuddy.team_card_holes (code, team, hole, entry)
  values (c.code, p_team, p_hole, p_entry)
  on conflict (code, team, hole) do update set entry = excluded.entry, updated_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.golf_team_card_close(p_pin text, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not golfbuddy.can_view(p_pin) then
    return jsonb_build_object('error', 'Enter the group PIN again.', 'pin', true);
  end if;
  update golfbuddy.team_cards set closed_at = coalesce(closed_at, now()) where code = upper(coalesce(p_code, ''));
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.golf_team_card_start(text, jsonb), public.golf_team_card_get(text, text),
  public.golf_team_card_save(text, text, text, integer, jsonb), public.golf_team_card_close(text, text) from public;
grant execute on function public.golf_team_card_start(text, jsonb), public.golf_team_card_get(text, text),
  public.golf_team_card_save(text, text, text, integer, jsonb), public.golf_team_card_close(text, text) to anon, authenticated;
