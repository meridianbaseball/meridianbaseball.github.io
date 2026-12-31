// One pitcher's place in the throwing program, from the coach phone's records.
import type { LabDB } from '../db';
import type { Athlete } from '../types';
import { plus, rampFromRecords, type Ramp } from './ramp';

/** What is on record for the last 14 days, and throwing days since a coach placed him. */
export interface RecentThrowing { days: number; pens: number; most: number; since: number }

export async function programFor(db: LabDB, a: Athlete, today: string): Promise<{ athlete: Athlete; road: Ramp; recent: RecentThrowing }> {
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
  return {
    athlete: a,
    road: rampFromRecords(today, { sessions, other, checkins, concerns, start }),
    recent: { days: [...days].filter((d) => d >= from && d <= today).length, pens: recentPens.length, most: Math.max(0, ...recentPens.map(([, n]) => n)), since: start ? [...days].filter((d) => d >= start.from && d <= today).length : 0 },
  };
}
