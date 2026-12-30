-- An open arm hold, or the day a coach recorded that he was cleared. His app waits, then eases him back into throwing.
-- No policy change: coaches write through the existing team update policy, players only read their own row.
alter table public.players add column if not exists arm_hold jsonb;
