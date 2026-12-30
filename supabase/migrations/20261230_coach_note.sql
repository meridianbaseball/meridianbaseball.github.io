-- A one-way note from the coaches to one pitcher, shown at the top of his app. No replies.
-- His parent reads it by signing in with his same login. Coaches write it through the existing team update policy.
alter table public.players
  add column coach_note text not null default '',
  add column coach_note_at timestamptz;
