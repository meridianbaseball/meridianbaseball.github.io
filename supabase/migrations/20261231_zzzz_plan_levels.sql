-- What a 3, 4 or 5 on the arm check-in shows, once a coach has changed it. No row = the plan built into the app.
-- Every coach of the team can change it; the team's players only read it. No player information is in here.
create table if not exists public.plan_levels (
  team_id uuid not null references public.teams on delete cascade,
  level text not null check (level in ('3', '3pen', '4', '5')),
  data jsonb not null check (length(data::text) <= 20000),
  by_name text not null default '' check (length(by_name) <= 60),
  updated_at timestamptz not null default now(),
  primary key (team_id, level)
);
alter table public.plan_levels enable row level security;
create policy "coaches manage plan levels" on public.plan_levels for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
create policy "player reads team plan levels" on public.plan_levels for select to authenticated
  using (team_id = (select p.team_id from public.players p where p.id = public.my_player()));
