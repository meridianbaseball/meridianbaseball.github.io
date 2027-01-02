// What a pitcher is working on: one thing, one cue and one drill in his day. A coach sets it on the pitcher's page, while
// charting, or from the coach view. It shows wherever a coach charts him and in his own app. One at a time on purpose.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import type { DayDrill, Working } from '../types';
import type { Role } from '../plan/cycle';
import type { Block, Plan } from '../plan/plans';
import type { ArmState } from './soreness';
import { must } from './playerApp';

export interface Draft { what: string; cue: string; drill: DayDrill | null }
const LOG_MAX = 20;

/** His record after a coach saves. When the thing itself changes or is taken off, the old one moves to his history. */
export function nextWorking(prev: Working | null | undefined, d: Draft, today: string): Working {
  const what = d.what.trim();
  const same = !!prev?.what && prev.what === what;
  // Fixed the same day it was typed: a correction, not something he finished.
  const log = prev?.what && !same && prev.from < today ? [{ what: prev.what, from: prev.from, to: today }, ...prev.log].slice(0, LOG_MAX) : prev?.log ?? [];
  return { what, cue: what ? d.cue.trim() : '', drill: d.drill, from: same ? prev!.from : today, at: new Date().toISOString(), log };
}

/** Something for a coach or the pitcher to see. */
export const isSet = (w: Working | null | undefined): w is Working => !!w && !!(w.what || w.drill);

export async function saveWorking(db: LabDB, id: string, working: Working): Promise<void> {
  await db.athletes.update(id, { working, updatedAt: new Date().toISOString() });
}
/** From the coach view. The pitching coach's phone picks it up on its next sync. */
export async function setPlayerWorking(sb: SupabaseClient, playerId: string, working: Working): Promise<void> {
  must(await sb.from('players').update({ working_on: working }).eq('id', playerId));
}

export const DRILL_STEP = 'Your drill';

/** Puts his drill into the day, before he throws. Only on the regular plan: a sore arm, an easy day back and Sunday stay as they are.
 * A throwing drill needs a throwing day, and its reps come out of the throws he already has. */
export function withDrill(plan: Plan, arm: ArmState, role: Role, drill: DayDrill | null | undefined): Plan {
  if (!drill || plan.stop || arm.stage !== 'full' || role === 'off') return plan;
  const at = plan.blocks.findIndex((b) => b.title === 'Throw');
  if (at < 0 && drill.throws) return plan;
  const block: Block = {
    title: DRILL_STEP,
    note: drill.throws ? 'Play easy catch until your arm is loose, then do these. They count in today\u2019s throws, not extra.' : undefined,
    // The throwing drill and the band move share an id, and only one of them is a throw.
    items: [{ id: drill.id === 'reverseThrow' ? 'reverseThrowNet' : drill.id || 'ownDrill', name: drill.name, how: drill.how, dose: drill.dose || undefined, why: '' }],
  };
  const i = at < 0 ? 0 : at;
  return { ...plan, blocks: [...plan.blocks.slice(0, i), block, ...plan.blocks.slice(i)] };
}
