// How much slower each pitch is than his fastball, from radar readings he already has, beside the big league gap.
// Big league numbers: every pitch of the 2025 and 2026 MLB regular seasons, Baseball Savant public download. A pitcher counts with 300 or
// more pitches in a season and the pitch at 5% or more of them. lo and hi are the middle half of pitchers (25th and 75th percentile),
// as a share of his own four-seam speed, the two seasons averaged. Pitchers under 92 mph had nearly the same shares, so it is used as a
// share of speed here too. Nobody has tested it in high school. Plain arithmetic, no grade.
import type { Arsenal } from '../types';
import type { BullpenSummary } from './playerApp';
import { PITCHES } from './pitches';

export interface Share { lo: number; hi: number; /** In MLB, a slower one got more misses at the same fastball speed, both seasons. */ slowerHelps?: boolean }
const CHANGE: Share = { lo: 0.904, hi: 0.933, slowerHelps: true };
const SPLIT: Share = { lo: 0.893, hi: 0.93, slowerHelps: true };
const SLIDER: Share = { lo: 0.897, hi: 0.924, slowerHelps: true };
const SWEEPER: Share = { lo: 0.864, hi: 0.889 };
const CURVE: Share = { lo: 0.833, hi: 0.873 };
const CUTTER: Share = { lo: 0.941, hi: 0.962 };
/** Only pitches big league data has a name for. */
const SHARES: Record<string, Share> = {
  circle: CHANGE, threeFinger: CHANGE, kick: CHANGE, vulcan: CHANGE, splitter: SPLIT, slider: SLIDER, gyro: SLIDER, sweeper: SWEEPER,
  curve: CURVE, curve126: CURVE, knuckleCurve: CURVE, cutter: CUTTER,
};

/** Readings needed on his fastball and on the other pitch before a gap shows. */
export const MIN_READS = 5;
/** Bullpens looked at, newest first. */
const DAYS = 5;

const avg = (days: ReadonlyArray<{ mph: number; n: number }>) => days.reduce((s, d) => s + d.mph * d.n, 0) / days.reduce((s, d) => s + d.n, 0);
const typed = (b: BullpenSummary, type: string) => b.types.find((t) => t.type === type && t.reads > 0 && typeof t.meanMph === 'number');
const newest = (pens: readonly BullpenSummary[]) => [...pens].sort((a, b) => b.date.localeCompare(a.date));

/** His average fastball over his last bullpens with radar. Null until there are enough readings. */
export function fastballNow(pens: readonly BullpenSummary[]): { mph: number; reads: number } | null {
  const days = newest(pens).map((b) => typed(b, 'Fastball')).filter((t) => t !== undefined).slice(0, DAYS).map((t) => ({ mph: t.meanMph!, n: t.reads }));
  const reads = days.reduce((s, d) => s + d.n, 0);
  return reads >= MIN_READS ? { mph: avg(days), reads } : null;
}

/** The speeds a big leaguer's gap would mean at his own fastball speed. */
export function speedRange(pitchId: string, fastball: number): { lo: number; hi: number } | null {
  const s = SHARES[pitchId];
  return s ? { lo: Math.round(fastball * s.lo), hi: Math.round(fastball * s.hi) } : null;
}

export interface Gap { chart: string; name: string; mph: number; reads: number; fastball: number; fastballReads: number; slower: number; range: { lo: number; hi: number } | null; tooClose: boolean }

/** Only bullpens where both pitches were on the radar, so a good day never gets compared with a bad one. */
export function gaps(pens: readonly BullpenSummary[], a: Pick<Arsenal, 'throws' | 'learn'> | null | undefined): Gap[] {
  const ids = [...(a?.throws ?? []), a?.learn ?? ''];
  const out: Gap[] = [];
  for (const chart of new Set(pens.flatMap((b) => b.types.map((t) => t.type)))) {
    if (!chart || chart === 'Fastball' || chart === 'Sinker' || chart === 'Other') continue;
    const days = newest(pens).flatMap((b) => { const f = typed(b, 'Fastball'), p = typed(b, chart); return f && p ? [{ f, p }] : []; }).slice(0, DAYS);
    const reads = days.reduce((s, d) => s + d.p.reads, 0), fastballReads = days.reduce((s, d) => s + d.f.reads, 0);
    if (reads < MIN_READS || fastballReads < MIN_READS) continue;
    const mph = avg(days.map((d) => ({ mph: d.p.meanMph!, n: d.p.reads })));
    // Each day's fastball counts as much as the other pitch does that day.
    const fastball = avg(days.map((d) => ({ mph: d.f.meanMph!, n: d.p.reads })));
    // Cousins share a chart button. Compare only when everything he throws on that button has the same big league gap.
    const mine = PITCHES.filter((p) => p.chart === chart && ids.includes(p.id));
    const shares = new Set(mine.map((p) => SHARES[p.id]));
    const share = shares.size === 1 ? [...shares][0] : undefined;
    const range = share ? { lo: Math.round(fastball * share.lo), hi: Math.round(fastball * share.hi) } : null;
    out.push({ chart, name: mine.length === 1 ? mine[0].name : chart, mph, reads, fastball, fastballReads, slower: fastball - mph, range, tooClose: !!share?.slowerHelps && !!range && Math.round(mph) > range.hi });
  }
  return out.sort((x, y) => x.slower - y.slower);
}

/** How hard he throws one pitch, for the spin goal. measured: his own average from the radar. Otherwise a starting guess from his fastball. */
export function pitchSpeed(id: string, pens: readonly BullpenSummary[]): { mph: number; measured: boolean } | null {
  const chart = PITCHES.find((p) => p.id === id)?.chart, fb = fastballNow(pens);
  if (chart === 'Fastball') return fb && { mph: fb.mph, measured: true };
  const days = chart ? newest(pens).map((b) => typed(b, chart)).filter((t) => t !== undefined).slice(0, DAYS).map((t) => ({ mph: t.meanMph!, n: t.reads })) : [];
  if (days.reduce((n, d) => n + d.n, 0) >= MIN_READS) return { mph: avg(days), measured: true };
  const r = fb && speedRange(id, fb.mph);
  return r ? { mph: (r.lo + r.hi) / 2, measured: false } : null;
}
