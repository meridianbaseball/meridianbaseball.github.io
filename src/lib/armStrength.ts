// Arm strength test: plain arithmetic only. Best pull counts; each pitcher is compared with his own earlier tests.
// Nothing here is a safe line, an injury prediction or a clearance. Kept out of rankings and off players' phones.
import type { ArmTest, CheckIn, PitchRecord, PitchSession, TestDay } from '../types';
import { best, round1 } from './testDay';
import { validMph } from './bullpen';
import { isFastball } from './progress';

// Two-finger grip is RJ's own measure (Dec 31 2026): no study links this exact test to injury or velocity. Closest support: middle finger
// strength alone fell 21% over a simulated 4-inning game against 5% for full grip (Mullaney 2025, 18 pitchers around age 17).
export type Move = 'back' | 'forward' | 'grip' | 'twoFinger';
export const MOVES: Move[] = ['back', 'forward', 'grip', 'twoFinger'];
export const MOVE_LABEL: Record<Move | 'raise', string> = { back: 'Rotate back', forward: 'Rotate forward', grip: 'Grip', twoFinger: 'Two-finger grip', raise: 'Raise' };
export const OTHER = { back: 'otherBack', forward: 'otherForward', grip: 'otherGrip', twoFinger: 'otherTwoFinger' } as const;
export type PullKey = Move | (typeof OTHER)[Move];
export const PULL_KEYS: PullKey[] = [...MOVES, ...MOVES.map((m) => OTHER[m])];
/** The arm raise is no longer tested. Results already saved stay stored and show on his page, but it has no boxes. */
export const hasOldRaise = (t: ArmTest) => best(t.raise) !== null;

export const BASELINE_TESTS = 3;
/** Smaller than this is called about the same. From a hanging scale study of rotate back (PMC9297343, 10 adult men):
 * smallest real change 0.9 kg on an average pull near 6 kg, about 15%. Used for the other tests too, as a draft. */
export const NOISE_PCT = 15;

const three = () => [null, null, null] as Array<number | null>;
export function blankArmTest(athleteId: string, date: string): ArmTest {
  return { id: `${athleteId}:${date}`, athleteId, date, back: three(), forward: three(), grip: three(), twoFinger: three(), otherBack: three(), otherForward: three(), otherGrip: three(), otherTwoFinger: three(), note: '', updatedAt: new Date().toISOString() };
}
export const hasPull = (t: ArmTest) => PULL_KEYS.some((k) => best(t[k]) !== null);

/** The best pull stands more than 15% above the next one: likely a jerk on the scale. */
export function jerky(xs: ReadonlyArray<number | null> = []): boolean {
  const v = xs.filter((x): x is number => typeof x === 'number' && x > 0).sort((a, b) => b - a);
  return v.length > 1 && v[0] > v[1] * (1 + NOISE_PCT / 100);
}

export interface VsUsual { now: number; usual: number | null; tests: number; pct: number | null; word: 'first' | 'same' | 'up' | 'down' }
/** His best today against the average of his last three earlier tests (fewer until he has three). */
export function vsUsual(all: readonly ArmTest[], t: ArmTest, k: PullKey | 'raise'): VsUsual | null {
  const now = best(t[k]);
  if (now === null) return null;
  const earlier = all.filter((x) => x.athleteId === t.athleteId && x.date < t.date && best(x[k]) !== null)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, BASELINE_TESTS).map((x) => best(x[k])!);
  if (!earlier.length) return { now, usual: null, tests: 0, pct: null, word: 'first' };
  const usual = earlier.reduce((n, x) => n + x, 0) / earlier.length;
  const raw = ((now - usual) / usual) * 100;
  return { now, usual: round1(usual), tests: earlier.length, pct: Math.round(raw), word: raw >= NOISE_PCT ? 'up' : raw <= -NOISE_PCT ? 'down' : 'same' };
}

/** Body weight from Test day: the latest on or before this date. */
export function weightOn(tests: readonly TestDay[], athleteId: string, date: string): { lb: number; date: string } | null {
  const t = tests.filter((x) => x.athleteId === athleteId && x.date <= date && x.weightLb).sort((a, b) => b.date.localeCompare(a.date))[0];
  return t ? { lb: t.weightLb!, date: t.date } : null;
}

export const pctOf = (a: number | null, b: number | null): number | null => (a === null || b === null || b <= 0 ? null : Math.round((a / b) * 100));

/** His top radar fastball, with the effort of that bullpen. */
export function topFastball(athleteId: string, pitches: readonly PitchRecord[], sessions: readonly PitchSession[], minEffort = 0): { mph: number; effort: string } | null {
  const effort = new Map(sessions.map((s) => [s.id, s.setup.effort]));
  let top: { mph: number; effort: string } | null = null;
  for (const p of pitches) {
    if (p.athleteId !== athleteId || !isFastball(p.pitchType) || p.mph === null || !validMph(p.mph)) continue;
    const e = effort.get(p.sessionId) ?? '';
    if (minEffort && !((parseInt(e, 10) || 0) >= minEffort)) continue;
    if (!top || p.mph > top.mph) top = { mph: p.mph, effort: e };
  }
  return top;
}

/** Days he checked in before throwing since a date, and how many were a 4 or 5 (saved as 5 or more) or pain. */
export function soreDays(checkins: readonly CheckIn[], athleteId: string, since: string): { sore: number; days: number } {
  const days = new Map<string, boolean>();
  for (const c of checkins) {
    if (c.athleteId !== athleteId || c.date < since || c.timing === 'after') continue;
    const sore = (c.armScale ?? 0) >= 5 || c.flag === 'pain' || c.armFeel === 'pain' || c.armFeel === 'sore';
    days.set(c.date, (days.get(c.date) ?? false) || sore);
  }
  return { sore: [...days.values()].filter(Boolean).length, days: days.size };
}

// RJ's theory: pitchers who are strong for how hard they throw have fewer arm problems.
export const THEORY_MIN_PITCHERS = 8;
export const THEORY_MIN_CHECKINS = 10;
export const THEORY_MIN_EFFORT = 90;

export interface TheoryRow { id: string; strength: number; sore: number; days: number }
/** Strength for his velocity: rotate back at his FIRST test as a share of body weight, divided by top fastball at 90% effort
 * or more. Starting from the first test keeps the order right: strength first, then the soreness that followed. */
export function theoryRow(athleteId: string, d: { armTests: readonly ArmTest[]; tests: readonly TestDay[]; pitches: readonly PitchRecord[]; sessions: readonly PitchSession[]; checkins: readonly CheckIn[] }): TheoryRow | null {
  const first = d.armTests.filter((t) => t.athleteId === athleteId && best(t.back) !== null).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!first) return null;
  const w = weightOn(d.tests, athleteId, first.date);
  const fb = topFastball(athleteId, d.pitches, d.sessions, THEORY_MIN_EFFORT);
  const s = soreDays(d.checkins, athleteId, first.date);
  if (!w || !fb || s.days < THEORY_MIN_CHECKINS) return null;
  return { id: athleteId, strength: best(first.back)! / w.lb / fb.mph, ...s };
}

export interface Half { pitchers: number; sorePct: number; days: number }
/** Stronger half and other half; every pitcher counts once, however often he checks in. An odd one in the middle sits out. */
export function theory(rows: readonly TheoryRow[]): { stronger: Half; other: Half } | null {
  if (rows.length < THEORY_MIN_PITCHERS) return null;
  const s = [...rows].sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
  const n = Math.floor(s.length / 2);
  const half = (xs: TheoryRow[]): Half => ({ pitchers: xs.length, days: xs.reduce((m, x) => m + x.days, 0), sorePct: Math.round((xs.reduce((m, x) => m + x.sore / x.days, 0) / xs.length) * 100) });
  return { stronger: half(s.slice(0, n)), other: half(s.slice(-n)) };
}
