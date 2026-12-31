-- Gameday: one row per game's lineup, and one row per pitcher per game with his pitch count.
-- Coaches of the team only. Players have no access.
create table public.gameday_items (
  team_id uuid not null references public.teams on delete cascade,
  id text not null check (length(id) <= 160),
  kind text not null check (kind in ('count', 'lineup')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (team_id, id)
);
create trigger gameday_items_stamp before insert or update on public.gameday_items for each row execute function public.stamp_schedule_item();
alter table public.gameday_items enable row level security;
create policy "coaches manage gameday items" on public.gameday_items for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
