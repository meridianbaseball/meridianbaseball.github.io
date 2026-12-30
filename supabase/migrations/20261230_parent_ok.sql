-- A parent's OK, given in the player app or recorded by the coach from a paper or text reply.
-- It turns on arm check-ins for that pitcher, as Record permission did, and keeps who and when.
alter table public.players
  add column parent_ok_name text,
  add column parent_ok_at timestamptz,
  add column parent_ok_by text check (parent_ok_by in ('app', 'coach'));

-- Players cannot update their own row; this is the one change a signed-in player may make.
create function public.give_parent_ok(parent_name text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(parent_name, ''));
begin
  if length(n) < 2 or length(n) > 80 then raise exception 'Type your full name'; end if;
  update players
     set arm_permission = true, parent_ok_name = n, parent_ok_at = now(), parent_ok_by = 'app'
   where user_id = auth.uid() and active;
  if not found then raise exception 'Not signed in'; end if;
end;
$$;
revoke all on function public.give_parent_ok(text) from public, anon;
grant execute on function public.give_parent_ok(text) to authenticated;
