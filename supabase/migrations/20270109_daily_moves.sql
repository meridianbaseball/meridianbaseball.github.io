-- Check-offs for each move, next to the steps already saved: what he checked, and what was on his list that day.
-- Each entry is 'step title|exercise id'. Same row, same rules: he writes his own, his coaches read it.
alter table public.player_armcare
  add column if not exists moves text[] not null default '{}' check (cardinality(moves) <= 120),
  add column if not exists listed text[] not null default '{}' check (cardinality(listed) <= 120);
