-- Coaches take the tests too, and Baseball Savvy gets the daily list. A coach's own profile is a row in players with staff on.

-- A coach's login may save practice and tests for the coach profiles on his team, never for a player.
create function public.my_team_staff(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from players where id = p and staff and active and team_id = coach_team());
$$;
revoke all on function public.my_team_staff(uuid) from public, anon;
grant execute on function public.my_team_staff(uuid) to authenticated;

create policy "coaches add practice for a coach profile" on public.savvy_practice for insert to authenticated
  with check (public.my_team_staff(player_id) and question_id in (select id from public.savvy_questions where team_id = public.coach_team()));
create policy "coaches change practice for a coach profile" on public.savvy_practice for update to authenticated
  using (public.my_team_staff(player_id))
  with check (public.my_team_staff(player_id) and question_id in (select id from public.savvy_questions where team_id = public.coach_team()));
create policy "coaches add rounds for a coach profile" on public.savvy_rounds for insert to authenticated
  with check (public.my_team_staff(player_id));
create policy "coaches add sign practice for a coach profile" on public.sign_practice for insert to authenticated
  with check (public.my_team_staff(player_id) and sign_id in (select id from public.team_signs where team_id = public.coach_team()));
create policy "coaches change sign practice for a coach profile" on public.sign_practice for update to authenticated
  using (public.my_team_staff(player_id))
  with check (public.my_team_staff(player_id) and sign_id in (select id from public.team_signs where team_id = public.coach_team()));
create policy "coaches add sign rounds for a coach profile" on public.sign_rounds for insert to authenticated
  with check (public.my_team_staff(player_id));

-- The daily test, Monday to Saturday. A week starts Monday in Boise. Sunday tests are fine but never counted. Same days as the signs test.
create or replace view public.savvy_totals with (security_invoker = true) as
  select player_id,
    (count(distinct (at at time zone 'America/Boise')::date))::int as days,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where (at at time zone 'America/Boise')::date > (now() at time zone 'America/Boise')::date - 7))::int as days_week,
    coalesce(bool_or((at at time zone 'America/Boise')::date = (now() at time zone 'America/Boise')::date), false) as today,
    (count(*) filter (where test))::int as tests,
    (max(floor(correct * 100.0 / total)) filter (where test))::int as best,
    min(at) filter (where passed) as passed_at,
    max(at) as last_at,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where test and extract(isodow from at at time zone 'America/Boise') < 7))::int as test_days,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where test and extract(isodow from at at time zone 'America/Boise') < 7 and (at at time zone 'America/Boise') >= date_trunc('week', now() at time zone 'America/Boise')))::int as test_days_week,
    coalesce(bool_or(test and (at at time zone 'America/Boise')::date = (now() at time zone 'America/Boise')::date), false) as test_today
  from public.savvy_rounds group by player_id;

-- Everyone, by how many days he took the test. First name and last initial only, never a score. Coaches are in it once they have taken
-- it. p_me marks the caller's own row when a coach is signed in with his coach login. Null to a player until the test is shown.
create function public.savvy_board(p_me uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (
    select coach_team() as id where coach_team() is not null
    union
    select p.team_id from players p join savvy_settings s on s.team_id = p.team_id and s.shared where p.user_id = auth.uid() and p.active)
  select jsonb_agg(jsonb_build_object('name', p.first_name || ' ' || left(p.last_name, 1) || '.', 'coach', p.staff, 'week', coalesce(r.test_days_week, 0), 'all', coalesce(r.test_days, 0),
      'today', coalesce(r.test_today, false), 'me', p.id = coalesce(my_player(), p_me)) order by coalesce(r.test_days_week, 0) desc, coalesce(r.test_days, 0) desc, p.first_name, p.last_name)
  from players p join t on t.id = p.team_id left join savvy_totals r on r.player_id = p.id
  where p.active and (not p.staff or r.tests > 0);
$$;
revoke all on function public.savvy_board(uuid) from public, anon;
grant execute on function public.savvy_board(uuid) to authenticated;
