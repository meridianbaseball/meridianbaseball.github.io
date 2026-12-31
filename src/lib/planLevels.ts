// What each soreness number shows, as the coaches have edited it. Nothing saved for a number = the plan built into the app.
// A saved step points at a known exercise by id, so a new name or video for it shows up here too.
// Two rules hold whatever is saved: a 4 or 5 never shows throwing, and pain always stops (that screen is not editable).
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EX, type Block, type Exercise, type Plan } from '../plan/plans';
import { must } from './playerApp';
import { OWNER_NAME } from './scheduleStore';

/** '3' is a catch day, '3pen' is a 3 on a bullpen day. */
export type LevelKey = '3' | '3pen' | '4' | '5';
/** id: one of the app's exercises. Without it, the coach typed his own. */
export interface SavedItem { id?: string; name?: string; dose?: string; how?: string; part?: string }
export interface SavedStep { title: string; note: string; items: SavedItem[] }
export interface SavedLevel { /** What he reads first, one line each. */ say: string; steps: SavedStep[] }
export type Levels = Partial<Record<LevelKey, SavedLevel>>;
export interface LevelRow { level: LevelKey; data: SavedLevel; by_name: string; updated_at: string }

export const noThrowing = (k: LevelKey) => k === '4' || k === '5';

/** Words that mean throwing in an exercise's name, amount or step title. */
export function saysThrowing(text: string): boolean {
  const t = text.replace(/\blat pull-?downs?\b/gi, '').replace(/\b(no|not|without|before you) (any )?(throw\w*|catch|bullpens?)\b/gi, '');
  return /\b(throws?|throwing|catch|toss(es|ing)?|bullpens?|pitch(es|ing)?|mound|pick-?offs?|pull-?downs?|wind-?ups?)\b/i.test(t);
}
/** In a sentence, only a clear order to throw counts: "the leg you throw with" is fine. */
const ordersThrowing = (text: string) => /\b\d+ (easy |light )?(throws|pitches)\b|\bplay (easy |light |some )*catch\b|\blong toss\b|\bthrow (a|your|easy|light|some) /i.test(text);
export const THROWING_IDS = new Set(['easyCatch', 'catchPlay', 'maxLongToss', 'pen', 'penArm', 'rocker', 'pivotPickoff', 'walkingWindup', 'reverseThrowBall', 'firmFrontLeg', 'medballRotation']);
export const itemThrows = (x: SavedItem) => (x.id && THROWING_IDS.has(x.id)) || saysThrowing(`${x.name ?? (x.id ? EX[x.id]?.name : '') ?? ''}. ${x.dose ?? ''}`) || ordersThrowing(x.how ?? '');

/** Exercises a coach can pick for this number. Lifts are goals he tracks, not part of a day. */
export function choices(k: LevelKey): Exercise[] {
  return Object.values(EX).filter((x) => !['squat', 'hexBar', 'bench'].includes(x.id) && (!noThrowing(k) || !itemThrows({ id: x.id }))).sort((a, b) => a.name.localeCompare(b.name));
}

/** Why this can't be saved yet, or null. */
export function problem(k: LevelKey, l: SavedLevel): string | null {
  const titles = l.steps.map((s) => s.title.trim().toLowerCase());
  if (!l.steps.length) return 'Add at least one step.';
  if (titles.some((t) => !t)) return 'Give every step a name.';
  if (new Set(titles).size < titles.length) return 'Two steps have the same name. Change one.';
  if (l.steps.some((s) => !s.items.length)) return 'Every step needs at least one exercise. Remove the empty one or add to it.';
  if (l.steps.some((s) => s.items.some((x) => (x.name !== undefined || !x.id || !EX[x.id]) && !x.name?.trim()))) return 'Give every exercise a name.';
  if (!noThrowing(k)) return null;
  const bad = l.steps.flatMap((s) => [...(saysThrowing(s.title) || ordersThrowing(s.note) ? [s.title] : []), ...s.items.filter(itemThrows).map((x) => x.name || EX[x.id!]?.name || '')])[0]
    ?? (ordersThrowing(l.say) ? 'What he reads first' : undefined);
  return bad ? `\u201c${bad}\u201d reads like throwing. A ${k} is a no-throwing day, so it can\u2019t go here.` : null;
}

/** A plan from the app, in the form a coach edits. */
export function toSaved(plan: Plan): SavedLevel {
  return {
    say: plan.say.join('\n'),
    steps: plan.blocks.map((b) => ({
      title: b.title, note: b.note ?? '',
      items: b.items.map((x) => {
        const base = EX[x.id];
        return { id: x.id, ...(x.name !== base?.name && { name: x.name }), ...(x.dose !== base?.dose && { dose: x.dose }), ...(x.how !== base?.how && { how: x.how }), ...(x.part && { part: x.part }) };
      }),
    })),
  };
}

/** What he sees. Exercises the app no longer has drop out, and throwing never gets through on a 4 or 5. */
export function toBlocks(k: LevelKey, l: SavedLevel): Block[] {
  return l.steps.map((s, i) => ({
    title: s.title, note: s.note || undefined,
    items: s.items.flatMap((x, j): Exercise[] => {
      if (noThrowing(k) && itemThrows(x)) return [];
      if (!x.id) return [{ id: `own-${k}-${i}-${j}`, name: x.name ?? '', dose: x.dose || undefined, how: x.how ?? '', why: '' }];
      const base = EX[x.id];
      // One a coach added on the Exercise videos page: its id brings its video along.
      if (!base) return x.name ? [{ id: x.id, name: x.name, dose: x.dose || undefined, how: x.how ?? '', why: '' }] : [];
      return [{ ...base, part: x.part, ...(x.name !== undefined && { name: x.name }), ...(x.dose !== undefined && { dose: x.dose }), ...(x.how !== undefined && { how: x.how }) }];
    }),
  })).filter((b) => b.items.length > 0);
}
export const sayLines = (l: SavedLevel) => l.say.split('\n').map((x) => x.trim()).filter(Boolean);

// ---------------------------------------------------------------------------
// Server

async function loadRows(sb: SupabaseClient): Promise<LevelRow[]> {
  return (must(await sb.from('plan_levels').select('level, data, by_name, updated_at')) ?? []) as LevelRow[];
}
const CACHE = 'plan.levels';
function cached(): LevelRow[] {
  try { const x = JSON.parse(localStorage.getItem(CACHE) ?? '[]'); return Array.isArray(x) ? x : []; } catch { return []; }
}

/** The team's saved numbers, with the last copy kept on the phone for when there is no signal. */
export function usePlanLevels(getClient: (() => Promise<SupabaseClient>) | null): { rows: LevelRow[]; levels: Levels; reload: () => Promise<void> } {
  const [rows, setRows] = useState<LevelRow[]>(cached);
  const reload = useCallback(async () => {
    if (!getClient) return;
    const r = await loadRows(await getClient());
    setRows(r);
    localStorage.setItem(CACHE, JSON.stringify(r));
  }, [getClient]);
  useEffect(() => {
    const go = () => { if (document.visibilityState !== 'hidden') void reload().catch(() => undefined); };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [reload]);
  return { rows, levels: Object.fromEntries(rows.map((r) => [r.level, r.data])), reload };
}

/** Saves one number for the whole team, or puts the built-in plan back (null). `was` is the copy this coach started from. */
export async function saveLevel(sb: SupabaseClient, level: LevelKey, data: SavedLevel | null, was: string | null): Promise<void> {
  const now = must(await sb.from('plan_levels').select('by_name, updated_at').eq('level', level).maybeSingle()) as Pick<LevelRow, 'by_name' | 'updated_at'> | null;
  if ((now?.updated_at ?? null) !== was) throw new Error(`${now?.by_name || 'Another coach'} changed this while you were editing. Cancel to see the new version.`);
  if (!data) { must(await sb.from('plan_levels').delete().eq('level', level)); return; }
  const bad = problem(level, data);
  if (bad) throw new Error(bad);
  const { data: s } = await sb.auth.getSession();
  const me = must(await sb.from('coaches').select('name, is_owner').eq('user_id', s.session?.user.id ?? '').maybeSingle()) as { name: string; is_owner: boolean } | null;
  const team = must(await sb.rpc('coach_team')) as string;
  must(await sb.from('plan_levels').upsert({ team_id: team, level, data, by_name: (me?.is_owner ? OWNER_NAME : me?.name ?? '').slice(0, 60), updated_at: new Date().toISOString() }, { onConflict: 'team_id,level' }));
}
