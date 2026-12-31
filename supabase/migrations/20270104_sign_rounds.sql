-- Each finished round of signs practice or test, so coaches can see who is practicing. Rows can be added by the player and never changed.
create table public.sign_rounds (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players on delete cascade,
  test boolean not null,
  correct int not null,                                              -- right the first time
  total int not null check (total between 1 and 500),
  at timestamptz not null default now(),
  check (correct between 0 and total)
);
create index sign_rounds_player on public.sign_rounds (player_id, at);

alter table public.sign_rounds enable row level security;
revoke all on public.sign_rounds from anon, authenticated;
grant select on public.sign_rounds to authenticated;
grant insert (player_id, test, correct, total) on public.sign_rounds to authenticated;  -- the server sets the time

create policy "coaches read sign rounds" on public.sign_rounds for select to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()));
create policy "player reads his own sign rounds" on public.sign_rounds for select to authenticated
  using (player_id = public.my_player());
create policy "player adds his own sign rounds" on public.sign_rounds for insert to authenticated
  with check (player_id = public.my_player());

-- Totals per player, counted on the server. Follows the rules above for whoever asks. Days are Boise days.
create view public.sign_round_totals with (security_invoker = true) as
  select player_id,
    (count(*) filter (where not test))::int as practices,
    (count(*) filter (where not test and at > now() - interval '7 days'))::int as practices_week,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where not test))::int as days,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where not test and at > now() - interval '7 days'))::int as days_week,
    (count(*) filter (where test))::int as tests,
    max(at) filter (where not test) as last_practice
  from public.sign_rounds group by player_id;
revoke all on public.sign_round_totals from anon, authenticated;
grant select on public.sign_round_totals to authenticated;

-- What players see of each other: the team's score, and the five who practiced on the most days in the last 7. First name and last
-- initial only. The score waits for five
-- tested players, so it never gives away one of them. Nobody's own score, misses or low place is ever sent, only the caller's own count. Null when no signs are shown.
create function public.sign_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select team_id as id from players where user_id = auth.uid() and active and not staff),
  mates as (select p.id, p.first_name, p.last_name from players p join t on p.team_id = t.id where p.active and not p.staff),
  shown as (select s.id, s.v from team_signs s join t on s.team_id = t.id where s.shared),
  marks as (select sp.player_id, sp.test_ok from sign_practice sp join shown s on s.id = sp.sign_id and s.v = sp.v join mates m on m.id = sp.player_id where sp.tested_at is not null),
  week as (
    select r.player_id, count(distinct (r.at at time zone 'America/Boise')::date)::int as days
    from sign_rounds r join mates m on m.id = r.player_id where not r.test and r.at > now() - interval '7 days' group by r.player_id),
  board as (select w.player_id, w.days, rank() over (order by w.days desc) as place from week w)
  select case when exists (select 1 from shown) then jsonb_build_object(
    'right', case when (select count(distinct player_id) from marks) >= 5 then (select count(*) from marks where test_ok) end,
    'answers', case when (select count(distinct player_id) from marks) >= 5 then (select count(*) from marks) end,
    'days', coalesce((select days from week where player_id = my_player()), 0),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', m.first_name || ' ' || left(m.last_name, 1) || '.', 'days', b.days, 'me', b.player_id = my_player()) order by b.days desc, m.first_name, m.last_name)
      from board b join mates m on m.id = b.player_id where b.place <= 5), '[]'::jsonb)) end;
$$;
revoke all on function public.sign_board() from public, anon;
grant execute on function public.sign_board() to authenticated;
