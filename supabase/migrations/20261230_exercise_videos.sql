-- exercise_videos: coach picks one YouTube link per exercise; players of the team read
create table if not exists public.exercise_videos (team_id uuid not null, exercise_id text not null, url text not null check (url ~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/'), updated_at timestamptz not null default now(), primary key (team_id, exercise_id));
alter table public.exercise_videos enable row level security;
create policy "coach manages videos" on public.exercise_videos for all using (team_id = coach_team()) with check (team_id = coach_team());
create policy "player reads team videos" on public.exercise_videos for select using (team_id = (select p.team_id from players p where p.id = my_player()));
