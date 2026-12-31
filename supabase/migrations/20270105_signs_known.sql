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

-- The board also names the five who know the most signs. Still no scores, misses or low places.
create or replace function public.sign_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select team_id as id from players where user_id = auth.uid() and active and not staff),
  mates as (select p.id, p.first_name, p.last_name from players p join t on p.team_id = t.id where p.active and not p.staff),
  shown as (select s.id, s.v from team_signs s join t on s.team_id = t.id where s.shared),
  marks as (select sp.player_id, sp.test_ok, sp.test_ok and sp.right_days >= 3 and (sp.tested_at at time zone 'America/Boise')::date - (sp.right_from at time zone 'America/Boise')::date >= 7 as known from sign_practice sp join shown s on s.id = sp.sign_id and s.v = sp.v join mates m on m.id = sp.player_id where sp.tested_at is not null),
  week as (
    select r.player_id, count(distinct (r.at at time zone 'America/Boise')::date)::int as days
    from sign_rounds r join mates m on m.id = r.player_id where not r.test and r.at > now() - interval '7 days' group by r.player_id),
  board as (select w.player_id, w.days, rank() over (order by w.days desc) as place from week w),
  known as (select player_id, count(*)::int as n from marks where known group by player_id),
  best as (select k.player_id, k.n, rank() over (order by k.n desc) as place from known k)
  select case when exists (select 1 from shown) then jsonb_build_object(
    'right', case when (select count(distinct player_id) from marks) >= 5 then (select count(*) from marks where test_ok) end,
    'answers', case when (select count(distinct player_id) from marks) >= 5 then (select count(*) from marks) end,
    'total', (select count(*) from shown),
    'known', coalesce((select jsonb_agg(jsonb_build_object('name', m.first_name || ' ' || left(m.last_name, 1) || '.', 'n', b.n, 'me', b.player_id = my_player()) order by b.n desc, m.first_name, m.last_name)
      from best b join mates m on m.id = b.player_id where b.place <= 5), '[]'::jsonb),
    'days', coalesce((select days from week where player_id = my_player()), 0),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', m.first_name || ' ' || left(m.last_name, 1) || '.', 'days', b.days, 'me', b.player_id = my_player()) order by b.days desc, m.first_name, m.last_name)
      from board b join mates m on m.id = b.player_id where b.place <= 5), '[]'::jsonb)) end;
$$;
revoke all on function public.sign_board() from public, anon;
grant execute on function public.sign_board() to authenticated;
