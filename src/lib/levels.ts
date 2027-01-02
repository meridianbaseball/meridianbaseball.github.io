// Where his number sits beside high school, college and pro pitchers. Plain comparison, no score, no total, no predicted velocity.
// Level numbers: Tread Athletics' free Metric Analysis Tool, sent by RJ on Jan 1 2027. Tread says they come from a sampling of over
// 400 athletes, and that its standard is its own advice for top arms at each level. Not a study, and not proof of cause.
// Arm soreness, body weight and arm strength are never compared. Barbell bench is left out because Tread's is a dumbbell lift.
import { best } from './testDay';
import type { TestDay } from '../types';
import type { LiftLog } from './lifts';
import type { BullpenSummary, TestSummary } from './playerApp';

export type LevelId = 'hs' | 'college' | 'pro';
export const LEVELS: Array<{ id: LevelId; label: string }> = [{ id: 'hs', label: 'High school' }, { id: 'college', label: 'College' }, { id: 'pro', label: 'Pro' }];
/** 20th, 50th and 80th percentile, then Tread's own standard. */
export interface LevelNums { p20: number; p50: number; p80: number; mark: number }
const n = (p20: number, p50: number, p80: number, mark: number): LevelNums => ({ p20, p50, p80, mark });

export type NumberId = 'squat' | 'hexBar' | 'pushFt' | 'jumpIn' | 'sideIn' | 'chinUps' | 'fastball';
export interface NumberDef {
  id: NumberId;
  label: string;
  unit: string;
  /** Ends of the bar, the same at every level so the ticks move when the level changes. */
  lo: number;
  hi: number;
  levels: Record<LevelId, LevelNums>;
}
export const NUMBERS: NumberDef[] = [
  { id: 'squat', label: 'Squat, 5 reps', unit: 'lb', lo: 50, hi: 410, levels: { hs: n(150, 225, 300, 300), college: n(225, 275, 350, 365), pro: n(245, 300, 350, 365) } },
  { id: 'hexBar', label: 'Hex bar deadlift, 5 reps', unit: 'lb', lo: 50, hi: 510, levels: { hs: n(200, 275, 350, 365), college: n(325, 375, 450, 450), pro: n(345, 400, 450, 450) } },
  { id: 'pushFt', label: 'Med ball push', unit: 'ft', lo: 25, hi: 68, levels: { hs: n(40, 48, 55, 50), college: n(44, 50, 58, 57), pro: n(46, 52, 60, 58) } },
  { id: 'jumpIn', label: 'Broad jump', unit: 'in', lo: 60, hi: 126, levels: { hs: n(88, 103, 116, 114), college: n(98, 108, 116, 116), pro: n(100, 110, 116, 116) } },
  { id: 'sideIn', label: 'Side jump', unit: 'in', lo: 45, hi: 91, levels: { hs: n(65, 74, 80, 82), college: n(73, 79, 83, 86), pro: n(74, 80, 85, 86) } },
  { id: 'chinUps', label: 'Chin-ups', unit: 'reps', lo: 0, hi: 20, levels: { hs: n(3, 6, 15, 15), college: n(5, 8, 15, 15), pro: n(5, 8, 15, 15) } },
  { id: 'fastball', label: 'Top fastball, full effort bullpen', unit: 'mph', lo: 55, hi: 98, levels: { hs: n(68, 77, 84, 91), college: n(80, 83, 91, 94), pro: n(87, 91, 94, 95) } },
];

export type How = 'measured' | 'entered' | 'calculated';
export const HOW_WORD: Record<How, string> = { measured: 'Measured', entered: 'Entered by hand', calculated: 'Worked out from a set of 3 or 4' };
export interface Result { value: number; day: string; how: How }
export type Results = Partial<Record<NumberId, Result>>;

/** What a set of 3 to 5 is worth at 5 reps: the same Epley line as the estimated max. A set of 5 is just its weight. */
export const atFive = (weight: number, reps: number) => (reps === 5 ? weight : Math.floor((weight * (1 + reps / 30)) / (1 + 5 / 30)));

/** A bullpen counts as full effort only when every card that day was set to 95% or more. */
export function fullEffort(effort: string): boolean {
  const xs = effort.match(/\d+/g)?.map(Number) ?? [];
  return xs.length > 0 && xs.every((x) => x >= 95 && x <= 100);
}

type TestLike = Pick<TestSummary, 'day' | 'jumpIn' | 'pushFt' | 'sideIn' | 'chinUps'>;
export const fromTestDay = (t: TestDay): TestLike => ({ day: t.date, jumpIn: best(t.jumpIn), pushFt: best(t.pushFt), sideIn: best(t.sideIn), chinUps: best(t.chinUps) });

/** His latest result for each number: the best from the most recent day he has one. */
export function latestResults(tests: readonly TestLike[], lifts: readonly LiftLog[], pens: readonly Pick<BullpenSummary, 'date' | 'effort' | 'highMph'>[]): Results {
  const out: Results = {};
  const put = (id: NumberId, r: Result) => {
    const cur = out[id];
    if (!cur || r.day > cur.day || (r.day === cur.day && r.value > cur.value)) out[id] = r;
  };
  for (const t of tests) for (const k of ['jumpIn', 'pushFt', 'sideIn', 'chinUps'] as const) { const v = t[k]; if (v) put(k, { value: v, day: t.day, how: 'measured' }); }
  for (const l of lifts) if (l.lift === 'squat' || l.lift === 'hexBar') put(l.lift, { value: atFive(Number(l.weight_lb), l.reps), day: l.day, how: l.reps === 5 ? 'entered' : 'calculated' });
  for (const b of pens) if (b.highMph && fullEffort(b.effort)) put('fastball', { value: b.highMph, day: b.date, how: 'measured' });
  return out;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const gap = (x: number, unit: string) => `${r1(x)} ${unit === 'reps' && r1(x) === 1 ? 'rep' : unit}`;
export interface Standing { place: string; next: string }
/** Which group he is in at that level, and what comes next. */
export function standing(def: NumberDef, level: LevelId, value: number): Standing {
  const l = def.levels[level];
  const place = value >= l.p80 ? 'Top fifth' : value >= l.p50 ? 'Past the middle' : value >= l.p20 ? 'Under the middle' : 'Building';
  // Fastball gets no "to go": nobody should throw harder today to close a gap on a screen.
  const next = value >= l.mark ? 'At the mark.' : def.id === 'fastball' ? '' : value < l.p50 ? `${gap(l.p50 - value, def.unit)} to the middle.` : `${gap(l.mark - value, def.unit)} to the mark.`;
  return { place, next };
}
