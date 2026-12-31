-- Lift benchmarks: a player's own heaviest clean set of 3 to 5 on squat, hex bar and bench. He adds and removes his own rows;
-- any coach of his team reads them and can add or remove one for him. Nobody else sees them. Only adds a table.
create table public.player_lifts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players on delete cascade,
  day date not null,
  lift text not null check (lift in ('squat', 'hexBar', 'bench')),
  weight_lb numeric not null check (weight_lb between 20 and 900),
  reps int not null check (reps between 3 and 5),
  created_at timestamptz not null default now()
);
create index player_lifts_by_day on public.player_lifts (player_id, day);
alter table public.player_lifts enable row level security;

create policy "coach manages lifts" on public.player_lifts for all to authenticated
  using (player_id in (select id from players where team_id = public.coach_team()))
  with check (player_id in (select id from players where team_id = public.coach_team()));
create policy "player reads own lifts" on public.player_lifts for select to authenticated using (player_id = public.my_player());
create policy "player adds own lifts" on public.player_lifts for insert to authenticated with check (player_id = public.my_player());
create policy "player removes own lifts" on public.player_lifts for delete to authenticated using (player_id = public.my_player());
