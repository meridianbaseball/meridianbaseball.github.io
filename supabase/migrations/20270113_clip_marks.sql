-- What a coach marked on a clip: a frame, the lines and angles he drew on it, and what he said. The player reads them with the clip.
alter table public.player_clips
  add column marks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(marks) = 'array' and jsonb_array_length(marks) <= 12 and length(marks::text) <= 20000);
