// One pitcher's place in the throwing program, from the coach phone's records.
import type { LabDB } from '../db';
import type { Athlete } from '../types';
import { plus, rampFromRecords, type Ramp } from './ramp';

/** What is on record for the last 14 days, and throwing days since a coach placed him. */
export interface RecentThrowing { days: number; pens: number; most: number; since: number }

/** Days with nothing recorded before the app asks again (coach's choice of number; Claude's draft). */
export const GAP_DAYS = 14;
/** Ask where he starts once, when he is new with no bullpen on record (RJ, Dec 31), and again after a long gap. Never while he is stopped. */
export type Ask = { why: 'new' } | { why: 'gap'; since: string } | null;
export function askStart(track: Athlete['track'], throwDays: readonly string[], pens: number, today: string, stopped: boolean): Ask {
  if (stopped) return null;
  if (!track?.start && !track?.okOn && pens === 0) return { why: 'new' };
  const last = [...throwDays, track?.start?.from ?? '', track?.okOn ?? ''].filter((d) => d && d <= today).sort().at(-1);
  return last && plus(last, GAP_DAYS) < today ? { why: 'gap', since: last } : null;
}

export async function programFor(db: LabDB, a: Athlete, today: string): Promise<{ athlete: Athlete; road: Ramp; recent: RecentThrowing; ask: Ask }> {
  const [sessions, pitches, other, checkins, concerns] = await Promise.all([
    db.sessions.where('athleteId').equals(a.id).toArray(),
    db.pitches.where('athleteId').equals(a.id).toArray(),
    db.otherThrows.where('athleteId').equals(a.id).toArray(),
    db.checkins.where('athleteId').equals(a.id).toArray(),
    db.concerns.where('athleteId').equals(a.id).toArray(),
  ]);
  const pens = new Map<string, number>();
  const add = (d: string, n: number) => pens.set(d, (pens.get(d) ?? 0) + n);
  for (const p of pitches) add(p.date, 1);
  for (const o of other) if (o.kind === 'outing') add(o.date, o.count);
  const days = new Set([...pens.keys(), ...other.map((o) => o.date)]);
  const from = plus(today, -13);
  const recentPens = [...pens].filter(([d]) => d >= from && d <= today);
  const start = a.track?.start;
  const road = rampFromRecords(today, { sessions, other, checkins, concerns, start });
  return {
    athlete: a,
    road,
    ask: askStart(a.track, [...days], pens.size, today, road.state === 'stopped'),
    recent: { days: [...days].filter((d) => d >= from && d <= today).length, pens: recentPens.length, most: Math.max(0, ...recentPens.map(([, n]) => n)), since: start ? [...days].filter((d) => d >= start.from && d <= today).length : 0 },
  };
}
