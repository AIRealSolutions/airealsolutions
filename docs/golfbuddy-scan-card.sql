-- Golf Buddy: save a course from the scorecard scanner (control panel → Add a course).
-- Run after golfbuddy-admin.sql. Safe to re-run.
--
-- p: { name, location, city, state, rating, slope, replace,
--      holes: [{ number, par, handicap, white, blue, black }] }   (9 or 18 holes)
-- A course whose name already exists is only changed when replace is true; its holes are updated
-- in place, so GPS tee/green positions and posted rounds stay as they are.
create or replace function public.golf_admin_save_course(p_pin text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name text := left(trim(coalesce(p->>'name', '')), 255);
  v_id integer;
  v_count integer := jsonb_array_length(coalesce(p->'holes', '[]'::jsonb));
  v_par integer;
  v_existing boolean;
  yards_ok constant text := '^\d{1,3}$';
begin
  if golfbuddy.pin_locked() then return jsonb_build_object('error', 'Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(golfbuddy.pin_role(p_pin), '') <> 'admin' then return jsonb_build_object('error', 'Wrong admin PIN.', 'pin', true); end if;
  if v_name = '' then return jsonb_build_object('error', 'Give the course a name.'); end if;
  if v_count not in (9, 18) then return jsonb_build_object('error', 'A course needs 9 or 18 holes.'); end if;
  if exists (
    select 1 from jsonb_array_elements(p->'holes') h
    where coalesce(h->>'number', '') !~ '^\d{1,2}$' or (h->>'number')::int not between 1 and 18
       or coalesce(h->>'par', '') !~ '^[3-6]$'
       or (h->>'handicap' is not null and (h->>'handicap' !~ '^\d{1,2}$' or (h->>'handicap')::int not between 1 and 18))
       or (h->>'white' is not null and h->>'white' !~ yards_ok)
       or (h->>'blue' is not null and h->>'blue' !~ yards_ok)
       or (h->>'black' is not null and h->>'black' !~ yards_ok)
  ) then
    return jsonb_build_object('error', 'Every hole needs a number, a par from 3 to 6, a handicap from 1 to 18 (or blank) and yardages under 1000.');
  end if;
  if (select count(distinct (h->>'number')::int) from jsonb_array_elements(p->'holes') h) <> v_count then
    return jsonb_build_object('error', 'Each hole number can only appear once.');
  end if;

  select sum((h->>'par')::int) into v_par from jsonb_array_elements(p->'holes') h;
  select id into v_id from golfbuddy.courses where lower(name) = lower(v_name);
  v_existing := v_id is not null;
  if v_existing and not coalesce((p->>'replace')::boolean, false) then
    return jsonb_build_object('error', 'A course with this name already exists. Tick "Replace" to update it.', 'exists', true);
  end if;

  if v_existing then
    update golfbuddy.courses set
      location = nullif(left(trim(coalesce(p->>'location', '')), 255), ''),
      city = nullif(left(trim(coalesce(p->>'city', '')), 100), ''),
      state = nullif(left(trim(coalesce(p->>'state', '')), 50), ''),
      course_rating = nullif(p->>'rating', '')::numeric,
      slope_rating = nullif(p->>'slope', '')::int,
      par = v_par,
      updated_at = now()
    where id = v_id;
    -- An 18-hole course re-saved as 9 holes (or the other way) loses holes it no longer has.
    delete from golfbuddy.holes h where h.course_id = v_id
      and h.hole_number not in (select (x->>'number')::int from jsonb_array_elements(p->'holes') x);
  else
    insert into golfbuddy.courses (name, location, city, state, country, course_rating, slope_rating, par)
    values (
      v_name,
      nullif(left(trim(coalesce(p->>'location', '')), 255), ''),
      nullif(left(trim(coalesce(p->>'city', '')), 100), ''),
      nullif(left(trim(coalesce(p->>'state', '')), 50), ''),
      'USA',
      nullif(p->>'rating', '')::numeric,
      nullif(p->>'slope', '')::int,
      v_par
    )
    returning id into v_id;
  end if;

  insert into golfbuddy.holes (course_id, hole_number, par, handicap, length, yards_white, yards_blue, yards_black)
  select v_id, (h->>'number')::int, (h->>'par')::int, nullif(h->>'handicap', '')::int,
         coalesce(nullif(h->>'blue', '')::int, nullif(h->>'white', '')::int, nullif(h->>'black', '')::int),
         nullif(h->>'white', '')::int, nullif(h->>'blue', '')::int, nullif(h->>'black', '')::int
  from jsonb_array_elements(p->'holes') h
  on conflict (course_id, hole_number) do update set
    par = excluded.par, handicap = excluded.handicap, length = excluded.length,
    yards_white = excluded.yards_white, yards_blue = excluded.yards_blue, yards_black = excluded.yards_black;

  return jsonb_build_object('id', v_id, 'name', v_name, 'par', v_par, 'updated', v_existing);
exception when invalid_text_representation or numeric_value_out_of_range then
  return jsonb_build_object('error', 'Course rating must be a number like 71.2 and slope a whole number like 128.');
end;
$$;

revoke all on function public.golf_admin_save_course(text, jsonb) from public;
grant execute on function public.golf_admin_save_course(text, jsonb) to anon, authenticated;
