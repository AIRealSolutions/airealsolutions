-- Golf Buddy: sponsors on the scorecard, on closest to the pin, and on the air, with counts.
-- Run after golfbuddy-group-setup.sql. Safe to re-run. Works with the site before and after its update.
-- Managed from the first group's control panel only (Sponsors tab).

begin;

create table if not exists golfbuddy.sponsors (
  id integer generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 60),
  line text check (char_length(line) <= 100),     -- shown under the name
  url text check (char_length(url) <= 200),
  read text check (char_length(read) <= 200),     -- what the announcer says
  courses integer[],                              -- null = every course
  holes integer[],                                -- null = any hole without its own sponsor
  on_card boolean not null default true,
  on_pin boolean not null default false,
  on_air boolean not null default false,
  starts date,
  ends date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists golfbuddy.sponsor_counts (
  sponsor_id integer not null references golfbuddy.sponsors(id) on delete cascade,
  day date not null,
  course_id integer not null default 0,
  spot text not null check (spot in ('card', 'pin', 'air', 'click')),
  n integer not null default 0,
  primary key (sponsor_id, day, course_id, spot)
);
alter table golfbuddy.sponsors enable row level security;
alter table golfbuddy.sponsor_counts enable row level security;
revoke all on golfbuddy.sponsors, golfbuddy.sponsor_counts from public, anon, authenticated;

insert into golfbuddy.sponsors (name, line, url, read, on_pin, on_air)
select * from (values
  ('AI Real Solutions', 'Custom AI tools and automation for your business.', 'https://airealsolutions.com',
   'Custom AI tools and automation for your business, from the team that built this app. Visit airealsolutions.com.', false, true),
  ('Lightkeeper Realty', 'Buying or selling in North Carolina? HUD home specialists.', null,
   'Buying or selling in North Carolina? Lightkeeper Realty specializes in HUD homes.', true, true),
  ('USA HUD Homes', 'Find HUD-owned homes for sale.', 'https://usahudhomes.com',
   'Search HUD homes for sale and get alerts at usahudhomes.com.', true, true),
  ('FindANCHome', 'Homes for sale across Southeastern North Carolina.', 'https://findanchome.com',
   'Homes for sale across Southeastern North Carolina, at findanchome.com.', true, true),
  ('NCIssues.com', 'Follow the NC General Assembly bills that affect you.', 'https://ncissues.com', null, false, false),
  ('CemeteryBuilder.ai', 'AI-built cemetery layouts, mapping and records.', 'https://cemeterybuilder.ai', null, false, false)
) v
where not exists (select 1 from golfbuddy.sponsors);

-- Which group runs the sponsors: the first one ("house").
create or replace function golfbuddy.public_settings() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('betPerPoint', s.bet_per_point, 'defaultGame', s.default_game, 'games', s.games,
                            'pinRequired', s.group_pin_hash is not null,
                            'group', (select jsonb_build_object('slug', g.slug, 'name', g.name, 'kind', g.kind, 'details', g.details, 'house', g.id = 1)
                                      from golfbuddy.groups g where g.id = golfbuddy.gid()))
  from golfbuddy.settings s where s.id = 1;
$$;

-- Sponsors running today.
create or replace function public.golf_sponsors() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'line', s.line, 'url', s.url, 'read', s.read,
    'courses', to_jsonb(s.courses), 'holes', to_jsonb(s.holes), 'card', s.on_card, 'pin', s.on_pin, 'air', s.on_air) order by s.id), '[]'::jsonb)
  from golfbuddy.sponsors s
  where s.is_active and (now() at time zone 'America/New_York')::date between coalesce(s.starts, '-infinity') and coalesce(s.ends, 'infinity');
$$;

-- Server only. p: { course, items: [{ id, spot }] }
create or replace function public.golf_sponsor_count(p jsonb) returns void
language sql volatile security definer set search_path = '' as $$
  insert into golfbuddy.sponsor_counts as c (sponsor_id, day, course_id, spot, n)
  select s.id, (now() at time zone 'America/New_York')::date,
         coalesce((select k.id from golfbuddy.courses k where k.id::text = p->>'course'), 0), x->>'spot', count(*)
  from jsonb_array_elements(p->'items') x join golfbuddy.sponsors s on s.id::text = x->>'id' and s.is_active
  where x->>'spot' in ('card', 'pin', 'air', 'click')
  group by 1, 2, 3, 4
  on conflict (sponsor_id, day, course_id, spot) do update set n = c.n + excluded.n;
$$;

-- p_action: get | save | delete
create or replace function public.golf_sponsor_admin(p_pin text, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id integer := nullif(p->>'id', '')::integer;
  v_url text := trim(coalesce(p->>'url', ''));
  v_courses integer[];
  v_holes integer[];
begin
  if golfbuddy.gid() is distinct from 1 then return jsonb_build_object('error', 'Sponsors are managed by Golf Buddy.'); end if;
  if golfbuddy.pin_locked() then return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(golfbuddy.pin_role(p_pin), '') <> 'admin' then return jsonb_build_object('error', 'Wrong admin PIN.', 'pin', true); end if;

  if p_action = 'save' then
    if char_length(trim(coalesce(p->>'name', ''))) not between 2 and 60 then return jsonb_build_object('error', 'Enter the sponsor''s name (2 to 60 characters).'); end if;
    if v_url <> '' and v_url !~* '^https?://' then v_url := 'https://' || v_url; end if;
    if v_url <> '' and (char_length(v_url) > 200 or v_url !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}([/?#:][^\s<>"]*)?$') then
      return jsonb_build_object('error', 'Check the website address.');
    end if;
    if coalesce((p->>'air')::boolean, false) and trim(coalesce(p->>'read', '')) = '' then return jsonb_build_object('error', 'Write what the announcer should say.'); end if;
    if nullif(p->>'ends', '')::date < nullif(p->>'starts', '')::date then return jsonb_build_object('error', 'The end date is before the start date.'); end if;
    if jsonb_typeof(p->'courses') = 'array' then
      select array_agg(k.id order by k.id) into v_courses from golfbuddy.courses k where k.id in (select x::int from jsonb_array_elements_text(p->'courses') x);
      if v_courses is null then return jsonb_build_object('error', 'Pick at least one course, or choose every course.'); end if;
    end if;
    select array_agg(distinct x::int order by x::int) into v_holes
    from jsonb_array_elements_text(case when jsonb_typeof(p->'holes') = 'array' then p->'holes' else '[]'::jsonb end) x;
    if exists (select 1 from unnest(v_holes) h where h not between 1 and 18) then return jsonb_build_object('error', 'Holes go from 1 to 18.'); end if;
    if v_id is null then insert into golfbuddy.sponsors (name) values (trim(p->>'name')) returning id into v_id; end if;
    update golfbuddy.sponsors set name = trim(p->>'name'), line = nullif(left(trim(coalesce(p->>'line', '')), 100), ''), url = nullif(v_url, ''),
      read = nullif(left(trim(coalesce(p->>'read', '')), 200), ''), courses = v_courses, holes = v_holes,
      on_card = coalesce((p->>'card')::boolean, false), on_pin = coalesce((p->>'pin')::boolean, false), on_air = coalesce((p->>'air')::boolean, false),
      starts = nullif(p->>'starts', '')::date, ends = nullif(p->>'ends', '')::date, is_active = coalesce((p->>'active')::boolean, true)
    where id = v_id;
  elsif p_action = 'delete' then
    delete from golfbuddy.sponsors where id = v_id;
  elsif p_action <> 'get' then
    return jsonb_build_object('error', 'Unknown action.');
  end if;

  return jsonb_build_object(
    'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name) order by k.name), '[]'::jsonb) from golfbuddy.courses k),
    'sponsors', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'line', s.line, 'url', s.url, 'read', s.read,
        'courses', to_jsonb(s.courses), 'holes', to_jsonb(s.holes), 'card', s.on_card, 'pin', s.on_pin, 'air', s.on_air,
        'starts', s.starts, 'ends', s.ends, 'active', s.is_active,
        'counts', (select coalesce(jsonb_agg(jsonb_build_object('course', coalesce(k.name, 'Unknown course'), 'spot', t.spot, 'n', t.n, 'recent', t.recent)), '[]'::jsonb)
                   from (select c.course_id, c.spot, sum(c.n) n, coalesce(sum(c.n) filter (where c.day > current_date - 30), 0) recent
                         from golfbuddy.sponsor_counts c where c.sponsor_id = s.id group by 1, 2) t
                   left join golfbuddy.courses k on k.id = t.course_id)
      ) order by s.is_active desc, s.id), '[]'::jsonb) from golfbuddy.sponsors s));
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
  return jsonb_build_object('error', 'Check the holes and dates.');
end;
$$;

revoke all on function public.golf_sponsors(), public.golf_sponsor_admin(text, text, jsonb), public.golf_sponsor_count(jsonb) from public, anon, authenticated;
grant execute on function public.golf_sponsors(), public.golf_sponsor_admin(text, text, jsonb) to anon, authenticated;
grant execute on function public.golf_sponsor_count(jsonb) to service_role;

commit;
notify pgrst, 'reload schema';
