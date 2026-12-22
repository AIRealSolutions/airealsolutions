-- Golf Buddy course: The Pearl Golf Links, Calabash NC, East nine then North nine (18 holes, par 71).
-- Run in the Supabase SQL editor. Safe to re-run: the course is only added if its name is new.
-- Source: BlueGolf "Pearl GL - East to North" scorecard; every row matches its Out, In and total yardage.
-- The club's website lists somewhat different yardages, so check against the printed card. To correct
-- the course later, use the control panel (Add a course, same name, tick Replace).
-- course_rating / slope_rating are the men's Blue tee values.

with card(hole, par, hcp, black, blue, white) as (values
  -- East
  (1,5,13,531,500,478),(2,3,11,194,189,165),(3,3,15,181,177,142),
  (4,5,7,510,486,432),(5,3,17,167,163,155),(6,4,5,391,373,365),
  (7,4,9,344,339,329),(8,4,3,397,389,373),(9,5,1,565,549,533),
  -- North
  (10,4,10,405,356,328),(11,3,6,199,191,182),(12,5,14,540,533,497),
  (13,3,18,165,161,143),(14,4,2,423,389,359),(15,4,16,338,331,317),
  (16,5,12,558,555,533),(17,3,8,206,197,163),(18,4,4,442,408,386)
),
new_course as (
  insert into golfbuddy.courses (name, location, city, state, country, par, course_rating, slope_rating)
  select 'The Pearl · East/North', 'The Pearl Golf Links', 'Calabash', 'NC', 'USA', 71, 71.0, 129
  where not exists (select 1 from golfbuddy.courses x where x.name = 'The Pearl · East/North')
  returning id
)
insert into golfbuddy.holes (course_id, hole_number, par, handicap, length, yards_black, yards_blue, yards_white)
select n.id, c.hole, c.par, c.hcp, c.blue, c.black, c.blue, c.white
from new_course n cross join card c;
