// The parts of a player card besides pitching. Each holds one thing and one cue, set by a coach, the same shape as what a pitcher
// is working on. Pitching keeps its own field (Athlete.working), because it also puts a drill in his throwing day.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import type { PartId, Parts, Working } from '../types';
import { must } from './playerApp';
import { isPitcher, playsField } from './positions';

export const PARTS: ReadonlyArray<{ id: PartId; label: string }> = [
  { id: 'hit', label: 'Hitting' },
  { id: 'field', label: 'Fielding' },
  { id: 'mind', label: 'Mental' },
];
export const partLabel = (id: PartId): string => PARTS.find((p) => p.id === id)!.label;

export type CardTab = 'pitch' | PartId;
/** The tabs on his card: pitching only for a pitcher, hitting only for someone who plays a position. */
export function tabsFor(a: { positions?: string[] | null }): Array<[CardTab, string]> {
  return [
    ...(isPitcher(a) ? [['pitch', 'Pitching'] as [CardTab, string]] : []),
    ...PARTS.filter((p) => p.id !== 'hit' || playsField(a)).map((p) => [p.id, p.label] as [CardTab, string]),
  ];
}

/** The newest of each part from two copies. */
export function mergeParts(a: Parts | null | undefined, b: Parts | null | undefined): Parts {
  const out: Parts = {};
  for (const { id } of PARTS) {
    const [x, y] = [a?.[id], b?.[id]];
    const w = !x ? y : !y ? x : y.at > x.at ? y : x;
    if (w) out[id] = w;
  }
  return out;
}
/** Same version of every part. */
export const sameParts = (a: Parts | null | undefined, b: Parts | null | undefined): boolean => PARTS.every(({ id }) => (a?.[id]?.at ?? '') === (b?.[id]?.at ?? ''));

export async function savePart(db: LabDB, athleteId: string, part: PartId, w: Working): Promise<void> {
  await db.transaction('rw', db.athletes, async () => {
    const a = await db.athletes.get(athleteId);
    if (a) await db.athletes.update(athleteId, { parts: { ...a.parts, [part]: w }, updatedAt: new Date().toISOString() });
  });
}
/** From the coach view. Reads his row first, so another coach's change to a different part stays. */
export async function setPlayerPart(sb: SupabaseClient, playerId: string, part: PartId, w: Working): Promise<void> {
  const row = must(await sb.from('players').select('parts').eq('id', playerId).maybeSingle()) as { parts: Parts | null } | null;
  must(await sb.from('players').update({ parts: { ...row?.parts, [part]: w } }).eq('id', playerId));
}
