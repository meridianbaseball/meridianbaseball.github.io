// Arm health at a glance, from his own check-ins: plain rules, no AI, no score. Never a clearance or a diagnosis.
// Thresholds match the player app's arm care versions (1 to 2 full, 3 light, 4 to 5 recovery; saved as 0 to 10, see armScale.ts) and the
// readiness rule (2 above his usual, from 3 up, repeats the last outing). Draft thresholds for the athletic trainer to approve.
import { shown } from './armScale';
import type { CheckIn, Concern } from '../types';

export type ArmStatus = 'stop' | 'trainer' | 'easy' | 'light' | 'full' | 'unknown';
export interface ArmHealth {
  status: ArmStatus;
  /** What to do, most important first. */
  todo: string;
  latest: { date: string; scale: number | null; flag: string } | null;
  usual: number | null;
  checkins7: number;
  avg7: number | null;
  areas: Array<[string, number]>;
}

const DAY = 86400000;
const daysFrom = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const hurt = (c: CheckIn) => c.flag === 'pain' || c.flag === 'restriction' || c.armFeel === 'pain' || c.restriction === 'yes';

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function armHealth(checkins: readonly CheckIn[], concerns: readonly Concern[], today: string): ArmHealth {
  const before = checkins.filter((c) => c.date <= today && c.timing !== 'after').sort((a, b) => a.at.localeCompare(b.at));
  const last = before.at(-1) ?? null;
  const prev = before.length > 1 ? before[before.length - 2] : null;
  const scaled = before.filter((c) => typeof c.armScale === 'number');
  const usual = last && scaled.filter((c) => c.date < last.date).length >= 3 ? median(scaled.filter((c) => c.date < last.date).map((c) => c.armScale as number)) : null;
  const week = scaled.filter((c) => daysFrom(c.date, today) < 7);
  const avg7 = week.length ? Math.round((week.reduce((n, c) => n + shown(c.armScale as number), 0) / week.length) * 10) / 10 : null;
  const counts = new Map<string, number>();
  for (const c of before.filter((x) => daysFrom(x.date, today) < 14)) for (const a of c.areas ?? []) counts.set(a, (counts.get(a) ?? 0) + 1);
  const base = {
    latest: last ? { date: last.date, scale: last.armScale ?? null, flag: last.flag ?? '' } : null,
    usual, checkins7: new Set(before.filter((c) => daysFrom(c.date, today) < 7).map((c) => c.date)).size, avg7,
    areas: [...counts].sort((a, b) => b[1] - a[1]),
  };
  const s = (x: CheckIn | null) => (x && typeof x.armScale === 'number' ? x.armScale : null);

  if (concerns.some((c) => c.blocking && !c.resolvedAt)) return { ...base, status: 'stop', todo: 'Open hold: no throwing until the athletic trainer clears him.' };
  if (last && hurt(last) && daysFrom(last.date, today) <= 1) return { ...base, status: 'stop', todo: 'Pain or a restriction at his last check-in: no throwing, athletic trainer today.' };
  if (!last || daysFrom(last.date, today) > 3) return { ...base, status: 'unknown', todo: last ? `No check-in for ${daysFrom(last.date, today)} days. Ask him to check in so his plan adjusts.` : 'No check-ins yet. His plan adjusts once he checks in.' };
  const n = s(last);
  if (n !== null && n >= 5 && (s(prev) ?? 0) >= 5) return { ...base, status: 'trainer', todo: 'Sore at two check-ins in a row: athletic trainer before he throws again.' };
  if (n !== null && n >= 5) return { ...base, status: 'easy', todo: 'Sore: recovery day, no throwing and no bands. Two easy throwing days before his full plan is back.' };
  if (n !== null && n >= 3 && usual !== null && n >= usual + 2) return { ...base, status: 'light', todo: `Above his usual ${shown(usual)}: lightest band, repeat his last outing. Two in a row goes to the trainer.` };
  if (n !== null && n >= 3) return { ...base, status: 'light', todo: 'Tired or tight: lightest band, easy catch play, no hard throws.' };
  return { ...base, status: 'full', todo: 'Feeling normal: full plan.' };
}
