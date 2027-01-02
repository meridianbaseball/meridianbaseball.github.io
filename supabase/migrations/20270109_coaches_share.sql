-- RJ, Jan 2 2027: every coach can share the app with other coaches, so any coach of the team can fix a coach's name.
-- Removing a coach stays with the pitching coach (accounts function, remove_coach).
create or replace function public.rename_coach(coach_user uuid, new_name text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(new_name, ''));
begin
  if length(n) < 1 or length(n) > 40 then raise exception 'Type a name'; end if;
  if public.coach_team() is null then raise exception 'Only a coach can do that'; end if;
  update coaches set name = n where user_id = coach_user and team_id = public.coach_team() and not is_owner;
  if not found then raise exception 'Coach not found'; end if;
end;
$$;
