-- Whole team: where he plays, and one thing with a cue for hitting, fielding and mental. Coaches of the team write; he reads his own row.
-- Pitching stays in working_on. Everyone already here is a pitcher. Team signs do not go in here.
alter table public.players add column if not exists positions text[] not null default '{P}';
alter table public.players add column if not exists parts jsonb not null default '{}'::jsonb check (jsonb_typeof(parts) = 'object' and length(parts::text) <= 20000);
