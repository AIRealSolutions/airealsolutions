-- Golf Buddy: chat for signed-in players.
-- Run after golfbuddy-player-login.sql and golfbuddy-broadcast.sql. Safe to re-run.
-- Adds one table and three functions; changes nothing else.
--
-- Rooms: 'group' (the clubhouse chat at /golf/chat) and 'live:CODE' (one live broadcast).
-- Reading and posting both need a player session token (see golfbuddy-player-login.sql).
--   golf_chat_feed   (token)              -> messages after an id, plus the ids still there (so removed ones disappear)
--   golf_chat_post   (token)              -> adds a message; 10 a minute per player
--   golf_chat_delete (token or admin PIN) -> your own message, or any message with the admin PIN

create table if not exists golfbuddy.chat_messages (
  id bigint generated always as identity primary key,
  room text not null check (room = 'group' or room ~ '^live:[A-Z0-9]{6}$'),
  player_id integer not null references golfbuddy.players(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_idx on golfbuddy.chat_messages (room, id desc);
create index if not exists chat_messages_player_idx on golfbuddy.chat_messages (player_id, created_at desc);
alter table golfbuddy.chat_messages enable row level security;

create or replace function public.golf_chat_feed(p_token text, p_room text, p_after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pid integer := golfbuddy.session_player(p_token);
begin
  if pid is null then return jsonb_build_object('error', 'signed_out'); end if;
  return (
    with recent as (
      select m.id, m.player_id, m.body, m.created_at from golfbuddy.chat_messages m
      where m.room = p_room order by m.id desc limit 100
    )
    select jsonb_build_object(
      'ids', coalesce(jsonb_agg(r.id order by r.id), '[]'::jsonb),
      'messages', coalesce(jsonb_agg(jsonb_build_object(
          'id', r.id, 'name', coalesce(nullif(pl.nickname, ''), pl.name), 'mine', r.player_id = pid, 'body', r.body, 'at', r.created_at
        ) order by r.id) filter (where r.id > coalesce(p_after, 0)), '[]'::jsonb))
    from recent r join golfbuddy.players pl on pl.id = r.player_id);
end;
$$;

create or replace function public.golf_chat_post(p_token text, p_room text, p_body text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  pid integer := golfbuddy.session_player(p_token);
  v_body text := trim(coalesce(p_body, ''));
  v_id bigint;
begin
  if pid is null then return jsonb_build_object('error', 'signed_out'); end if;
  if char_length(v_body) not between 1 and 500 then return jsonb_build_object('error', 'Messages are 1 to 500 characters.'); end if;
  if p_room is distinct from 'group' and not exists (
       select 1 from golfbuddy.broadcasts b
       where p_room = 'live:' || b.code and b.created_at > now() - interval '2 days') then
    return jsonb_build_object('error', 'This chat is closed.');
  end if;
  -- One at a time per player, so quick taps can't slip past the limit.
  perform 1 from golfbuddy.players where id = pid for update;
  if (select count(*) from golfbuddy.chat_messages m where m.player_id = pid and m.created_at > now() - interval '1 minute') >= 10 then
    return jsonb_build_object('error', 'Slow down a little. Try again in a minute.');
  end if;
  delete from golfbuddy.chat_messages where room <> 'group' and created_at < now() - interval '14 days';
  insert into golfbuddy.chat_messages (room, player_id, body) values (p_room, pid, v_body) returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.golf_chat_delete(p_token text, p_id bigint, p_admin_pin text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  pid integer := golfbuddy.session_player(p_token);
begin
  if pid is null then return jsonb_build_object('error', 'signed_out'); end if;
  delete from golfbuddy.chat_messages where id = p_id and player_id = pid;
  if found then return jsonb_build_object('ok', true); end if;
  if coalesce(p_admin_pin, '') <> '' and not golfbuddy.pin_locked() and golfbuddy.pin_role(p_admin_pin) = 'admin' then
    delete from golfbuddy.chat_messages where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('error', 'You can only remove your own messages.');
end;
$$;

revoke all on function public.golf_chat_feed(text, text, bigint), public.golf_chat_post(text, text, text),
  public.golf_chat_delete(text, bigint, text) from public;
grant execute on function public.golf_chat_feed(text, text, bigint), public.golf_chat_post(text, text, text),
  public.golf_chat_delete(text, bigint, text) to anon, authenticated;
