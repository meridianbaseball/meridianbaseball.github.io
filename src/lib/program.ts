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

/** Everything the page needs, from pitches by bullpen day, other throwing days and his road. The coach phone and the coach view share it. */
export interface Place { road: Ramp; recent: RecentThrowing; ask: Ask }
export function placeOf(track: Athlete['track'], pens: ReadonlyMap<string, number>, otherDays: readonly string[], road: Ramp, today: string): Place {
  const days = [...new Set([...pens.keys(), ...otherDays])].filter((d) => d <= today);
  const from = plus(today, -13);
  const recentPens = [...pens].filter(([d]) => d >= from && d <= today);
  const since = track?.start?.from;
  return {
    road,
    ask: askStart(track, days, pens.size, today, road.state === 'stopped'),
    recent: { days: days.filter((d) => d >= from).length, pens: recentPens.length, most: Math.max(0, ...recentPens.map(([, n]) => n)), since: since ? days.filter((d) => d >= since).length : 0 },
  };
}

export async function programFor(db: LabDB, a: Athlete, today: string): Promise<Place & { athlete: Athlete }> {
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
  const road = rampFromRecords(today, { sessions, other, checkins, concerns, start: a.track?.start });
  return { athlete: a, ...placeOf(a.track, pens, other.map((o) => o.date), road, today) };
}

/** The same, for the other coaches' view, from what is on the server. */
export function programFromServer(p: { track?: Athlete['track']; arm_hold?: { open: boolean } | null }, r: {
  pens: ReadonlyArray<{ day: string; summary: { thrown: number } }>;
  throws: ReadonlyArray<{ day: string; kind: string; throws: number | null }>;
  checkins: ReadonlyArray<{ day: string; flag: string; arm_scale: number | null }>;
}, today: string): Place {
  const pens = new Map(r.pens.filter((x) => x.summary.thrown > 0).map((x) => [x.day, x.summary.thrown]));
  // A bullpen he logs himself counts unless that day was charted.
  for (const t of r.throws) if ((t.kind === 'bullpen' || t.kind === 'game') && t.throws && !pens.has(t.day)) pens.set(t.day, t.throws);
  const road = rampFromRecords(today, {
    sessions: [], other: [...pens.keys()].map((date) => ({ date, kind: 'outing' })),
    checkins: r.checkins.map((c) => ({ date: c.day, flag: c.flag, armScale: c.arm_scale })),
    concerns: p.arm_hold?.open ? [{ blocking: true, resolvedAt: null }] : [], start: p.track?.start,
  });
  return placeOf(p.track, pens, r.throws.map((t) => t.day), road, today);
}
