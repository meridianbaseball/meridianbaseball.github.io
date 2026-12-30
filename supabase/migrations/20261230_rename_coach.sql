-- The pitching coach renames a coach on his team (the name shown on the schedule and the staff list).
create function public.rename_coach(coach_user uuid, new_name text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(new_name, ''));
begin
  if length(n) < 1 or length(n) > 40 then raise exception 'Type a name'; end if;
  if not exists (select 1 from coaches where user_id = auth.uid() and is_owner) then raise exception 'Only the pitching coach can do that'; end if;
  update coaches set name = n where user_id = coach_user and team_id = public.coach_team() and not is_owner;
  if not found then raise exception 'Coach not found'; end if;
end;
$$;
revoke all on function public.rename_coach(uuid, text) from public, anon;
grant execute on function public.rename_coach(uuid, text) to authenticated;
