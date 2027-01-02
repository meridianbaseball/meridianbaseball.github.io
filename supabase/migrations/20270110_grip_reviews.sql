-- A coach checks each 3D grip before players see it. rev is the version of the picture he checked.
create table public.grip_reviews (
  team_id uuid not null references public.teams on delete cascade,
  pitch_id text not null check (length(pitch_id) between 1 and 40),
  rev integer not null check (rev > 0),
  status text not null check (status in ('ok', 'fix')),
  note text not null default '' check (length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (team_id, pitch_id)
);
alter table public.grip_reviews enable row level security;
revoke all on public.grip_reviews from anon;
grant select, insert, update, delete on public.grip_reviews to authenticated;
create policy "coaches manage grip reviews" on public.grip_reviews for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
-- Notes on what to fix stay with the coaches: a player can read approved rows only.
create policy "players read approved grips" on public.grip_reviews for select to authenticated
  using (status = 'ok' and team_id = (select p.team_id from public.players p where p.id = public.my_player()));
