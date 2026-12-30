-- The schedule all coaches of a team edit together: one row per practice, game, day out, "can't make it" and the settings.
-- Coaches of the team only. Players read the shared copy in team_schedule, which has no coach-only details.
create table public.schedule_items (
  team_id uuid not null references public.teams on delete cascade,
  id text not null check (length(id) <= 120),
  kind text not null check (kind in ('event', 'away', 'cant', 'settings')),
  data jsonb not null,
  by_name text not null default '' check (length(by_name) <= 60),
  updated_at timestamptz not null default now(),
  primary key (team_id, id)
);
create function public.stamp_schedule_item() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger schedule_items_stamp before insert or update on public.schedule_items for each row execute function public.stamp_schedule_item();
alter table public.schedule_items enable row level security;
create policy "coaches manage schedule items" on public.schedule_items for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
