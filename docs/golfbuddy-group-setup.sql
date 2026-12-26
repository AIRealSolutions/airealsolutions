-- Golf Buddy: a setup page for each group, club or tournament (name and details).
-- Run after golfbuddy-groups.sql. Safe to re-run. Works with the site before and after its update.

begin;

alter table golfbuddy.groups add column if not exists kind text not null default 'group';
alter table golfbuddy.groups drop constraint if exists groups_kind_check;
alter table golfbuddy.groups add constraint groups_kind_check check (kind in ('group', 'club', 'tournament'));
alter table golfbuddy.groups add column if not exists details jsonb not null default '{}'::jsonb;

create or replace function golfbuddy.public_settings() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('betPerPoint', s.bet_per_point, 'defaultGame', s.default_game, 'games', s.games,
                            'pinRequired', s.group_pin_hash is not null,
                            'group', (select jsonb_build_object('slug', g.slug, 'name', g.name, 'kind', g.kind, 'details', g.details)
                                      from golfbuddy.groups g where g.id = golfbuddy.gid()))
  from golfbuddy.settings s where s.id = 1;
$$;

-- p: { name, kind, about, course, place, website, date, time, notes }. Everything but the name may be blank.
create or replace function public.golf_group_save(p_pin text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p->>'name', ''));
  v_kind text := coalesce(p->>'kind', 'group');
  v_site text := trim(coalesce(p->>'website', ''));
  v_date text := trim(coalesce(p->>'date', ''));
  v_time text := trim(coalesce(p->>'time', ''));
begin
  if golfbuddy.pin_locked() then return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(golfbuddy.pin_role(p_pin), '') <> 'admin' then return jsonb_build_object('error', 'Wrong admin PIN.', 'pin', true); end if;
  if char_length(v_name) not between 2 and 60 then return jsonb_build_object('error', 'Names are 2 to 60 characters.'); end if;
  if v_kind not in ('group', 'club', 'tournament') then return jsonb_build_object('error', 'Pick a group, a club or a tournament.'); end if;
  if v_site <> '' and v_site !~* '^https?://' then v_site := 'https://' || v_site; end if;
  if v_site <> '' and (char_length(v_site) > 200 or v_site !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}([/?#:][^\s<>"]*)?$') then
    return jsonb_build_object('error', 'Check the website address.');
  end if;
  if v_date <> '' then
    begin
      if v_date !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'date'; end if;
      perform v_date::date;
    exception when others then return jsonb_build_object('error', 'Check the date.');
    end;
  end if;
  if v_time <> '' and v_time !~ '^([01]\d|2[0-3]):[0-5]\d$' then return jsonb_build_object('error', 'Check the time.'); end if;
  if v_time <> '' and v_date = '' then return jsonb_build_object('error', 'Add the date that goes with that time.'); end if;
  update golfbuddy.groups set name = v_name, kind = v_kind, details = jsonb_strip_nulls(jsonb_build_object(
    'about', nullif(left(trim(coalesce(p->>'about', '')), 300), ''),
    'course', nullif(left(trim(coalesce(p->>'course', '')), 100), ''),
    'place', nullif(left(trim(coalesce(p->>'place', '')), 100), ''),
    'website', nullif(v_site, ''), 'date', nullif(v_date, ''), 'time', nullif(v_time, ''),
    'notes', nullif(left(trim(coalesce(p->>'notes', '')), 1500), '')))
  where id = golfbuddy.gid();
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.golf_group_save(text, jsonb) from public;
grant execute on function public.golf_group_save(text, jsonb) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
