-- His main development focus, picked by a coach. Sent from the coach's phone; he reads it with the rest of his row.
-- No policy change: coaches write through the existing team update policy, players only read their own row.
alter table public.players add column if not exists track jsonb;
