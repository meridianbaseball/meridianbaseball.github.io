// Which grip pictures a coach approved. Coaches read and write all of it; players only ever receive the approved ones.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Review, Reviews } from './grips';

export async function loadReviews(sb: SupabaseClient): Promise<Reviews> {
  const { data, error } = await sb.from('grip_reviews').select('pitch_id, rev, status, note');
  if (error) throw new Error(error.message);
  return Object.fromEntries(((data ?? []) as Review[]).map((r) => [r.pitch_id, r]));
}
export async function saveReview(sb: SupabaseClient, r: Review): Promise<void> {
  const team = await sb.rpc('coach_team');
  if (team.error) throw new Error(team.error.message);
  const { error } = await sb.from('grip_reviews').upsert({ ...r, team_id: team.data, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
