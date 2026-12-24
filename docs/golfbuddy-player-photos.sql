-- Golf Buddy: player photos for the live share card.
-- Run after golfbuddy-player-login.sql and golfbuddy-broadcast.sql. Safe to re-run.
-- Adds one table and four functions; changes nothing else.
--
-- Players add or remove their own photo (/golf/me); the organizer can do it for anyone (/golf/admin). The phone shrinks it to a small square JPEG first.
--   golf_photo_save       (player token) -> saves the photo, or removes it when p_jpeg is null
--   golf_photo_mine       (player token) -> the signed-in player's photo as base64, or null
--   golf_admin_photo      (admin PIN)    -> 'get', 'save' or 'remove' any player's photo
--   golf_broadcast_photos (share code)   -> photos of the players in that broadcast, for 2 days like the feed

create table if not exists golfbuddy.player_photos (
  player_id integer primary key references golfbuddy.players(id) on delete cascade,
  jpeg bytea not null check (octet_length(jpeg) between 100 and 100000),
  updated_at timestamptz not null default now()
);
alter table golfbuddy.player_photos enable row level security;

-- Saves one player's photo, or removes it when p_jpeg is null. Not callable from the API.
create or replace function golfbuddy.save_photo(pid integer, p_jpeg text) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  v_jpeg bytea;
begin
  if p_jpeg is null then
    delete from golfbuddy.player_photos where player_id = pid;
    return jsonb_build_object('ok', true);
  end if;
  if char_length(p_jpeg) > 140000 then return jsonb_build_object('error', 'That photo is too big.'); end if;
  begin
    v_jpeg := decode(p_jpeg, 'base64');
  exception when others then
    return jsonb_build_object('error', 'That photo could not be read.');
  end;
  if octet_length(v_jpeg) not between 100 and 100000 or substring(v_jpeg from 1 for 3) <> '\xffd8ff'::bytea then
    return jsonb_build_object('error', 'That photo could not be read.');
  end if;
  insert into golfbuddy.player_photos (player_id, jpeg) values (pid, v_jpeg)
  on conflict (player_id) do update set jpeg = excluded.jpeg, updated_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function golfbuddy.save_photo(integer, text) from public, anon, authenticated;

create or replace function public.golf_photo_save(p_token text, p_jpeg text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  pid integer := golfbuddy.session_player(p_token);
begin
  if pid is null then return jsonb_build_object('error', 'signed_out'); end if;
  return golfbuddy.save_photo(pid, p_jpeg);
end;
$$;

create or replace function public.golf_admin_photo(p_pin text, p_action text, p_id integer, p_jpeg text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if golfbuddy.pin_locked() then return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(golfbuddy.pin_role(p_pin), '') <> 'admin' then return jsonb_build_object('error', 'Wrong admin PIN.'); end if;
  if not exists (select 1 from golfbuddy.players where id = p_id) then return jsonb_build_object('error', 'Unknown player.'); end if;
  if p_action = 'save' and p_jpeg is not null then return golfbuddy.save_photo(p_id, p_jpeg); end if;
  if p_action = 'remove' then return golfbuddy.save_photo(p_id, null); end if;
  return jsonb_build_object('photo', (select encode(ph.jpeg, 'base64') from golfbuddy.player_photos ph where ph.player_id = p_id));
end;
$$;

create or replace function public.golf_photo_mine(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(ph.jpeg, 'base64') from golfbuddy.player_photos ph where ph.player_id = golfbuddy.session_player(p_token);
$$;

create or replace function public.golf_broadcast_photos(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', n.name, 'jpeg', encode(ph.jpeg, 'base64'))), '[]'::jsonb)
  from golfbuddy.broadcasts b
  cross join lateral (select distinct x as name from jsonb_array_elements_text(b.players) x) n
  join golfbuddy.players pl on lower(trim(pl.name)) = lower(trim(n.name))
  join golfbuddy.player_photos ph on ph.player_id = pl.id
  where b.code = upper(coalesce(p_code, '')) and b.created_at > now() - interval '2 days';
$$;

revoke all on function public.golf_photo_save(text, text), public.golf_photo_mine(text), public.golf_broadcast_photos(text),
  public.golf_admin_photo(text, text, integer, text) from public;
grant execute on function public.golf_photo_save(text, text), public.golf_photo_mine(text), public.golf_broadcast_photos(text),
  public.golf_admin_photo(text, text, integer, text) to anon, authenticated;
