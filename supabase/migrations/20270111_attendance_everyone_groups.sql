-- Attendance for players with no login yet. Only the roster id is kept, never a name. The day he gets a login, his rows move to the
-- main attendance table, so his count carries over. Coaches of the team only.
create table public.attendance_no_login (
  team_id uuid not null default public.coach_team() references public.teams on delete cascade,
  local_id text not null check (length(local_id) between 1 and 80),
  event_id text not null check (length(event_id) between 1 and 80),
  day date not null,
  kind text not null check (kind in ('open', 'lesson', 'practice')),
  status text not null check (status in ('here', 'excused', 'out')),
  at timestamptz not null default now(),
  primary key (team_id, local_id, event_id),
  check (kind = 'practice' or status = 'here')
);
alter table public.attendance_no_login enable row level security;
revoke all on public.attendance_no_login from anon, authenticated;
grant select, insert, update, delete on public.attendance_no_login to authenticated;
create policy "coaches keep attendance without logins" on public.attendance_no_login for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());

create function public.carry_attendance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into attendance (player_id, event_id, day, kind, status, by_coach, at)
    select new.id, event_id, day, kind, status, true, at from attendance_no_login where team_id = new.team_id and local_id = new.local_id
    on conflict (player_id, event_id) do nothing;
  delete from attendance_no_login where team_id = new.team_id and local_id = new.local_id;
  return new;
end $$;
revoke all on function public.carry_attendance() from public, anon, authenticated;
create trigger players_carry_attendance after insert on public.players for each row execute function public.carry_attendance();

-- Hitting and pitching groups: one row for each side and team, beside the schedule.
alter table public.schedule_items drop constraint schedule_items_kind_check;
alter table public.schedule_items add constraint schedule_items_kind_check check (kind in ('event', 'away', 'cant', 'settings', 'groups'));
