-- The one thing a pitcher is working on, its cue, and one drill in his day. Any coach of the team sets it; he reads his own.
-- The existing policies on players already cover both.
alter table public.players add column if not exists working_on jsonb
  check (working_on is null or length(working_on::text) <= 8000);
