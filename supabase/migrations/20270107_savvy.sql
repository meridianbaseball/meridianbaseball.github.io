-- Baseball Savvy: the team's knowledge test. The questions and the key are only ever rows here, never in the app's code, which is public.
create table public.savvy_settings (
  team_id uuid primary key references public.teams on delete cascade,
  shared boolean not null default false,                               -- players see it
  pass_pct int not null default 90 check (pass_pct between 50 and 100)
);
create table public.savvy_questions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  n int not null,                                                      -- the order coaches see them in
  q text not null check (length(btrim(q)) between 1 and 600),
  choices jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) <= 8 and length(choices::text) <= 3000),
  answer int,                                                          -- place of the right choice, from 0
  written text not null default '' check (length(written) <= 600),     -- the answer, when there are no choices: practice only, he checks himself
  note text not null default '' check (length(note) <= 600),           -- why
  live boolean not null default true,
  v int not null default 1,                                            -- goes up when the question or its answer changes, so old answers stop counting
  check (answer is null or (answer >= 0 and answer < jsonb_array_length(choices))),
  check (not live or answer is not null or (jsonb_array_length(choices) = 0 and btrim(written) <> ''))
);
create index savvy_questions_team on public.savvy_questions (team_id, n);

-- One row per player per question: when it comes up again, and his last answer.
create table public.savvy_practice (
  player_id uuid not null references public.players on delete cascade,
  question_id uuid not null references public.savvy_questions on delete cascade,
  v int not null,
  card jsonb check (length(card::text) <= 1000),
  due timestamptz,
  ok boolean not null,
  at timestamptz not null default now(),
  primary key (player_id, question_id)
);
-- Each finished practice or test. Added by the player, never changed. The server decides if a test passed.
create table public.savvy_rounds (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players on delete cascade,
  test boolean not null,
  correct int not null,
  total int not null check (total between 1 and 500),
  passed boolean not null default false,
  at timestamptz not null default now(),
  check (correct between 0 and total)
);
create index savvy_rounds_player on public.savvy_rounds (player_id, at);

-- A pass needs the whole test and the team's pass mark on the day. Raising the mark later takes nobody's pass away.
create function public.savvy_mark() returns trigger
language plpgsql security definer set search_path = public as $$
declare team uuid; mark int; need int;
begin
  select team_id into team from players where id = new.player_id;
  select pass_pct into mark from savvy_settings where team_id = team;
  select count(*) into need from savvy_questions where team_id = team and live and answer is not null;
  new.passed := new.test and mark is not null and need > 0 and new.total >= need and new.correct * 100 >= mark * new.total;
  return new;
end $$;
revoke all on function public.savvy_mark() from public, anon, authenticated;
create trigger savvy_mark before insert on public.savvy_rounds for each row execute function public.savvy_mark();

alter table public.savvy_settings enable row level security;
alter table public.savvy_questions enable row level security;
alter table public.savvy_practice enable row level security;
alter table public.savvy_rounds enable row level security;
revoke all on public.savvy_settings, public.savvy_questions, public.savvy_practice, public.savvy_rounds from anon, authenticated;
grant select, insert, update, delete on public.savvy_settings, public.savvy_questions to authenticated;
grant select, insert, update on public.savvy_practice to authenticated;
grant select on public.savvy_rounds to authenticated;
grant insert (player_id, test, correct, total) on public.savvy_rounds to authenticated;

create policy "coaches manage savvy settings" on public.savvy_settings for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
create policy "players read savvy settings" on public.savvy_settings for select to authenticated
  using (shared and team_id = public.my_player_team());
create policy "coaches manage savvy questions" on public.savvy_questions for all to authenticated
  using (team_id = public.coach_team()) with check (team_id = public.coach_team());
-- The settings row is itself only readable by a player once it is shared.
create policy "players read live savvy questions" on public.savvy_questions for select to authenticated
  using (live and team_id = public.my_player_team() and exists (select 1 from public.savvy_settings s where s.team_id = savvy_questions.team_id and s.shared));

create policy "coaches read savvy practice" on public.savvy_practice for select to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()));
create policy "player keeps his own savvy practice" on public.savvy_practice for all to authenticated
  using (player_id = public.my_player())
  with check (player_id = public.my_player() and question_id in (select id from public.savvy_questions));
create policy "coaches read savvy rounds" on public.savvy_rounds for select to authenticated
  using (player_id in (select id from public.players where team_id = public.coach_team()));
create policy "player reads his own savvy rounds" on public.savvy_rounds for select to authenticated
  using (player_id = public.my_player());
create policy "player adds his own savvy rounds" on public.savvy_rounds for insert to authenticated
  with check (player_id = public.my_player());

-- Totals per player, for whoever the rules above let ask. Days are Boise days. best is the best whole-number percent on a test.
create view public.savvy_totals with (security_invoker = true) as
  select player_id,
    (count(distinct (at at time zone 'America/Boise')::date))::int as days,
    (count(distinct (at at time zone 'America/Boise')::date) filter (where (at at time zone 'America/Boise')::date > (now() at time zone 'America/Boise')::date - 7))::int as days_week,
    coalesce(bool_or((at at time zone 'America/Boise')::date = (now() at time zone 'America/Boise')::date), false) as today,
    (count(*) filter (where test))::int as tests,
    (max(floor(correct * 100.0 / total)) filter (where test))::int as best,
    min(at) filter (where passed) as passed_at,
    max(at) as last_at
  from public.savvy_rounds group by player_id;
revoke all on public.savvy_totals from anon, authenticated;
grant select on public.savvy_totals to authenticated;
