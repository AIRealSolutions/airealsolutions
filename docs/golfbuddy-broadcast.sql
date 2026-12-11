-- Golf Buddy: Broadcast mode. The scorekeeper's phone sends each hole to a live broadcast; the AI
-- announcer booth turns it into calls, and every phone that joined the broadcast plays them.
-- Run after golfbuddy-pin-gate.sql. Safe to re-run.
--
-- Tables live in the private golfbuddy schema; the API reaches them only through the functions below.
--   golf_broadcast_start  (group PIN, like posting a round)  -> share code + host key
--   golf_broadcast_claim_ai (host key)                       -> counts AI calls, max 80 per broadcast
--   golf_broadcast_post   (host key)                         -> adds a call to the feed
--   golf_broadcast_feed   (share code)                       -> what listening phones poll

create table if not exists golfbuddy.broadcasts (
  code text primary key,
  host_key_hash text not null,
  title text not null check (char_length(title) <= 120),
  format text not null check (format in ('wolf', 'points')),
  course text check (char_length(course) <= 160),
  players jsonb not null default '[]'::jsonb,
  music_url text check (char_length(music_url) <= 500),
  standings jsonb,
  ai_calls integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);
alter table golfbuddy.broadcasts enable row level security;

create table if not exists golfbuddy.broadcast_events (
  id bigserial primary key,
  code text not null references golfbuddy.broadcasts(code) on delete cascade,
  kind text not null check (kind in ('start', 'hole', 'shout', 'end')),
  hole integer,
  headline text check (char_length(headline) <= 200),
  lines jsonb not null default '[]'::jsonb, -- [{ "voice": "pbp" | "color" | "desk" | "host", "text": "..." }]
  data jsonb,                                -- storylines the booth keeps for later holes
  created_at timestamptz not null default now()
);
create index if not exists broadcast_events_code_idx on golfbuddy.broadcast_events (code, id);
alter table golfbuddy.broadcast_events enable row level security;

-- Share code: 6 characters without look-alikes (no 0/O, 1/I/L).
create or replace function golfbuddy.new_broadcast_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  result text := '';
begin
  for i in 0..5 loop
    result := result || substr(alphabet, 1 + (get_byte(bytes, i) % length(alphabet)), 1);
  end loop;
  return result;
end;
$$;

create or replace function golfbuddy.broadcast_host_ok(p_code text, p_host_key text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from golfbuddy.broadcasts b
    where b.code = upper(coalesce(p_code, ''))
      and coalesce(p_host_key, '') <> ''
      and b.host_key_hash = golfbuddy.token_hash(p_host_key)
      and b.created_at > now() - interval '2 days'
  );
$$;

-- p: { title, format, course, players: [names], musicUrl }
create or replace function public.golf_broadcast_start(p_pin text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code text;
  v_key text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_format text := coalesce(p->>'format', 'wolf');
begin
  if not golfbuddy.can_view(p_pin) then
    return jsonb_build_object('error', 'Enter the group PIN to start a broadcast.', 'pin', true);
  end if;
  if v_format not in ('wolf', 'points') then v_format := 'wolf'; end if;
  -- Clean up old broadcasts (their calls go with them).
  delete from golfbuddy.broadcasts where created_at < now() - interval '14 days';
  loop
    v_code := golfbuddy.new_broadcast_code();
    exit when not exists (select 1 from golfbuddy.broadcasts where code = v_code);
  end loop;
  insert into golfbuddy.broadcasts (code, host_key_hash, title, format, course, players, music_url)
  values (
    v_code,
    golfbuddy.token_hash(v_key),
    left(coalesce(nullif(trim(p->>'title'), ''), 'Golf Buddy Live'), 120),
    v_format,
    left(p->>'course', 160),
    coalesce((select jsonb_agg(left(x, 60)) from jsonb_array_elements_text(coalesce(p->'players', '[]'::jsonb)) x), '[]'::jsonb),
    nullif(left(trim(coalesce(p->>'musicUrl', '')), 500), '')
  );
  return jsonb_build_object('code', v_code, 'hostKey', v_key);
end;
$$;

-- Counts one AI call. Returns { ok: true } or { ok: false, error }.
create or replace function public.golf_broadcast_claim_ai(p_code text, p_host_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_calls integer;
begin
  if not golfbuddy.broadcast_host_ok(p_code, p_host_key) then
    return jsonb_build_object('ok', false, 'error', 'This broadcast has ended or the host key is wrong.');
  end if;
  update golfbuddy.broadcasts set ai_calls = ai_calls + 1, updated_at = now()
  where code = upper(p_code) and ai_calls < 80
  returning ai_calls into v_calls;
  if v_calls is null then
    return jsonb_build_object('ok', false, 'error', 'The announcers are out of breath for this round (80 calls).');
  end if;
  return jsonb_build_object('ok', true, 'calls', v_calls);
end;
$$;

-- p: { kind, hole, headline, lines: [{voice, text}], data, standings, musicUrl }
create or replace function public.golf_broadcast_post(p_code text, p_host_key text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_kind text := coalesce(p->>'kind', 'shout');
  v_lines jsonb;
  v_id bigint;
begin
  if not golfbuddy.broadcast_host_ok(p_code, p_host_key) then
    return jsonb_build_object('error', 'This broadcast has ended or the host key is wrong.');
  end if;
  if v_kind not in ('start', 'hole', 'shout', 'end') then v_kind := 'shout'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'voice', case when l->>'voice' in ('pbp', 'color', 'desk', 'host') then l->>'voice' else 'pbp' end,
           'text', left(coalesce(l->>'text', ''), 400))), '[]'::jsonb)
    into v_lines
    from (select l from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) l limit 8) t;
  insert into golfbuddy.broadcast_events (code, kind, hole, headline, lines, data)
  values (upper(p_code), v_kind, nullif(p->>'hole', '')::integer, left(p->>'headline', 200), v_lines, p->'data')
  returning id into v_id;
  update golfbuddy.broadcasts set
    standings = coalesce(p->'standings', standings),
    music_url = case when p ? 'musicUrl' then nullif(left(trim(coalesce(p->>'musicUrl', '')), 500), '') else music_url end,
    ended_at = case when v_kind = 'end' then now() else ended_at end,
    updated_at = now()
  where code = upper(p_code);
  return jsonb_build_object('id', v_id);
end;
$$;

-- What listening phones poll. Only calls after p_after (an event id). Null when the code is unknown.
create or replace function public.golf_broadcast_feed(p_code text, p_after bigint default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', b.code,
    'title', b.title,
    'format', b.format,
    'course', b.course,
    'players', b.players,
    'musicUrl', b.music_url,
    'standings', b.standings,
    'ended', b.ended_at is not null,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'hole', e.hole, 'headline', e.headline, 'lines', e.lines,
        'data', e.data, 'at', e.created_at) order by e.id)
      from (
        select * from golfbuddy.broadcast_events e
        where e.code = b.code and e.id > coalesce(p_after, 0)
        order by e.id
        limit 60
      ) e
    ), '[]'::jsonb)
  )
  from golfbuddy.broadcasts b
  where b.code = upper(coalesce(p_code, '')) and b.created_at > now() - interval '2 days';
$$;

revoke all on function golfbuddy.new_broadcast_code(), golfbuddy.broadcast_host_ok(text, text) from public;
revoke all on function public.golf_broadcast_start(text, jsonb), public.golf_broadcast_claim_ai(text, text),
  public.golf_broadcast_post(text, text, jsonb), public.golf_broadcast_feed(text, bigint) from public;
grant execute on function public.golf_broadcast_start(text, jsonb), public.golf_broadcast_claim_ai(text, text),
  public.golf_broadcast_post(text, text, jsonb), public.golf_broadcast_feed(text, bigint) to anon, authenticated;
