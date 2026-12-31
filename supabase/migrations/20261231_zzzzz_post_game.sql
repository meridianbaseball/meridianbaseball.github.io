-- Post game for pitchers is its own section. Pre game and post game start from the lists as they stand now:
-- what the coaches already added to or deleted from pre throw and post throw is copied over once.
alter table public.team_exercises drop constraint team_exercises_section_check;
alter table public.team_exercises add constraint team_exercises_section_check check (section in ('all', 'pre', 'throw', 'post', 'game', 'postgame'));
insert into public.team_exercises (team_id, section, exercise_id, name, dose, added, removed, created_at)
  select team_id, case section when 'pre' then 'game' else 'postgame' end, exercise_id, name, dose, added, removed, created_at
  from public.team_exercises where section in ('pre', 'post') and (not added or not removed)
  on conflict do nothing;
