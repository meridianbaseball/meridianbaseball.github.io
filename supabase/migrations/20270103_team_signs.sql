-- Team signs: study cards and a quiz. The signs themselves are only ever rows and private files here, never in the app's code.
-- Coaches of the team manage them. Its players read them only once a coach has shown them (shared).
create table public.team_signs (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  meaning text not null check (length(btrim(meaning)) between 1 and 60),
  look text not null default '' check (length(look) <= 300),           -- the sign in words
  aid text not null default '' check (length(aid) <= 300),             -- memory aid
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 3 and length(media::text) <= 2000),
  v int not null default 1,                                            -- goes up when the sign or its meaning changes, so old practice stops counting
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  check (btrim(look) <> '' or jsonb_array_length(media) > 0)
);
create index team_signs_team on public.team_signs (team_id, created_at);

-- One row per player per sign: when it comes up again, and his last answer on a test.
create table public.sign_practice (
  player_id uuid not null references public.players on delete cascade,
  sign_id uuid not null references public.team_signs on delete cascade,
  v int not null default 1,
  card jsonb check (length(card::text) <= 1000),
  due timestamptz,
  test_ok boolean,
  tested_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (player_id, sign_id)
);

create function public.my_player_team() returns uuid
language sql stable security definer set search_path = public as $$
  select team_id from players where user_id = auth.uid() and active;
$$;
revoke all on function public.my_player_team() from public, anon;
grant execute on function public.my_player_team() to authenticated;

alter table public.team_signs enable row level security;
alter table public.sign_practice enable row level security;
revoke all on public.team_signs, public.sign_practice from anon;
grant select, insert, update, delete on public.team_signs, public.sign_practice to authenticated;

create policy "coaches manage signs" on public.team_signs for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
create policy "players read shown signs" on public.team_signs for select to authenticated
  using (shared and team_id = public.my_player_team());

create policy "coaches read sign practice" on public.sign_practice for select to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()));
create policy "player keeps his own sign practice" on public.sign_practice for all to authenticated
  using (player_id = public.my_player())
  with check (player_id = public.my_player() and sign_id in (select id from public.team_signs where shared and team_id = public.my_player_team()));

-- Videos and pictures: a private bucket, one folder per team.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('signs', 'signs', false, 26214400, array['video/mp4', 'video/quicktime', 'image/jpeg']);
create policy "coaches read sign files" on storage.objects for select to authenticated
  using (bucket_id = 'signs' and (storage.foldername(name))[1] = public.coach_team()::text);
create policy "coaches add sign files" on storage.objects for insert to authenticated
  with check (bucket_id = 'signs' and (storage.foldername(name))[1] = public.coach_team()::text);
create policy "coaches delete sign files" on storage.objects for delete to authenticated
  using (bucket_id = 'signs' and (storage.foldername(name))[1] = public.coach_team()::text);
create policy "players read shown sign files" on storage.objects for select to authenticated
  using (bucket_id = 'signs' and exists (
    select 1 from public.team_signs s where s.shared and s.team_id = public.my_player_team() and s.media @> jsonb_build_array(jsonb_build_object('path', objects.name))));
