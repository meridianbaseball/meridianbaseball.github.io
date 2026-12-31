// Lift benchmarks: where he is and where he is going on three lifts, as a multiple of his body weight. Plain arithmetic.
// Top goals are the 4app baselines RJ picked (bench 1.5x, squat 2x, deadlift 2.5x). The steps on the way are Claude's draft
// for the strength coach. No study ties a bench number to pitching, and the evidence for the others in pitchers is thin.
// Never a velocity promise, never a body weight goal, never in rankings.
export type LiftId = 'squat' | 'hexBar' | 'bench';
export interface Lift { id: LiftId; label: string; steps: number[] }
export const LIFTS: Lift[] = [
  { id: 'squat', label: 'Squat', steps: [1, 1.25, 1.5, 1.75, 2] },
  { id: 'hexBar', label: 'Hex bar deadlift', steps: [1.25, 1.5, 1.75, 2, 2.25, 2.5] },
  { id: 'bench', label: 'Bench press', steps: [0.75, 1, 1.25, 1.5] },
];
export const REPS = [3, 4, 5];
export interface LiftLog { id: string; player_id: string; day: string; lift: LiftId; weight_lb: number; reps: number; created_at: string }

const down5 = (x: number) => Math.floor(x / 5) * 5;
/** Estimated one-rep max from a set of 3 to 5 (Epley: weight x (1 + reps / 30)), rounded down to 5 lb. Nobody tests a true max. */
export const estMax = (weight: number, reps: number) => down5(weight * (1 + reps / 30));

export interface LiftView {
  lift: Lift;
  goalX: number;
  /** Pounds, once his body weight is known. */
  goalLb: number | null;
  /** From the last day he logged it. */
  now: number | null;
  nowDay: string | null;
  first: number | null;
  /** The next step up. Null with no body weight, or once he is at the goal. */
  next: { x: number; lb: number } | null;
  done: boolean;
  /** Best estimate each day, oldest first. */
  trend: Array<{ day: string; value: number }>;
}
export function liftView(lift: Lift, all: readonly LiftLog[], bodyLb: number | null): LiftView {
  const days = new Map<string, number>();
  for (const l of all) if (l.lift === lift.id) days.set(l.day, Math.max(days.get(l.day) ?? 0, estMax(Number(l.weight_lb), l.reps)));
  const trend = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, value]) => ({ day, value }));
  const last = trend.at(-1) ?? null;
  const goalX = lift.steps[lift.steps.length - 1];
  const now = last?.value ?? null;
  const goalLb = bodyLb ? down5(bodyLb * goalX) : null;
  const x = bodyLb ? lift.steps.find((s) => (now ?? 0) < down5(bodyLb * s)) : undefined;
  return { lift, goalX, goalLb, now, nowDay: last?.day ?? null, first: trend[0]?.value ?? null, next: x && bodyLb ? { x, lb: down5(bodyLb * x) } : null, done: goalLb !== null && now !== null && now >= goalLb, trend };
}
