-- Slow-mo clips of a pitcher, kept across seasons. The row is here; the video is in private storage and is only ever reached
-- through a link the clips function signs for an hour. Every coach of the team sees them; a player sees only his own.
alter table public.players
  add column video_ok_name text,
  add column video_ok_at timestamptz;

-- A parent's OK for pitching video, typed in the player app. Separate from the first OK, which didn't mention video.
create function public.give_video_ok(parent_name text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(parent_name, ''));
begin
  if length(n) < 2 or length(n) > 80 then raise exception 'Type your full name'; end if;
  update players set video_ok_name = n, video_ok_at = now() where user_id = auth.uid() and active;
  if not found then raise exception 'Not signed in'; end if;
end;
$$;
revoke all on function public.give_video_ok(text) from public, anon;
grant execute on function public.give_video_ok(text) to authenticated;

create table public.player_clips (
  id uuid primary key,
  player_id uuid not null references public.players on delete cascade,
  session text not null check (length(session) between 1 and 120),
  day date not null,
  seq int not null check (seq between 1 and 200),
  angle text not null check (angle in ('side', 'behind', 'front')),
  pitch_type text not null default '' check (length(pitch_type) <= 40),
  mph numeric check (mph between 20 and 120),
  fps int not null check (fps between 100 and 1000),
  seconds numeric not null check (seconds > 0 and seconds <= 120),
  bytes bigint not null check (bytes > 0 and bytes <= 400000000),
  mime text not null check (mime in ('video/mp4', 'video/quicktime')),
  ready boolean not null default false,   -- true once the video is really there
  created_at timestamptz not null default now(),
  unique (player_id, session, angle)
);
create index player_clips_by_day on public.player_clips (player_id, day);
alter table public.player_clips enable row level security;
revoke all on public.player_clips from anon;
grant select, insert, update, delete on public.player_clips to authenticated;

create policy "coaches read clips" on public.player_clips for select to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()));
-- No clip goes up before a parent's OK for video. A coach's own profile doesn't wait on one.
create policy "coaches add clips" on public.player_clips for insert to authenticated
  with check (player_id in (select id from public.players where team_id = public.coach_team() and (staff or video_ok_at is not null)));
create policy "coaches update clips" on public.player_clips for update to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()))
  with check (player_id in (select id from public.players where team_id = public.coach_team() and (staff or video_ok_at is not null)));
-- Deleting goes through the clips function, so the video is deleted with its row.
create policy "player sees his own clips" on public.player_clips for select to authenticated
  using (ready and player_id = public.my_player());
revoke delete on public.player_clips from authenticated;
