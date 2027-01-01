-- Who came. A player checks himself in on the day; a coach can fix it and take roll.
-- 'out' is only for official practices. Voluntary sessions (open, lesson) only ever say who came, since nobody has to be there.
-- 'excused' carries no reason, on purpose: a hurt or sick player must not be marked for it.
create table public.attendance (
  player_id uuid not null references public.players on delete cascade,
  event_id text not null check (length(event_id) between 1 and 80),
  day date not null,
  kind text not null check (kind in ('open', 'lesson', 'practice')),
  status text not null check (status in ('here', 'excused', 'out')),
  by_coach boolean not null default false,
  at timestamptz not null default now(),
  primary key (player_id, event_id),
  check (kind = 'practice' or status = 'here')
);
create index attendance_event on public.attendance (event_id);
alter table public.attendance enable row level security;
revoke all on public.attendance from anon, authenticated;
grant select, insert, update, delete on public.attendance to authenticated;

-- True when this session is on his team's shared schedule today.
create function public.session_today(event text, k text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_schedule s, jsonb_array_elements(s.data -> 'events') e
    where s.team_id = my_player_team() and e ->> 'id' = event and e ->> 'kind' = k and e ->> 'date' = to_char(now() at time zone 'America/Boise', 'YYYY-MM-DD'));
$$;
revoke all on function public.session_today(text, text) from public, anon;
grant execute on function public.session_today(text, text) to authenticated;

create policy "coaches keep attendance" on public.attendance for all to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()))
  with check (player_id in (select id from public.players where team_id = public.coach_team()));
create policy "player reads his own attendance" on public.attendance for select to authenticated
  using (player_id = public.my_player());
create policy "player checks himself in today" on public.attendance for insert to authenticated
  with check (player_id = public.my_player() and status = 'here' and not by_coach
    and day = (now() at time zone 'America/Boise')::date and public.session_today(event_id, kind));

-- What players see: official practices only, from the first day of practice on. IDHSAA 17-2 makes anything before that strictly voluntary,
-- so those sessions are never sent. An excused day counts for nothing either way.
create function public.attendance_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select team_id as id from players where user_id = auth.uid() and active and not staff),
  n as (
    select p.id, p.first_name, p.last_name, count(a.*) filter (where a.status = 'here')::int as came, count(a.*) filter (where a.status <> 'excused')::int as of
    from players p join t on p.team_id = t.id
    left join attendance a on a.player_id = p.id and a.kind = 'practice' and a.day >= date '2027-02-26'
    where p.active and not p.staff group by p.id)
  select jsonb_agg(jsonb_build_object('name', first_name || ' ' || left(last_name, 1) || '.', 'came', came, 'of', of, 'me', id = my_player()) order by came::numeric / of desc, came desc, first_name, last_name)
  from n where of > 0;
$$;
revoke all on function public.attendance_board() from public, anon;
grant execute on function public.attendance_board() to authenticated;
