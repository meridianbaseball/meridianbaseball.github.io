-- What the coaches changed in the exercise list: a new name (section 'all'), and per section what was added or taken out.
-- Videos stay in exercise_videos, by the same exercise id. Coaches of the team write; its players read.
create table public.team_exercises (
  team_id uuid not null references public.teams on delete cascade,
  section text not null check (section in ('all', 'pre', 'throw', 'post', 'game')),
  exercise_id text not null check (length(exercise_id) between 1 and 60),
  name text check (length(name) between 1 and 80),
  dose text not null default '' check (length(dose) <= 80),
  added boolean not null default false,
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (team_id, section, exercise_id),
  check (not added or (name is not null and section <> 'all'))
);
alter table public.team_exercises enable row level security;
revoke all on public.team_exercises from anon;
grant select, insert, update, delete on public.team_exercises to authenticated;
create policy "coaches manage team exercises" on public.team_exercises for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
create policy "players read team exercises" on public.team_exercises for select to authenticated
  using (team_id = (select p.team_id from public.players p where p.id = public.my_player()));
