-- After the parent OK, a player checks how his name is spelled and adds his own face photo.
-- The coach's phone takes both onto his record; the coach can still change them there.
alter table public.players
  add column photo text,              -- small JPEG as a data URL, resized on his phone
  add column profile_at timestamptz;  -- when he last sent his name and photo

create function public.set_my_profile(first_name text, last_name text, photo text) returns void
language plpgsql security definer set search_path = public as $$
declare f text := btrim(coalesce(first_name, '')); l text := btrim(coalesce(last_name, ''));
begin
  if length(f) < 1 or length(f) > 40 or length(l) < 1 or length(l) > 40 then raise exception 'Check your name'; end if;
  if photo is not null and (photo not like 'data:image/jpeg;base64,%' or length(photo) > 400000) then raise exception 'That photo didn''t work'; end if;
  update players p
     set first_name = f, last_name = l, photo = coalesce(set_my_profile.photo, p.photo), profile_at = now()
   where p.user_id = auth.uid() and p.active and p.arm_permission;
  if not found then raise exception 'A parent''s OK comes first'; end if;
end;
$$;
revoke all on function public.set_my_profile(text, text, text) from public, anon;
grant execute on function public.set_my_profile(text, text, text) to authenticated;
