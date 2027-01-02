// Lines and angles on one frame of a clip. Points are in the video's own pixels, so they stay put on any screen.
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from './playerApp';

export type Pt = [number, number];
/** A line has two points. An angle has three, and the middle one is the corner. */
export interface Shape { kind: 'line' | 'angle'; pts: Pt[] }
export interface Mark { id: string; /** Seconds into the clip. */ t: number; shapes: Shape[]; say: string; at: string }
export const MOST_MARKS = 12;
export const MOST_SHAPES = 6;

/** The angle at the corner in whole degrees, 0 to 180, as the camera sees it. */
export function degrees([a, b, c]: readonly Pt[]): number {
  const one = Math.atan2(a[1] - b[1], a[0] - b[0]);
  const two = Math.atan2(c[1] - b[1], c[0] - b[0]);
  const d = Math.abs(one - two) * (180 / Math.PI);
  return Math.round(d > 180 ? 360 - d : d);
}

/** A new shape in the middle of the picture, ready to be dragged into place. */
export function starter(kind: Shape['kind'], w: number, h: number): Shape {
  const s = Math.min(w, h) * 0.2;
  const [x, y] = [w / 2, h / 2];
  return { kind, pts: kind === 'line' ? [[x, y - s], [x, y + s]] : [[x, y - s], [x, y], [x + s, y]] };
}

/** Reads what is there first, so two coaches marking one clip keep both. */
async function change(sb: SupabaseClient, clipId: string, f: (m: Mark[]) => Mark[]): Promise<Mark[]> {
  const row = must(await sb.from('player_clips').select('marks').eq('id', clipId).maybeSingle()) as { marks: Mark[] } | null;
  if (!row) throw new Error('This clip isn\u2019t there any more.');
  const next = f(row.marks ?? []).sort((a, b) => a.t - b.t);
  if (next.length > MOST_MARKS) throw new Error(`A clip holds ${MOST_MARKS} marks. Delete one first.`);
  must(await sb.from('player_clips').update({ marks: next }).eq('id', clipId));
  return next;
}
export const addMark = (sb: SupabaseClient, clipId: string, m: Mark) => change(sb, clipId, (all) => [...all, m]);
export const deleteMark = (sb: SupabaseClient, clipId: string, id: string) => change(sb, clipId, (all) => all.filter((m) => m.id !== id));
