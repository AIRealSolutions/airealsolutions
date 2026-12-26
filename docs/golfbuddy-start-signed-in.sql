-- Golf Buddy: only a signed-in player can start a game.
-- Run after golfbuddy-player-login.sql, golfbuddy-allow-pickups.sql, golfbuddy-broadcast.sql and
-- golfbuddy-team-cards.sql, once the site code that sends the sign-in is live. Safe to re-run.
--
-- Posting a round, splitting the scoring and going live now need a player's session. The existing
-- functions move into the private golfbuddy schema (the API cannot reach it) and wrappers with an
-- extra p_token argument take their place. The group PIN checks inside them still apply.
-- To change one of these functions later, edit the golfbuddy.* copy.

do $$
declare f text;
begin
  foreach f in array array['golf_submit_round(jsonb)', 'golf_team_card_start(text, jsonb)', 'golf_broadcast_start(text, jsonb)'] loop
    if to_regprocedure('public.' || f) is not null then
      if to_regprocedure('golfbuddy.' || f) is not null then execute format('drop function golfbuddy.%s', f); end if;
      execute format('alter function public.%s set schema golfbuddy', f);
    end if;
    execute format('revoke all on function golfbuddy.%s from public, anon, authenticated', f);
  end loop;
end $$;

create or replace function public.golf_submit_round(p jsonb, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if golfbuddy.session_player(p_token) is null then return jsonb_build_object('error', 'signed_out'); end if;
  return golfbuddy.golf_submit_round(p);
end;
$$;

create or replace function public.golf_team_card_start(p_pin text, p jsonb, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if golfbuddy.session_player(p_token) is null then return jsonb_build_object('error', 'signed_out'); end if;
  return golfbuddy.golf_team_card_start(p_pin, p);
end;
$$;

create or replace function public.golf_broadcast_start(p_pin text, p jsonb, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if golfbuddy.session_player(p_token) is null then return jsonb_build_object('error', 'signed_out'); end if;
  return golfbuddy.golf_broadcast_start(p_pin, p);
end;
$$;

revoke all on function public.golf_submit_round(jsonb, text), public.golf_team_card_start(text, jsonb, text),
  public.golf_broadcast_start(text, jsonb, text) from public;
grant execute on function public.golf_submit_round(jsonb, text), public.golf_team_card_start(text, jsonb, text),
  public.golf_broadcast_start(text, jsonb, text) to anon, authenticated;
