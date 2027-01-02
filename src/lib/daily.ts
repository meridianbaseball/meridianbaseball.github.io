// Who did his daily work, and how arms felt after. Plain counts from his own check-offs and check-ins, for coaches only.
// A day his arm is resting (a 4 or 5, pain, or waiting on the athletic trainer) never counts as missed, and neither do Sundays.
// Soreness is never used to sort or rank anyone.
import type { SupabaseClient } from '@supabase/supabase-js';
import { SECTIONS } from '../plan/moves';
import { armState, type Entry, type Hold } from './soreness';
import { shift, type ArmCareLog, type ThrowLog } from './logs';
import { must, type RemoteCheckin, type RemotePlayer } from './playerApp';

export type Metric = 'care' | 'warm' | 'throw' | 'checkin';
export const METRICS: Array<{ id: Metric; label: string }> = [
  { id: 'care', label: 'Arm care' }, { id: 'warm', label: 'Warm up' }, { id: 'throw', label: 'Throwing' }, { id: 'checkin', label: 'Check-in' },
];
/** Warm up and throwing follow the day's plan, so they are counts, never "of". More throwing is not better. */
export const hasGoal = (m: Metric) => m === 'care' || m === 'checkin';

/** all, some or nothing checked off; rest = not on his list that day; open = today, still going; before = had not started. */
export type Mark = 'all' | 'some' | 'none' | 'rest' | 'open' | 'before';

export interface Mine { care: ArmCareLog[]; checkins: RemoteCheckin[]; throws: ThrowLog[]; hold?: Hold | null }

const START_TITLE = 'Starting today?';
const CARE_TITLES = new Set(['After you throw', 'Arm work', 'Arm care', 'Loosen up', 'Pitched today?']);
// Whatever the post throw list holds now, so a new routine counts without a change here.
const CARE_IDS = new Set(SECTIONS.find((s) => s.id === 'post')!.base.map((x) => x.id));
const split = (k: string): [string, string] => { const i = k.lastIndexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };
/** Arm care steps by name, and a step a coach named himself when it holds the arm moves. */
function careTitles(r: ArmCareLog): Set<string> {
  const out = new Set((r.parts ?? []).filter((t) => CARE_TITLES.has(t)));
  for (const k of r.listed ?? []) { const [t, id] = split(k); if (t !== 'Warm up' && t !== 'Throw' && (CARE_TITLES.has(t) || CARE_IDS.has(id))) out.add(t); }
  return out;
}
const stepMark = (r: ArmCareLog, t: string): Mark => (r.parts?.includes(t) ? 'all' : r.moves?.some((k) => split(k)[0] === t) ? 'some' : 'none');

function fromRow(r: ArmCareLog, m: 'care' | 'warm' | 'throw'): Mark {
  // The athletic trainer's program is his arm care.
  if (r.role === 'trainer') return m === 'care' ? (r.done === 'none' ? 'none' : 'all') : 'rest';
  if (r.done === 'all' && !r.parts?.length) return 'all';
  // A start: the routine he did in place of the list warms him up and gets him throwing.
  if (m !== 'care') return r.parts?.includes(START_TITLE) ? 'all' : stepMark(r, m === 'warm' ? 'Warm up' : 'Throw');
  const titles = [...careTitles(r)];
  if (!titles.length) return r.listed?.length ? 'rest' : 'none';
  const all = titles.map((t) => stepMark(r, t));
  return all.includes('all') ? 'all' : all.includes('some') ? 'some' : 'none';
}

const sunday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0;
/** The first day he used the app, in what was loaded. Nothing before it counts. */
export const startedOn = (p: Mine): string | null => [...p.care.filter((x) => x.done !== 'none'), ...p.checkins, ...p.throws].map((x) => x.day).sort()[0] ?? null;
const entries = (p: Mine): Entry[] => p.checkins.map((c) => ({ date: c.day, scale: c.arm_scale, flag: c.flag, areas: c.areas }));

function resting(p: Mine, day: string, today: string): boolean {
  const open = !!p.hold?.open;
  // A hold a coach opened has no start date here, so a blank day in the last two weeks gets the benefit of the doubt.
  if (open && day >= shift(today, -14) && !p.care.some((x) => x.day === day && x.done !== 'none')) return true;
  // Cleared only from the day he was: the days he waited before that were not his to do.
  const cleared = p.hold?.cleared && p.hold.cleared <= day ? p.hold.cleared : null;
  const s = armState(entries(p), { open: open && day === today, cleared }, day).stage;
  return s === 'stop' || s === 'around' || s === 'sore';
}

export function markOn(p: Mine, m: Metric, day: string, today: string): Mark {
  const start = startedOn(p);
  if (!start || day < start) return 'before';
  const blank: Mark = sunday(day) ? 'rest' : day === today ? 'open' : 'none';
  if (m === 'checkin') return p.checkins.some((c) => c.day === day) ? 'all' : blank;
  if (m === 'throw' && p.throws.some((t) => t.day === day)) return 'all';
  const row = p.care.find((x) => x.day === day && x.done !== 'none');
  const k = row ? fromRow(row, m) : blank;
  if (k === 'all' || k === 'some') return k;
  return k === 'rest' || resting(p, day, today) ? 'rest' : blank;
}

/** Days from `from` to `to`: how many he did all of, part of, and how many it was on his list. */
export function tally(p: Mine, m: Metric, from: string, to: string, today: string): { did: number; part: number; of: number } {
  let did = 0, part = 0, of = 0;
  for (let d = from; d <= to; d = shift(d, 1)) {
    const k = markOn(p, m, d, today);
    if (k === 'all') did++;
    if (k === 'some') part++;
    if (k === 'all' || k === 'some' || k === 'none') of++;
  }
  return { did, part, of };
}

export const mondayOf = (d: string) => shift(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
/** His check-ins that week: how many, how many at 3 or more on the 1 to 5, and how many said pain. One a day, his last. */
export function armWeek(p: Mine, monday: string): { checkins: number; sore: number; pain: number } {
  const byDay = new Map<string, RemoteCheckin[]>();
  for (const c of p.checkins) if (c.day >= monday && c.day <= shift(monday, 6)) byDay.set(c.day, [...(byDay.get(c.day) ?? []), c]);
  let sore = 0, pain = 0;
  for (const cs of byDay.values()) {
    const hurt = cs.some((c) => c.flag === 'pain');
    if (hurt) pain++;
    if (hurt || (cs.at(-1)!.arm_scale ?? 0) >= 3) sore++;
  }
  return { checkins: byDay.size, sore, pain };
}

export interface Group { label: string; weeks: number; pitchers: number; checkins: number; sore: number; pain: number; throwDays: number }
/** Fewer days than this on his list and the week says nothing about habit. */
const MIN_DAYS = 4;
/** Below this many check-ins a percent would only mislead. */
export const MIN_FOR_PERCENT = 20;
/**
 * Every finished week of arm care beside his arm the week AFTER it, grouped by how many days he missed. The week after, because a
 * sore arm also makes a kid skip, and that would make skipping look worse than it is. Still a pattern, not proof.
 */
export function compare(people: Mine[], today: string): Group[] {
  const groups = [[0, 1, 'Missed 0 or 1 day'], [2, 3, 'Missed 2 or 3 days'], [4, 9, 'Missed 4 or more']].map(([lo, hi, label]) => ({ lo: lo as number, hi: hi as number, label: label as string, who: new Set<number>(), weeks: 0, checkins: 0, sore: 0, pain: 0, throwDays: 0 }));
  people.forEach((p, i) => {
    const start = startedOn(p);
    if (!start) return;
    for (let w = mondayOf(start); shift(w, 13) < today; w = shift(w, 7)) {
      const t = tally(p, 'care', w, shift(w, 6), today);
      const after = armWeek(p, shift(w, 7));
      if (t.of < MIN_DAYS || !after.checkins) continue;
      const g = groups.find((x) => t.of - t.did >= x.lo && t.of - t.did <= x.hi)!;
      g.who.add(i); g.weeks++; g.checkins += after.checkins; g.sore += after.sore; g.pain += after.pain;
      g.throwDays += tally(p, 'throw', shift(w, 7), shift(w, 13), today).did;
    }
  });
  return groups.map(({ label, weeks, who, checkins, sore, pain, throwDays }) => ({ label, weeks, pitchers: who.size, checkins, sore, pain, throwDays }));
}

/** Each arm care move: how many times it was checked, of the times it was on a list he used. Most skipped first. */
export function byMove(people: Mine[], from: string): Array<{ id: string; did: number; of: number }> {
  const out = new Map<string, { id: string; did: number; of: number }>();
  for (const p of people) for (const r of p.care) {
    if (r.day < from || r.role === 'trainer' || !r.listed?.length) continue;
    const titles = careTitles(r);
    for (const k of new Set(r.listed)) {
      const [t, id] = split(k);
      if (!titles.has(t) || stepMark(r, t) === 'none') continue;
      const x = out.get(id) ?? { id, did: 0, of: 0 };
      x.of++;
      if (r.parts?.includes(t) || r.moves?.includes(k)) x.did++;
      out.set(id, x);
    }
  }
  return [...out.values()].sort((a, b) => a.did / a.of - b.did / b.of || b.of - a.of);
}

// ---------------------------------------------------------------------------
// Server

export const WEEKS_BACK = 12;
const PAGE = 1000;
/** The server hands back 1,000 rows at most, and a full season of check-offs is more. */
async function all<T>(sb: SupabaseClient, table: string, cols: string, ids: string[], from: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += PAGE) {
    const got = must(await sb.from(table).select(cols).in('player_id', ids).gte('day', from).order('day').order(order).order('player_id').range(i, i + PAGE - 1)) as T[];
    out.push(...got);
    if (got.length < PAGE) return out;
  }
}
export type Person = Pick<RemotePlayer, 'id' | 'local_id' | 'first_name' | 'last_name' | 'positions' | 'staff' | 'arm_permission' | 'arm_hold'>;
export async function loadWork(sb: SupabaseClient, people: Person[], today: string): Promise<Map<string, Mine>> {
  const ids = people.map((p) => p.id);
  const from = shift(mondayOf(today), -7 * WEEKS_BACK);
  const [care, checkins, throws] = ids.length ? await Promise.all([
    all<ArmCareLog>(sb, 'player_armcare', '*', ids, from, 'updated_at'),
    all<RemoteCheckin>(sb, 'player_checkins', '*', ids, from, 'created_at'),
    all<ThrowLog>(sb, 'player_throws', '*', ids, from, 'created_at'),
  ]) : [[], [], []];
  return new Map(people.map((p) => [p.id, { care: care.filter((x) => x.player_id === p.id), checkins: checkins.filter((x) => x.player_id === p.id), throws: throws.filter((x) => x.player_id === p.id), hold: p.arm_hold as Hold | null | undefined }]));
}
export async function loadPeople(sb: SupabaseClient): Promise<Person[]> {
  return must(await sb.from('players').select('id, local_id, first_name, last_name, positions, staff, arm_permission, arm_hold').eq('active', true).order('first_name')) as Person[];
}
