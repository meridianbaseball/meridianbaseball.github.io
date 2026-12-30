alter table public.player_armcare add column if not exists parts text[] not null default '{}', add column if not exists total integer;
