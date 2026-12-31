-- The pitches he throws, the one he wants to learn, and what his pitches do. Coaches of the team set it through the existing
-- policy on players; he sets his own through this function, which never lets him give himself the coach's OK.
alter table public.players add column if not exists arsenal jsonb
  check (arsenal is null or (jsonb_typeof(arsenal) = 'object' and length(arsenal::text) <= 4000));

create or replace function public.set_my_arsenal(a jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare was jsonb; now_a jsonb; learning text := left(coalesce(a->>'learn', ''), 40);
begin
  if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(a->'throws') is distinct from 'array' or jsonb_array_length(a->'throws') > 40 then raise exception 'Not a list of pitches'; end if;
  if exists (select 1 from jsonb_array_elements(a->'throws') t where jsonb_typeof(t) <> 'string' or length(t #>> '{}') > 40) then raise exception 'Not a list of pitches'; end if;
  select p.arsenal into was from players p where p.user_id = auth.uid() and p.active for update;
  if not found then raise exception 'Not signed in'; end if;
  now_a := jsonb_build_object(
    'throws', a->'throws', 'learn', learning,
    'learnOk', learning <> '' and coalesce(was->>'learn', '') = learning and coalesce((was->>'learnOk')::boolean, false),
    'hand', left(coalesce(a->>'hand', ''), 1), 'slot', left(coalesce(a->>'slot', ''), 10), 'fb', left(coalesce(a->>'fb', ''), 10),
    'bb', left(coalesce(a->>'bb', ''), 10), 'ch', left(coalesce(a->>'ch', ''), 10),
    'at', to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
  update players p set arsenal = now_a where p.user_id = auth.uid() and p.active;
  return now_a;
end;
$$;
revoke all on function public.set_my_arsenal(jsonb) from public, anon;
grant execute on function public.set_my_arsenal(jsonb) to authenticated;
