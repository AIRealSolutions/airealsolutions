-- Security advisor fix: pin the search path of the reminders trigger function.
-- Applied to the AIrealsolutions.com Supabase project as migration `office_reminder_renotify_search_path`.
-- The function only touches its NEW/OLD rows, so an empty search path changes nothing it does.
alter function public.office_reminder_renotify() set search_path = '';
