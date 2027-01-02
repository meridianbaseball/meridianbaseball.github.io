// The exercise list the coaches edit: pre throw, throwing, post throw, and pre and post game for pitchers. The app starts from the lists in plans.ts
// and lays the team's changes over them, so a rename, a new video, an added move or a deleted one reaches every player.
// Names and videos belong to the exercise, so they follow it into every section. Adding and deleting is per section.
import { createContext, useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EX, AFTER_DAILY, OTHER_WAYS, armWarmup, waysFor, type Block, type Exercise, type Plan } from './plans';
import { DEFAULT_VIDEOS, loadVideos, saveVideo, youtubeId, type Videos } from './videos';

export type Section = 'pre' | 'throw' | 'post' | 'game' | 'postgame';
export interface Edit { section: Section | 'all'; exercise_id: string; name: string | null; dose: string; added: boolean; removed: boolean; created_at?: string }

/** Each move, then the other ways to do it. */
const withAlts = (xs: Exercise[]) => xs.flatMap((x) => [x, ...waysFor(x).map((id) => EX[id])]);
const PRE = [...withAlts(armWarmup), EX.firmFrontLeg];
const POST = withAlts(AFTER_DAILY.items);
/** A whole routine to watch on game day, not a step of its own. */
export const ROUTINE: Exercise = { id: 'startRoutine', name: 'Trevor Bauer\u2019s routine', why: '', how: '' };
export const SECTIONS: Array<{ id: Section; title: string; hint: string; base: Exercise[] }> = [
  { id: 'pre', title: 'Pre throw', hint: 'Every day he throws.', base: PRE },
  { id: 'throw', title: 'Throwing', hint: 'Counts and effort come from the throwing program. Deleting one takes those throws out of every player\u2019s day.', base: [EX.easyCatch, EX.catchPlay, EX.pen, EX.maxLongToss, EX.penArm] },
  { id: 'post', title: 'Post throw', hint: 'After he throws, every throwing day.', base: POST },
  { id: 'game', title: 'Pre game, pitchers', hint: 'Players see it on game days, under Starting today.', base: [ROUTINE, ...PRE] },
  { id: 'postgame', title: 'Post game, pitchers', hint: 'Players see it on game days, under Pitched today. One light set of the arm moves.', base: POST },
];
/** When a move only comes up on some days. */
export const WHEN: Partial<Record<Section, Record<string, string>>> = {
  pre: { firmFrontLeg: 'Wednesday and Saturday', reverseThrowBall: 'His choice instead of the band' },
  throw: { easyCatch: 'Catch days', catchPlay: 'Bullpen days, before the mound', pen: 'Bullpen days', maxLongToss: 'Long toss Saturdays in February', penArm: 'After long toss' },
  post: { elbowBands: 'If he has J-bands, instead of Turn-over curls', barHang: 'If he has a pull-up bar, instead of the dumbbell hold' },
  postgame: { elbowBands: 'If he has J-bands, instead of Turn-over curls', barHang: 'If he has a pull-up bar, instead of the dumbbell hold' },
  game: { reverseThrowBall: 'His choice instead of the band', startRoutine: 'The whole routine, to watch' },
};

/** What the coach reads under a name: when it comes up, or what it stands in for. */
export function whenFor(s: Section, id: string, edits: Edit[]): string {
  const of = Object.keys(OTHER_WAYS).find((k) => OTHER_WAYS[k].includes(id));
  return WHEN[s]?.[id] ?? (of ? `Another way to do ${nameOf(edits, of, EX[of].name)}` : '');
}

export const newId = () => `own-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const rowFor = (edits: Edit[], s: Edit['section'], id: string) => edits.find((e) => e.section === s && e.exercise_id === id);
export const isRemoved = (edits: Edit[], s: Section, id: string) => !!rowFor(edits, s, id)?.removed;
export const nameOf = (edits: Edit[], id: string, fallback: string) => rowFor(edits, 'all', id)?.name ?? edits.find((e) => e.exercise_id === id && e.added && e.name)?.name ?? fallback;
/** One a coach added and has since deleted from every section. It leaves the sore days too. */
const goneEverywhere = (edits: Edit[], id: string) => { const mine = edits.filter((e) => e.exercise_id === id && e.added); return mine.length > 0 && mine.every((e) => e.removed); };

/** Moves a coach added to this section, oldest first. */
export function addedTo(edits: Edit[], s: Section): Exercise[] {
  return edits.filter((e) => e.section === s && e.added && !e.removed).sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))
    .map((e) => ({ id: e.exercise_id, name: e.name!, dose: e.dose || undefined, how: '', why: '' }));
}
/** What the coach's page lists for a section, and what was deleted from it. */
export function sectionList(edits: Edit[], s: Section): { on: Exercise[]; off: Exercise[] } {
  const base = SECTIONS.find((x) => x.id === s)!.base.map((x) => ({ ...x, name: nameOf(edits, x.id, x.name) }));
  const gone = edits.filter((e) => e.section === s && e.added && e.removed).map((e) => ({ id: e.exercise_id, name: e.name!, dose: e.dose || undefined, how: '', why: '' }));
  return { on: [...base.filter((x) => !isRemoved(edits, s, x.id)), ...addedTo(edits, s)], off: [...base.filter((x) => isRemoved(edits, s, x.id)), ...gone] };
}

const SECTION_OF: Record<string, Section> = { 'Warm up': 'pre', Throw: 'throw', 'After you throw': 'post', 'Arm work': 'post', 'Arm care': 'post', 'Loosen up': 'post' };

/** One block with the team's changes. Null when nothing is left in it. */
export function editBlock<B extends Block>(b: B, edits: Edit[], s: Section | null, opts: { remove?: boolean; add?: boolean } = {}): B | null {
  const { remove = true, add = true } = opts;
  const kept = b.items.filter((x) => !(s && remove && isRemoved(edits, s, x.id)) && !goneEverywhere(edits, x.id)).map((x) => {
    const alt = x.alt && s && remove && isRemoved(edits, s, x.alt) ? undefined : x.alt;
    // A step with its own wording, such as the bullpen before a start, keeps it.
    const own = EX[x.id] && x.name !== EX[x.id].name && x.id !== 'wristCurls';
    const all = OTHER_WAYS[x.id]; const ways = all && s && remove && all.some((id) => isRemoved(edits, s, id)) ? all.filter((id) => !isRemoved(edits, s, id)) : x.ways;
    return { ...x, alt, ...(ways && { ways }), name: own ? x.name : nameOf(edits, x.id, x.name) };
  });
  const more = s && add ? addedTo(edits, s).map((x) => ({ ...x, part: kept.at(-1)?.part })) : [];
  const items = [...kept, ...more];
  if (b.items.length && !items.length) return null;
  // The minutes were for the original list.
  const changed = more.length > 0 || kept.length !== b.items.length;
  const note = changed && b.note ? b.note.replace(/^About \d+( to \d+)? minutes(, |\. ?|$)/, '').replace(/^./, (c) => c.toUpperCase()) || undefined : b.note;
  return { ...b, note, items };
}

/**
 * A day with the team's changes. `regular` is a normal arm on the regular plan: only then do added moves show and can throwing be
 * taken out. On a sore or easy day back, deleted warm-up and arm moves are gone too, but the throwing steps stay as they are.
 */
export function applyEdits(plan: Plan, edits: Edit[], regular: boolean): Plan {
  if (!edits.length || plan.stop) return plan;
  const blocks = plan.blocks.flatMap((b) => {
    const s = SECTION_OF[b.title] ?? null;
    const out = editBlock(b, edits, s, { remove: regular || s !== 'throw', add: regular });
    return out ? [out] : [];
  });
  return { ...plan, blocks };
}

export const EditsContext = createContext<Edit[]>([]);

const COLS = 'section, exercise_id, name, dose, added, removed, created_at';
export async function loadEdits(sb: SupabaseClient): Promise<Edit[]> {
  const { data, error } = await sb.from('team_exercises').select(COLS);
  if (error) throw new Error(error.message);
  return (data ?? []) as Edit[];
}
async function put(sb: SupabaseClient, e: Edit): Promise<void> {
  const team = await sb.rpc('coach_team');
  if (team.error) throw new Error(team.error.message);
  const { created_at: _, ...row } = e;
  const { error } = await sb.from('team_exercises').upsert({ team_id: team.data, ...row });
  if (error) throw new Error(error.message);
}
const BAD_LINK = 'Paste a link from youtube.com or youtu.be.';
/** Name first, video second. The link is checked before anything is saved. */
export async function saveMove(sb: SupabaseClient, edits: Edit[], s: Section, id: string, d: { name: string; url: string; dose: string }, original?: string): Promise<void> {
  const url = d.url.trim();
  if (url && !youtubeId(url)) throw new Error(BAD_LINK);
  const name = d.name.trim();
  if (!name) throw new Error('Give it a name.');
  if (original !== undefined) {
    if (name !== nameOf(edits, id, original)) await put(sb, { section: 'all', exercise_id: id, name: name === original ? null : name, dose: '', added: false, removed: false });
  } else {
    await put(sb, { section: s, exercise_id: id, name, dose: d.dose.trim(), added: true, removed: false });
    // The same added move can sit in more than one section: its name follows, its reps stay per section.
    for (const e of edits) if (e.added && e.exercise_id === id && e.section !== s && e.name !== name) await put(sb, { ...e, name });
  }
  // Blank, or the video the app came with, means no pick of his own.
  await saveVideo(sb, id, url && url !== DEFAULT_VIDEOS[id] ? url : null);
}
/** A new name from the plan page: the same name the exercise page would save, wherever this exercise is used. */
export async function renameEverywhere(sb: SupabaseClient, edits: Edit[], id: string, name: string): Promise<void> {
  if (EX[id]) await put(sb, { section: 'all', exercise_id: id, name: name === EX[id].name ? null : name, dose: '', added: false, removed: false });
  else for (const e of edits.filter((x) => x.exercise_id === id && x.added)) await put(sb, { ...e, name });
}
/** Deleting keeps the row, so a coach can put it back. */
export async function setRemoved(sb: SupabaseClient, edits: Edit[], s: Section, id: string, removed: boolean): Promise<void> {
  const row = rowFor(edits, s, id);
  await put(sb, { section: s, exercise_id: id, name: row?.name ?? null, dose: row?.dose ?? '', added: row?.added ?? false, removed });
}

export interface Moves { videos: Videos; edits: Edit[]; error: string; loaded: boolean; reload: () => Promise<void> }
const cached = <T,>(k: string, none: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? none; } catch { return none; } };
/** The team's videos and exercise changes, with whichever client this page signs in with. Loads again each time the app comes back to the front. */
export function useMoves(getClient: (() => Promise<SupabaseClient>) | null): Moves {
  const [videos, setVideos] = useState<Videos>(() => cached('exercise.videos', {}));
  const [edits, setEdits] = useState<Edit[]>(() => cached('exercise.edits', []));
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    if (!getClient) return;
    try {
      const sb = await getClient();
      // Apart, so one failing never hides the other.
      const [v, e] = await Promise.allSettled([loadVideos(sb), loadEdits(sb)]);
      if (v.status === 'fulfilled') { setVideos(v.value); localStorage.setItem('exercise.videos', JSON.stringify(v.value)); }
      if (e.status === 'fulfilled') { setEdits(e.value); localStorage.setItem('exercise.edits', JSON.stringify(e.value)); }
      const bad = [v, e].find((x) => x.status === 'rejected') as PromiseRejectedResult | undefined;
      setError(bad ? (bad.reason as Error).message : '');
      setLoaded(!bad);
    } catch (e) { setError((e as Error).message); }
  }, [getClient]);
  useEffect(() => {
    void reload();
    const on = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [reload]);
  return { videos, edits, error, loaded, reload };
}
