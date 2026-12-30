// Velocity capacity: "engine" tests against top fastball, coach only.
//
// Theory: velocity = engine x transfer. Engine is what the body can produce (rotational med ball speed,
// body weight, jump). Transfer is how well the delivery turns that into ball speed. A pitcher whose
// fastball stands well below his engine is the first one to look at for mechanics; one whose fastball
// is at or above his engine has the most to gain from getting stronger. That is a coaching hypothesis.
//
// Two stages, plain arithmetic only:
// 1. Places (from the first test day). Within the staff, each pitcher's place on the engine tests is set
//    beside his place on top fastball. No borrowed formula, no predicted mph.
// 2. Meridian's own fit, once MIN_FIT_RECORDS full records exist (one per pitcher per season):
//    least squares on 1 or 2 of the engine measures, picked by leave-one-out error. The app shows only
//    whether his fastball sits inside, above or below the error band. It never shows a predicted mph.
//
// Every number is labelled: measured (typed on Test day, best attempt), calculated (arithmetic on measured numbers).
// Coach profiles never enter the comparison; the page shows their numbers on their own as a dry run.

import type { PitchRecord, PitchSession, TestDay } from '../types';
import { best } from './testDay';
import { sessionPoints } from './progress';

/** The test days entered on Test day. */
export type CapacityTest = TestDay;

/** Fewest pitchers with a full record before places are shown. Below this a place means little. */
export const MIN_PLACES = 8;
/** Full records (one per pitcher per season) before Meridian's own fit replaces places. */
export const MIN_FIT_RECORDS = 40;
/** Places gap, as a share of the staff, that counts as "below" or "above" his engine. A set rule. */
export const PLACE_GAP = 0.25;
/** Fastball readings count only at these efforts, so everyone is compared at near full intent. */
export const FULL_EFFORT = new Set(['90%', '100%', 'Game-like']);
/** Bullpens from this many days before a test to FB_DAYS_AFTER after it count as "his fastball then". */
export const FB_DAYS_BEFORE = 60;
export const FB_DAYS_AFTER = 21;

export type Measure = 'medBall' | 'weight' | 'jump' | 'height' | 'teeEv';
export const MEASURE_LABEL: Record<Measure, string> = {
  medBall: 'Med ball mph',
  weight: 'Body weight',
  jump: 'Jump power',
  height: 'Height',
  teeEv: 'Tee exit speed',
};

/** Calculated: body weight (lb) x broad jump (ft). An index for comparing pitchers, not watts. */
export function jumpPower(t: Pick<CapacityTest, 'weightLb' | 'jumpIn'>): number | null {
  const j = best(t.jumpIn);
  if (t.weightLb == null || j === null) return null;
  return Math.round(t.weightLb * (j / 12));
}

/** Measured values are the best attempt of the day; jump power is calculated. */
export function value(t: CapacityTest, m: Measure): number | null {
  if (m === 'medBall') return best(t.mbThrowSide);
  if (m === 'weight') return t.weightLb;
  if (m === 'jump') return jumpPower(t);
  if (m === 'teeEv') return best(t.teeEvMph);
  return t.heightIn;
}

function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The med ball weight most tests used. Speeds from other balls are never mixed in. */
export function staffBall(tests: readonly CapacityTest[]): number | null {
  const counts = new Map<number, number>();
  for (const t of tests) if (t.ballLb != null && best(t.mbThrowSide) !== null) counts.set(t.ballLb, (counts.get(t.ballLb) ?? 0) + 1);
  let top: number | null = null;
  let n = 0;
  for (const [b, c] of counts) if (c > n || (c === n && top !== null && b < top)) { top = b; n = c; }
  return top;
}

export interface Fastball { mph: number; date: string; effort: string; readings: number }

/** Highest fastball reading at 90% effort or more in bullpens near the test date. Measured. */
export function fastballNear(athleteId: string, date: string, sessions: readonly PitchSession[], pitches: readonly PitchRecord[]): Fastball | null {
  const from = addDays(date, -FB_DAYS_BEFORE);
  const to = addDays(date, FB_DAYS_AFTER);
  const mine = pitches.filter((p) => p.athleteId === athleteId && p.date >= from && p.date <= to);
  const pts = sessionPoints(sessions.filter((s) => s.athleteId === athleteId), mine).filter((p) => FULL_EFFORT.has(p.effort));
  let top: Fastball | null = null;
  let readings = 0;
  for (const p of pts) {
    readings += p.fbMph.length;
    for (const mph of p.fbMph) if (!top || mph > top.mph) top = { mph, date: p.date, effort: p.effort, readings: 0 };
  }
  return top ? { ...top, readings } : null;
}

/** A full record: engine tests on the staff ball plus a full-effort fastball near the test. */
export interface FullRecord { test: CapacityTest; fb: Fastball }

export function isComplete(t: CapacityTest, ball: number | null): boolean {
  return ball !== null && t.ballLb === ball && best(t.mbThrowSide) !== null && t.weightLb != null && best(t.jumpIn) !== null;
}

/** Each pitcher's latest complete test that has a full-effort fastball near it. */
export function latestFull(athleteIds: readonly string[], tests: readonly CapacityTest[], sessions: readonly PitchSession[], pitches: readonly PitchRecord[], ball: number | null = staffBall(tests)): Map<string, FullRecord> {
  const out = new Map<string, FullRecord>();
  for (const id of athleteIds) {
    const mine = tests.filter((t) => t.athleteId === id && isComplete(t, ball)).sort((a, b) => b.date.localeCompare(a.date));
    for (const t of mine) {
      const fb = fastballNear(id, t.date, sessions, pitches);
      if (fb) { out.set(id, { test: t, fb }); break; }
    }
  }
  return out;
}

/** Share of the others each value beats, 0 (lowest) to 1 (highest). Ties share the average place. */
export function percentiles(xs: readonly number[]): number[] {
  const n = xs.length;
  if (n < 2) return xs.map(() => 0.5);
  return xs.map((x) => {
    const below = xs.filter((y) => y < x).length;
    const equal = xs.filter((y) => y === x).length - 1;
    return (below + equal / 2) / (n - 1);
  });
}

/** 1 = highest. Ties share the better place. */
export function place(x: number, xs: readonly number[]): number {
  return xs.filter((y) => y > x).length + 1;
}

export type Reading = 'below' | 'inline' | 'above';
export const READING_TEXT: Record<Reading, string> = {
  below: 'Fastball below his engine: look at mechanics first',
  inline: 'Fastball in line with his engine',
  above: 'Fastball at or above his engine: strength is the bigger lever',
};

export interface PlaceRow {
  athleteId: string;
  engine: number; // 0..1, mean of his percentiles on med ball, weight, jump power
  fastball: number; // 0..1
  enginePlace: number;
  fastballPlace: number;
  places: Record<'medBall' | 'weight' | 'jump', number>;
  reading: Reading;
  record: FullRecord;
}

/**
 * Stage 1. Engine standing = the average of his percentiles on med ball mph, body weight and jump power,
 * weighted equally (a stated choice until Meridian's own fit can weigh them). Compared with his fastball
 * percentile among the same pitchers.
 */
export function placeRows(records: ReadonlyMap<string, FullRecord>): PlaceRow[] {
  const ids = [...records.keys()];
  if (ids.length < MIN_PLACES) return [];
  const get = (m: 'medBall' | 'weight' | 'jump') => ids.map((id) => value(records.get(id)!.test, m) as number);
  const mb = get('medBall'), wt = get('weight'), jp = get('jump');
  const fb = ids.map((id) => records.get(id)!.fb.mph);
  const pMb = percentiles(mb), pWt = percentiles(wt), pJp = percentiles(jp), pFb = percentiles(fb);
  const engine = ids.map((_, i) => (pMb[i] + pWt[i] + pJp[i]) / 3);
  return ids
    .map((id, i) => {
      const gap = pFb[i] - engine[i];
      const reading: Reading = gap <= -PLACE_GAP ? 'below' : gap >= PLACE_GAP ? 'above' : 'inline';
      return {
        athleteId: id,
        engine: engine[i],
        fastball: pFb[i],
        enginePlace: place(engine[i], engine),
        fastballPlace: place(fb[i], fb),
        places: { medBall: place(mb[i], mb), weight: place(wt[i], wt), jump: place(jp[i], jp) },
        reading,
        record: records.get(id)!,
      };
    })
    .sort((a, b) => a.enginePlace - b.enginePlace);
}

// ---------------------------------------------------------------------------
// Stage 2: Meridian's own fit

/** One record per pitcher per season (calendar year of the test): his latest complete test with a fastball. */
export function fitRecords(tests: readonly CapacityTest[], sessions: readonly PitchSession[], pitches: readonly PitchRecord[]): FullRecord[] {
  const ball = staffBall(tests);
  const sorted = tests.filter((t) => isComplete(t, ball)).sort((a, b) => a.date.localeCompare(b.date));
  const out = new Map<string, FullRecord>();
  for (const t of sorted) {
    const fb = fastballNear(t.athleteId, t.date, sessions, pitches);
    if (!fb) continue;
    const key = `${t.athleteId}|${t.date.slice(0, 4)}`;
    out.set(key, { test: t, fb });
  }
  return [...out.values()];
}

/** Ordinary least squares with an intercept. Returns null when the columns can't be separated. */
export function ols(X: readonly number[][], y: readonly number[]): number[] | null {
  const k = X[0].length + 1;
  const A = Array.from({ length: k }, () => new Array<number>(k + 1).fill(0));
  for (let r = 0; r < y.length; r++) {
    const row = [1, ...X[r]];
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) A[i][j] += row[i] * row[j];
      A[i][k] += row[i] * y[r];
    }
  }
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-9) return null;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j];
    }
  }
  return A.map((row, i) => row[k] / A[i][i]);
}

function predict(b: readonly number[], x: readonly number[]): number {
  return b[0] + x.reduce((s, v, i) => s + v * b[i + 1], 0);
}

export interface Fit {
  measures: Measure[];
  coef: number[]; // intercept first. Kept internal: the app never shows a predicted mph.
  n: number;
  looMiss: number; // calculated: typical leave-one-out miss, mph (root mean square)
  band: number; // mph either side: 2 x looMiss
}

const POOL: Measure[] = ['medBall', 'weight', 'jump', 'height', 'teeEv'];
/** Every set of 1 or 2 measures. Height and tee exit speed stay in only if they win on leave-one-out miss. */
const CANDIDATES: Measure[][] = [
  ...POOL.map((m) => [m]),
  ...POOL.flatMap((a, i) => POOL.slice(i + 1).map((b) => [a, b])),
];

/** Leave-one-out root mean square miss for one set of measures. */
export function looMiss(rows: readonly FullRecord[], measures: readonly Measure[]): number | null {
  const usable = rows.filter((r) => measures.every((m) => value(r.test, m) != null));
  if (usable.length < MIN_FIT_RECORDS) return null;
  let ss = 0;
  for (let i = 0; i < usable.length; i++) {
    const train = usable.filter((_, j) => j !== i);
    const b = ols(train.map((r) => measures.map((m) => value(r.test, m) as number)), train.map((r) => r.fb.mph));
    if (!b) return null;
    const e = usable[i].fb.mph - predict(b, measures.map((m) => value(usable[i].test, m) as number));
    ss += e * e;
  }
  return Math.sqrt(ss / usable.length);
}

/** Picks the 1- or 2-measure fit with the smallest leave-one-out miss. Height stays only if it wins. */
export function bestFit(rows: readonly FullRecord[]): Fit | null {
  let winner: Fit | null = null;
  for (const measures of CANDIDATES) {
    const miss = looMiss(rows, measures);
    if (miss === null) continue;
    if (winner && miss >= winner.looMiss) continue;
    const usable = rows.filter((r) => measures.every((m) => value(r.test, m) != null));
    const coef = ols(usable.map((r) => measures.map((m) => value(r.test, m) as number)), usable.map((r) => r.fb.mph));
    if (!coef) continue;
    winner = { measures, coef, n: usable.length, looMiss: miss, band: 2 * miss };
  }
  return winner;
}

/** Where his fastball sits against the band. Never returns the predicted number itself. */
export function bandReading(fit: Fit, rec: FullRecord): Reading | null {
  const xs = fit.measures.map((m) => value(rec.test, m));
  if (xs.some((x) => x == null)) return null;
  const resid = rec.fb.mph - predict(fit.coef, xs as number[]);
  return resid < -fit.band ? 'below' : resid > fit.band ? 'above' : 'inline';
}

/** True when his last two test days both sit outside the band on the same side: time for a video look. */
export function twiceOutside(fit: Fit, athleteId: string, tests: readonly CapacityTest[], sessions: readonly PitchSession[], pitches: readonly PitchRecord[]): Reading | null {
  const ball = staffBall(tests);
  const mine = tests.filter((t) => t.athleteId === athleteId && isComplete(t, ball)).sort((a, b) => b.date.localeCompare(a.date));
  const reads: Reading[] = [];
  for (const t of mine) {
    const fb = fastballNear(athleteId, t.date, sessions, pitches);
    if (!fb) continue;
    const r = bandReading(fit, { test: t, fb });
    if (r) reads.push(r);
    if (reads.length === 2) break;
  }
  return reads.length === 2 && reads[0] === reads[1] && reads[0] !== 'inline' ? reads[0] : null;
}

// ---------------------------------------------------------------------------
// Body segments: works from the first test day, with no throwing.
//
// Each segment groups tests that load the same part of the body. His standing in a segment is the average
// of his percentiles on that segment's tests among staff pitchers who did the same test (med ball only on the
// staff ball). His lowest segment is named as the training priority. No percent scores: the staff is the
// only baseline we know, and each test also shows the change since his own last result.

export type Segment = 'legs' | 'torso' | 'arms';
export const SEGMENT_LABEL: Record<Segment, string> = { legs: 'Legs', torso: 'Torso', arms: 'Shoulder and arms' };

export interface SegTest { key: string; label: string; unit: string; segment: Segment; get: (t: TestDay) => number | null; ball?: boolean }

export const SEG_TESTS: SegTest[] = [
  { key: 'jump', label: 'Broad jump', unit: 'in', segment: 'legs', get: (t) => best(t.jumpIn) },
  { key: 'singleL', label: 'Single-leg jump, left', unit: 'in', segment: 'legs', get: (t) => best(t.singleL) },
  { key: 'singleR', label: 'Single-leg jump, right', unit: 'in', segment: 'legs', get: (t) => best(t.singleR) },
  { key: 'trapBar', label: 'Trap bar, estimated max', unit: 'lb', segment: 'legs', get: (t) => best(t.trapBarLb) },
  { key: 'mbThrow', label: 'Med ball, throwing side', unit: 'mph', segment: 'torso', get: (t) => best(t.mbThrowSide), ball: true },
  { key: 'mbGlove', label: 'Med ball, glove side', unit: 'mph', segment: 'torso', get: (t) => best(t.mbGloveSide), ball: true },
  { key: 'plankL', label: 'Side plank, left', unit: 'sec', segment: 'torso', get: (t) => best(t.plankL) },
  { key: 'plankR', label: 'Side plank, right', unit: 'sec', segment: 'torso', get: (t) => best(t.plankR) },
  { key: 'chinUps', label: 'Chin-ups', unit: 'reps', segment: 'arms', get: (t) => best(t.chinUps) },
  { key: 'pushUps', label: 'Push-ups', unit: 'reps', segment: 'arms', get: (t) => best(t.pushUps) },
];

/** A test enters places only when at least this many staff pitchers have a result for it. */
export const MIN_SEG_PITCHERS = MIN_PLACES;

export interface SegResult { test: SegTest; value: number; date: string; before: number | null; place: number | null; of: number; pct: number | null }
export interface SegRow {
  athleteId: string;
  results: SegResult[];
  segments: Partial<Record<Segment, { pct: number; place: number; of: number; tests: number }>>;
  priority: Segment | null;
  legGap: number | null; // calculated: left minus right single-leg jump, inches
}

/** His latest result on each test (med ball only with the staff ball), and the one before it. */
function latestValues(athleteId: string, tests: readonly TestDay[], ball: number | null): Map<string, { value: number; date: string; before: number | null }> {
  const mine = tests.filter((t) => t.athleteId === athleteId).sort((a, b) => b.date.localeCompare(a.date));
  const out = new Map<string, { value: number; date: string; before: number | null }>();
  for (const st of SEG_TESTS) {
    const ok = mine.filter((t) => st.get(t) !== null && (!st.ball || (ball !== null && t.ballLb === ball)));
    if (ok.length) out.set(st.key, { value: st.get(ok[0])!, date: ok[0].date, before: ok[1] ? st.get(ok[1]) : null });
  }
  return out;
}

export function segmentRows(athleteIds: readonly string[], tests: readonly TestDay[], ball: number | null = staffBall(tests)): SegRow[] {
  const vals = new Map(athleteIds.map((id) => [id, latestValues(id, tests, ball)]));
  // Percentile and place for each test, among those who did it.
  const stand = new Map<string, Map<string, { pct: number; place: number; of: number }>>();
  for (const st of SEG_TESTS) {
    const ids = athleteIds.filter((id) => vals.get(id)!.has(st.key));
    if (ids.length < MIN_SEG_PITCHERS) continue;
    const xs = ids.map((id) => vals.get(id)!.get(st.key)!.value);
    const pcts = percentiles(xs);
    const m = new Map<string, { pct: number; place: number; of: number }>();
    ids.forEach((id, i) => m.set(id, { pct: pcts[i], place: place(xs[i], xs), of: ids.length }));
    stand.set(st.key, m);
  }
  const segPct = new Map<Segment, Map<string, number>>();
  const segCount = new Map<Segment, Map<string, number>>();
  for (const id of athleteIds) {
    for (const seg of ['legs', 'torso', 'arms'] as Segment[]) {
      const ps = SEG_TESTS.filter((st) => st.segment === seg).map((st) => stand.get(st.key)?.get(id)?.pct).filter((p): p is number => p !== undefined);
      if (!ps.length) continue;
      if (!segPct.has(seg)) { segPct.set(seg, new Map()); segCount.set(seg, new Map()); }
      segPct.get(seg)!.set(id, ps.reduce((a, b) => a + b, 0) / ps.length);
      segCount.get(seg)!.set(id, ps.length);
    }
  }
  return athleteIds
    .filter((id) => vals.get(id)!.size > 0)
    .map((id) => {
      const v = vals.get(id)!;
      const results: SegResult[] = SEG_TESTS.filter((st) => v.has(st.key)).map((st) => {
        const s = stand.get(st.key)?.get(id);
        const r = v.get(st.key)!;
        return { test: st, value: r.value, date: r.date, before: r.before, place: s?.place ?? null, of: s?.of ?? 0, pct: s?.pct ?? null };
      });
      const segments: SegRow['segments'] = {};
      for (const [seg, m] of segPct) {
        const p = m.get(id);
        if (p === undefined) continue;
        const all = [...m.values()];
        segments[seg] = { pct: p, place: place(p, all), of: all.length, tests: segCount.get(seg)!.get(id)! };
      }
      const ranked = (Object.keys(segments) as Segment[]).sort((a, b) => segments[a]!.pct - segments[b]!.pct);
      const priority = ranked.length >= 2 ? ranked[0] : null;
      const l = v.get('singleL')?.value ?? null;
      const r = v.get('singleR')?.value ?? null;
      return { athleteId: id, results, segments, priority, legGap: l !== null && r !== null ? Math.round((l - r) * 10) / 10 : null };
    });
}
