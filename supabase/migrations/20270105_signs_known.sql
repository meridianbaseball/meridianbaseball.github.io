-- "Knows it": right on a test on 3 different Boise days, at least 7 days from the first to the last, and no miss since.
-- right_days counts the days, right_from is the first. A miss puts both back. Same rule as knows() in src/lib/signs.ts.
alter table public.sign_practice
  add column right_days int not null default 0 check (right_days >= 0),
  add column right_from timestamptz;

-- A coach ran the signs live and marked how it went. Only coaches see them, add them or take one back.
create table public.sign_checks (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players on delete cascade,
  passed boolean not null,
  at timestamptz not null default now()
);
create index sign_checks_player on public.sign_checks (player_id, at desc);
alter table public.sign_checks enable row level security;
revoke all on public.sign_checks from anon, authenticated;
grant select, delete on public.sign_checks to authenticated;
grant insert (player_id, passed) on public.sign_checks to authenticated;
create policy "coaches keep live checks" on public.sign_checks for all to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()))
  with check (player_id in (select id from public.players where team_id = public.coach_team()));

-- The daily test, Monday to Saturday. A week starts Monday in Boise. Sunday tests are fine but never counted.
create or replace view public.sign_round_totals with (security_invoker = true) as
  select player_id,
    (count(*) filter (where not test))::int as practices,
    (count(*) filter (where not test and at > now() - interval '7 days'))::int as practices_week,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where not test))::int as days,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where not test and at > now() - interval '7 days'))::int as days_week,
    (count(*) filter (where test))::int as tests,
    max(at) filter (where not test) as last_practice,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where test and extract(isodow from at at time zone 'America/Boise') < 7))::int as test_days,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where test and extract(isodow from at at time zone 'America/Boise') < 7 and (at at time zone 'America/Boise') >= date_trunc('week', now() at time zone 'America/Boise')))::int as test_days_week,
    coalesce(bool_or(test and (at at time zone 'America/Boise')::date = (now() at time zone 'America/Boise')::date), false) as test_today
  from public.sign_rounds group by player_id;

-- What players see of each other: every player and how many days he took the test, most to least, and the team's score. First name and
-- last initial only. A coach profile joins the list, marked coach, once he has taken the test; he is never in the team score. A coach login
-- can read it too, and sees it before the signs are shown. Nobody's own score or misses. The team score waits for five tested players. Null when no signs are shown.
create or replace function public.sign_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select coalesce(coach_team(), my_player_team()) as id),
  mates as (select p.id, p.first_name, p.last_name, p.staff from players p join t on p.team_id = t.id where p.active),
  shown as (select s.id, s.v from team_signs s join t on s.team_id = t.id where s.shared or coach_team() is not null),
  marks as (select sp.player_id, sp.test_ok from sign_practice sp join shown s on s.id = sp.sign_id and s.v = sp.v join mates m on m.id = sp.player_id and not m.staff where sp.tested_at is not null),
  days as (select m.*, coalesce(r.test_days, 0) as n, coalesce(r.test_days_week, 0) as week, coalesce(r.test_today, false) as today from mates m left join sign_round_totals r on r.player_id = m.id where not m.staff or coalesce(r.tests, 0) > 0)
  select case when exists (select 1 from shown) then jsonb_build_object(
    'right', case when (select count(distinct player_id) from marks) >= 5 then (select count(*) from marks where test_ok) end,
    'answers', case when (select count(distinct player_id) from marks) >= 5 then (select count(*) from marks) end,
    'players', (select jsonb_agg(jsonb_build_object('name', first_name || ' ' || left(last_name, 1) || '.', 'week', week, 'all', n, 'today', today, 'me', coalesce(id = my_player(), false), 'coach', staff) order by week desc, n desc, first_name, last_name) from days)) end;
$$;
revoke all on function public.sign_board() from public, anon;
grant execute on function public.sign_board() to authenticated;
