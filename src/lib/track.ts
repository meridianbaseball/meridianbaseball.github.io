// The regular plan, the same for every pitcher (RJ, Dec 31), and one coach switch: velocity extras.
// A sore arm changes the plan on its own, from his check-in number (soreness.ts). No AI and no score.
// He plays catch six days a week (RJ, Dec 30), easy on four of them, and full effort waits for the road. Everyone gets max long
// toss on the two Saturdays before practice starts. Pulldowns are RJ's pick; weighted balls are not here.
import type { LabDB } from '../db';
import type { Athlete, CheckIn, Start, Track } from '../types';
import { AFTER_LIGHT, AFTER_STRONG, CHANGEUP_FINISH, EASY_DAY, EX, hasArmStrength, type Block, type Exercise, type Feel, type Plan } from '../plan/plans';
import { FIRST_PRACTICE, ROLE_SHORT, planForRole, type Role } from '../plan/cycle';
import type { CatchDay } from './ramp';
import { shown } from './armScale';
import { armHealth, median } from './armHealth';
import { MIN_RECENT_PITCHES, pitcherProgress, readStandards, type PitcherProgress } from './progress';

/** Fewer pitchers than this with enough called pitches, and there is no staff middle to compare with. */
export const MIN_STAFF_FOR_COMMAND = 6;
const DAY = 86400000;
const ago = (d: string, today: string) => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / DAY);
const hurt = (c: CheckIn) => c.flag === 'pain' || c.flag === 'restriction' || c.armFeel === 'pain' || c.restriction === 'yes';

/** The staff's middle Target %, from pitchers with a full bullpen of called pitches. Null under 6 pitchers. */
export function staffTarget(all: Iterable<PitcherProgress>): number | null {
  const v = [...all].filter((p) => p.target.recent !== null && p.target.recentN >= MIN_RECENT_PITCHES).map((p) => p.target.recent as number).sort((a, b) => a - b);
  if (v.length < MIN_STAFF_FOR_COMMAND) return null;
  const m = Math.floor(v.length / 2);
  return Math.round((v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) * 10) / 10;
}

// ---------------------------------------------------------------------------
// Velocity extras

/** Saved as the old velocity focus, so a pick made before Dec 31 carries over. The other old focuses now mean the regular plan. */
export const extrasOn = (t: Pick<Track, 'main'> | null | undefined): boolean => t?.main === 'velo';
export async function setExtras(db: LabDB, a: Pick<Athlete, 'id' | 'track'>, on: boolean, today: string): Promise<void> {
  const main = on ? 'velo' as const : 'command' as const;
  const log = (a.track?.log ?? []).filter((x) => x.from !== today);
  if (log.at(-1)?.main !== main) log.push({ main, from: today });
  await db.athletes.update(a.id, { track: { ...a.track, main, second: null, log }, updatedAt: new Date().toISOString() });
}

/** Where he starts in the throwing program. Null puts him back on the team schedule. */
export async function setStart(db: LabDB, a: Pick<Athlete, 'id' | 'track'>, start: Start | null): Promise<void> {
  await db.athletes.update(a.id, { track: { main: 'command', second: null, log: [], ...a.track, start }, updatedAt: new Date().toISOString() });
}

// ---------------------------------------------------------------------------
// What a day looks like

/** The step of Road to the season he is on that day: percent effort and week. Null when unknown. */
export interface Step { pct: number; week: number }

/** Full effort off the mound: the last 5 fastballs at 90% and the whole bullpen at 95%, Wednesdays only, then any hard day at 100%. */
export function fullEffort(step: Step | null, date: string): 'last5' | 'all' | null {
  if (!step) return null;
  if (step.pct >= 100) return 'all';
  if (step.pct < 90 || !date || weekday(date) >= 4) return null;
  return step.pct >= 95 ? 'all' : 'last5';
}
/** Which pitches he throws at each step of the road (0 is the week of Jan 2). */
export function pitchMix(step: Step | null): string {
  if (!step || step.week < 3) return 'Fastball and changeup only.';
  return step.week < 7 ? 'Fastball and changeup, then about 5 easy breaking balls.' : 'All your pitches.';
}

const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** Full-effort work on a Saturday: long toss from 90%, and pulldowns from 95% with velocity extras on.
 * One kind a day, in place of a hard bullpen, never added to it. Once official practice starts, games are the hard
 * days and neither shows up. */
export function intentWork(extras: boolean, role: Role, date: string, step: Step | null): 'longToss' | 'pulldowns' | null {
  if (role !== 'bullpen' || !step || step.pct < 90 || weekday(date) < 4 || date >= FIRST_PRACTICE) return null;
  return extras && step.pct >= 95 ? 'pulldowns' : 'longToss';
}
/** One word for the week strip. Hard = full effort that day: long toss, pulldowns or the whole bullpen. */
export function dayWord(role: Role, date: string, step: Step | null): string {
  if (role !== 'bullpen') return ROLE_SHORT[role];
  return intentWork(false, role, date, step) || fullEffort(step, date) === 'all' ? 'Hard' : ROLE_SHORT.bullpen;
}
// ---------------------------------------------------------------------------
// The exercises. Counts are Claude's draft for the strength coach, the athletic trainer and RJ.

/** Easy catch, building a little as he climbs the road. Smallest the day after hard throwing. Claude's draft counts. */
export function catchFor(role: Role, step: Step | null): Exercise {
  const w = step?.week ?? 0;
  const n = role === 'recover' ? '20 to 25' : role === 'prep' ? '25 to 30' : w < 2 ? '25 to 30' : w < 4 ? '30 to 40' : '40 to 50';
  return { ...EX.easyCatch, dose: `${n} throws`, how: `${EX.easyCatch.how} ${CHANGEUP_FINISH}` };
}

/** Catch before the bullpen builds to that day's bullpen effort, from the road. */
function catchBefore(step: Step | null, pulldowns = false): Exercise {
  const to = pulldowns ? 'Build up until you are ready to throw hard.'
    : step && step.pct > 90 ? 'Build up to about 90%, so you are ready for a full-effort bullpen.' : step ? `Build up to about ${step.pct}%, same as your bullpen.` : 'Build up to the same effort as your bullpen.';
  return { ...EX.catchPlay, how: `Start easy and move back as your arm gets loose. ${to} ${CHANGEUP_FINISH}` };
}
/** The bullpen the road already gives him: which pitches and how hard, nothing else. */
function penFor(step: Step | null, date: string): Exercise {
  const full = fullEffort(step, date);
  const effort = full === 'all' ? 'Full effort today, radar on.' : full === 'last5' ? 'About 90%, then your last 5 fastballs at full effort, radar on. They count in your total.' : step ? `About ${step.pct}% effort.` : EX.pen.how;
  return { ...EX.pen, how: `${pitchMix(step)} ${effort}` };
}

export interface FocusToday { label: string; line: string }

/** The regular day, from his step on the road. Only a good arm gets it; pain and soreness always come first. */
export function regularDay(plan: Plan, extras: boolean, role: Role, feel: Feel, step: Step | null, date: string): { plan: Plan; focus: FocusToday | null } {
  if (plan.stop || feel !== 'good' || role === 'off') return { plan, focus: null };
  const hard = intentWork(extras, role, date, step);
  const throwing = (b: Block): Block => {
    if (role !== 'bullpen') return { ...b, items: extras && role !== 'recover' ? [catchFor(role, step), EX.pivotPickoff] : [catchFor(role, step)] };
    if (!hard) return { ...b, items: [catchBefore(step), penFor(step, date)] };
    const easyPen = { ...EX.penArm, how: `${pitchMix(step)} ${EX.penArm.how}`, dose: '15 pitches, about 80%' };
    return hard === 'longToss'
      ? { title: b.title, note: 'About 30 minutes. Long toss, then a short, easy bullpen.', items: [EX.maxLongToss, easyPen] }
      : { title: b.title, note: 'About 30 minutes. Pulldowns, then a short, easy bullpen.', items: [catchBefore(step, true), EX.pulldowns, easyPen] };
  };
  const blocks = plan.blocks.map((b) => (b.title === 'Throw' ? throwing(b) : b));
  return { plan: { ...plan, blocks }, focus: hard ? { label: 'Hard throwing day', line: HARD_LINE[hard] } : null };
}
/** A day before he is on the mound: catch only, building distance, with days off from throwing in between. Arm work stays. */
export function catchPlan(role: Role, c: CatchDay): Plan {
  if (!c.on) {
    const b = role === 'strength' || role === 'recover' ? AFTER_STRONG : AFTER_LIGHT;
    return { headline: 'No throwing today. Arm work only.', say: [], blocks: [{ ...b, title: 'Arm work' }] };
  }
  const base = planForRole('good', role === 'bullpen' ? 'prep' : role);
  const item = { ...EX.easyCatch, dose: `${c.throws} throws, out to ${c.feet} feet`, how: `Easy effort. Start close and move back as you get loose. ${CHANGEUP_FINISH}` };
  return { ...base, headline: role === 'bullpen' ? EASY_DAY.headline : base.headline, blocks: base.blocks.map((b) => (b.title === 'Throw' ? { ...b, items: [item] } : b)) };
}
const HARD_LINE = { longToss: 'Throw it far, then keep your bullpen easy.', pulldowns: 'Six pulldowns as hard as you can, then keep your bullpen easy.' };

/** A full week, counted from the plans themselves: Wednesday and Saturday bullpens, Sunday off. */
export interface WeekCounts { throwing: number; armCare: number; strength: number }
export const WEEK: Array<[string, Role]> = [['2027-02-08', 'strength'], ['2027-02-09', 'prep'], ['2027-02-10', 'bullpen'], ['2027-02-11', 'recover'], ['2027-02-12', 'prep'], ['2027-02-13', 'bullpen'], ['2027-02-14', 'off']];
export function weekCounts(extras: boolean, step: Step = { pct: 100, week: 8 }): WeekCounts {
  const out: WeekCounts = { throwing: 0, armCare: 0, strength: 0 };
  for (const [d, role] of WEEK) {
    if (role === 'off') continue;
    const { blocks } = regularDay(planForRole('good', role), extras, role, 'good', step, d).plan;
    if (blocks.some((b) => b.title === 'Throw')) out.throwing++;
    if (blocks.some((b) => b.items.some((x) => x.band))) out.armCare++;
    if (blocks.some(hasArmStrength)) out.strength++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Four gauges: his own numbers beside the coach's standards and the staff. No grades and no outside averages.

export interface Gauge { id: 'velo' | 'command' | 'arm' | 'weight'; title: string; value: number | null; unit: string; note: string; /** 0 bottom, 1 top. */ at: number | null; ticks: Array<{ at: number; label: string }> }
const clamp = (x: number) => Math.max(0.03, Math.min(0.97, x));
/** Keeps labels readable: a tick too close to an earlier one is left out. */
function spread(ticks: Array<{ at: number; label: string } | null>): Gauge['ticks'] {
  const out: Gauge['ticks'] = [];
  for (const t of ticks) if (t && !out.some((o) => Math.abs(o.at - t.at) < 0.16)) out.push(t);
  return out;
}

export async function gaugesFor(db: LabDB, id: string, today: string): Promise<Gauge[]> {
  const [athletes, sessions, pitches, tests, checkins] = await Promise.all([
    db.athletes.filter((a) => !a.archived && !a.staff).toArray(), db.sessions.toArray(), db.pitches.toArray(), db.tests.toArray(), db.checkins.where('athleteId').equals(id).toArray(),
  ]);
  const progress = new Map(athletes.map((a) => [a.id, pitcherProgress(a.id, sessions, pitches, [])]));
  const me = progress.get(id);
  const std = readStandards();

  const tops = [...progress.values()].flatMap((p) => (p.velo.recent === null ? [] : [p.velo.recent]));
  const vs = [...tops, ...[std.starter, std.varsity].filter((x): x is number => x !== null)];
  const lo = Math.min(...vs) - 3; const hi = Math.max(...vs) + 3;
  const v = (x: number) => clamp((x - lo) / (hi - lo));
  const top = me?.velo.recent ?? null;
  const midTop = tops.length >= MIN_STAFF_FOR_COMMAND ? median(tops) : null;

  const target = me && me.target.recentN > 0 ? me.target.recent : null;
  const mid = staffTarget(progress.values());
  const best = Math.max(0, ...[...progress.values()].filter((p) => p.target.recentN >= MIN_RECENT_PITCHES).map((p) => p.target.recent ?? 0));

  const last = checkins.filter((c) => c.date <= today && ago(c.date, today) <= 3).sort((a, b) => a.at.localeCompare(b.at)).at(-1);
  const sore = last && !hurt(last) && typeof last.armScale === 'number' ? last.armScale : null;

  const weights = athletes.flatMap((a) => { const t = tests.filter((x) => x.athleteId === a.id && x.weightLb).sort((x, y) => x.date.localeCompare(y.date)); return t.length ? [{ id: a.id, now: t.at(-1)!.weightLb as number, first: t[0].weightLb as number, n: t.length }] : []; });
  const w = weights.find((x) => x.id === id);
  const all = weights.flatMap((x) => [x.now, x.first]);
  const wl = Math.min(...all) - 10; const wh = Math.max(...all) + 10;
  const wAt = (x: number) => clamp((x - wl) / (wh - wl));

  return [
    { id: 'velo', title: 'Top fastball', value: top, unit: 'mph', note: top === null ? 'No radar yet' : me!.veloEffort ? `at ${me!.veloEffort}` : '', at: top === null ? null : v(top),
      ticks: vs.length ? spread([std.varsity !== null ? { at: v(std.varsity), label: `Varsity ${std.varsity}` } : null, std.starter !== null ? { at: v(std.starter), label: `Starter ${std.starter}` } : null, midTop !== null ? { at: v(midTop), label: `Staff middle ${midTop}` } : null]) : [] },
    { id: 'command', title: 'On target', value: target, unit: '%', note: target === null ? 'No called pitches yet' : `of ${me!.target.recentN} pitches`, at: target === null ? null : clamp(target / 100),
      ticks: spread([mid !== null ? { at: clamp(mid / 100), label: `Staff middle ${mid}` } : null, mid !== null && best ? { at: clamp(best / 100), label: `Staff best ${best}` } : null]) },
    { id: 'arm', title: 'Arm soreness', value: sore === null ? null : shown(sore), unit: 'of 5', note: last && hurt(last) ? 'Pain or restriction' : sore === null ? 'No recent check-in' : 'his own number', at: sore === null ? null : clamp(1 - (shown(sore) - 1) / 4),
      ticks: [{ at: 0.97, label: 'None 1' }, { at: 0.5, label: 'Go easy 3' }, { at: 0.25, label: 'No throwing 4' }] },
    { id: 'weight', title: 'Body weight', value: w?.now ?? null, unit: 'lb', note: w ? 'measured, no target' : 'Needs Test day', at: w ? wAt(w.now) : null,
      ticks: w && w.n > 1 ? [{ at: wAt(w.first), label: `First test ${w.first}` }] : [] },
  ];
}

// ---------------------------------------------------------------------------
// For the coach: what each focus rests on, and drills from the approved list that fit.

export const WEEK_LINE: Array<[string, string]> = [
  ['Monday to Saturday', 'Warm up, throw, then arm work.'],
  ['Wednesday and Saturday', 'Hard throwing. The other four days are easy catch.'],
  ['After he throws', 'One light set of each arm move, then the stretch. Full sets on Monday and Thursday.'],
  ['Sunday', 'Off.'],
];

export const EXTRAS_LINE = 'Adds 5 pivot pickoffs inside catch on easy days, and swaps long toss for six pulldowns on Saturday, February 20. Nothing else changes.';
