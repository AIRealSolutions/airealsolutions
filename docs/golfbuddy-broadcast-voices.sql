-- Golf Buddy Broadcast mode: recorded announcer voices.
-- Run after golfbuddy-broadcast.sql. Safe to re-run.
--
-- The broadcast route records each line of a call (OpenAI text-to-speech) and stores the MP3 here,
-- once, so every listening phone plays the same recording. The feed lists which lines have audio;
-- golf_broadcast_audio hands one MP3 (base64) to the audio route, which the CDN caches.

create table if not exists golfbuddy.broadcast_audio (
  event_id bigint not null references golfbuddy.broadcast_events(id) on delete cascade,
  line integer not null check (line between 0 and 7),
  mp3 bytea not null check (octet_length(mp3) <= 600000),
  primary key (event_id, line)
);
alter table golfbuddy.broadcast_audio enable row level security;

-- p: { kind, hole, headline, lines: [{voice, text}], audio: [base64 | null per line], data, standings, musicUrl }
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
  if (select count(*) from golfbuddy.broadcast_events e where e.code = upper(p_code)) >= 150 then
    return jsonb_build_object('error', 'This broadcast is full (150 calls). Start a new one.');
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
  insert into golfbuddy.broadcast_audio (event_id, line, mp3)
  select v_id, (a.ord - 1)::int, decode(a.val, 'base64')
  from jsonb_array_elements_text(case when jsonb_typeof(p->'audio') = 'array' then p->'audio' else '[]'::jsonb end) with ordinality a(val, ord)
  where a.ord <= least(8, jsonb_array_length(v_lines)) and coalesce(a.val, '') <> '';
  update golfbuddy.broadcasts set
    standings = coalesce(p->'standings', standings),
    music_url = case when p ? 'musicUrl' then nullif(left(trim(coalesce(p->>'musicUrl', '')), 500), '') else music_url end,
    ended_at = case when v_kind = 'end' then now() else ended_at end,
    updated_at = now()
  where code = upper(p_code);
  return jsonb_build_object('id', v_id);
end;
$$;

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
        'data', e.data, 'at', e.created_at,
        'audio', (select coalesce(jsonb_agg(a.line order by a.line), '[]'::jsonb) from golfbuddy.broadcast_audio a where a.event_id = e.id)
      ) order by e.id)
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

-- One recorded line as base64 MP3, or null.
create or replace function public.golf_broadcast_audio(p_code text, p_event bigint, p_line integer) returns text
language sql stable security definer set search_path = '' as $$
  select encode(a.mp3, 'base64')
  from golfbuddy.broadcast_audio a
  join golfbuddy.broadcast_events e on e.id = a.event_id
  join golfbuddy.broadcasts b on b.code = e.code
  where e.id = p_event and a.line = p_line and b.code = upper(coalesce(p_code, ''))
    and b.created_at > now() - interval '2 days';
$$;

revoke all on function public.golf_broadcast_audio(text, bigint, integer) from public;
grant execute on function public.golf_broadcast_post(text, text, jsonb), public.golf_broadcast_feed(text, bigint),
  public.golf_broadcast_audio(text, bigint, integer) to anon, authenticated;
