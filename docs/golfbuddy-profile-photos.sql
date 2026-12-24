-- Golf Buddy: player photos on profiles, the players list, the leaderboard and stats.
-- Run after golfbuddy-player-photos.sql. Safe to re-run. Adds two read functions; no table changes.
-- Both sit behind the group PIN, like the rest of the player pages.
--   golf_photo_list -> { "marc": 1766550000, ... } who has a photo, and when it last changed
--   golf_photo_of   -> one player's photo as base64, or null

create or replace function public.golf_photo_list(p_pin text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not golfbuddy.can_view(p_pin) then return null; end if;
  return (select coalesce(jsonb_object_agg(lower(trim(pl.name)), extract(epoch from ph.updated_at)::bigint), '{}'::jsonb)
          from golfbuddy.player_photos ph join golfbuddy.players pl on pl.id = ph.player_id);
end;
$$;

create or replace function public.golf_photo_of(p_name text, p_pin text default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not golfbuddy.can_view(p_pin) then return null; end if;
  return (select encode(ph.jpeg, 'base64') from golfbuddy.player_photos ph join golfbuddy.players pl on pl.id = ph.player_id
          where lower(trim(pl.name)) = lower(trim(p_name)));
end;
$$;

revoke all on function public.golf_photo_list(text), public.golf_photo_of(text, text) from public;
grant execute on function public.golf_photo_list(text), public.golf_photo_of(text, text) to anon, authenticated;
