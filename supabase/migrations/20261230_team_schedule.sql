-- The team schedule the coach shares: practices, games and days a coach is out (dates only, never why).
-- One row per team. Coaches of the team write it; the team's coaches and active players read it.
create table public.team_schedule (
  team_id uuid primary key references public.teams on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.team_schedule enable row level security;
create policy "coach manages schedule" on public.team_schedule for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
create policy "player reads team schedule" on public.team_schedule for select to authenticated
  using (team_id = (select p.team_id from public.players p where p.id = public.my_player()));
