// Bullpen to bullpen: what each day between two bullpens is for. Plain date rules, no AI.
// The plans themselves are the fixed, draft routine in plans.ts; this only decides which one each day gets.
import { EX, PLANS_BY_FEEL, PAIN_PLAN, mobility, armWarmup, fullWarmup, dailySix, armStrength, matFlow, matFlowNoShoulder, type Block, type Exercise, type Feel, type Plan } from './plans';

export type Role = 'bullpen' | 'recover' | 'strength' | 'prep' | 'off';

/** No team practices over winter break (RJ, Dec 30): first practice back is Saturday, January 2. */
export const BREAK_FROM = '2026-12-28';
export const BREAK_TO = '2027-01-02';

/** Offseason bullpen days: Wednesday and Saturday practices. */
export const PRACTICE_DAYS = [3, 6];

/** One word for the week calendar. */
export const ROLE_SHORT: Record<Role, string> = { bullpen: 'Bullpen', recover: 'Easy', strength: 'Lift', prep: 'Prep', off: 'Off' };

export const ROLE_LABEL: Record<Role, string> = {
  bullpen: 'Bullpen',
  recover: 'Recovery',
  strength: 'Strength',
  prep: 'Get ready',
  off: 'Off',
};

const dt = (d: string) => new Date(`${d}T12:00:00Z`);
export function addDays(d: string, n: number): string {
  const x = dt(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
const weekday = (d: string) => dt(d).getUTCDay();
const gap = (a: string, b: string) => Math.round((dt(b).getTime() - dt(a).getTime()) / 86400000);

export function nextBullpen(today: string, practice = PRACTICE_DAYS): string {
  for (let i = 0; i < 8; i++) if (practice.includes(weekday(addDays(today, i)))) return addDays(today, i);
  return today;
}

export interface PlanDay { date: string; role: Role; /** From the coach's game readiness plan: what to throw that day. */ throwing?: string }

/** How many days the player can look ahead. */
export const LOOK_AHEAD = 7;

/**
 * Today and the days ahead (a week by default). Sunday is always off. Practice days are bullpens; the day after a
 * bullpen is recovery, the day before one is getting ready, any other day is strength. His own recent bullpen on
 * another day counts too. Missed days are never made up: the week simply carries on by the calendar.
 */
/** A team throwing day: from the shared team schedule when it covers that week, otherwise the usual weekdays. Never Sunday. */
export function isThrowDay(d: string, practice = PRACTICE_DAYS, dates?: Set<string> | null): boolean {
  if (weekday(d) === 0) return false;
  if (dates && [...dates].some((x) => Math.abs(gap(x, d)) <= 4)) return dates.has(d);
  // Winter break: team practices start again Saturday, January 2, 2027 (RJ, Dec 30).
  if (d >= BREAK_FROM && d < BREAK_TO) return false;
  return practice.includes(weekday(d));
}

/** The first team throwing day on or after this date. */
export function snapToThrowDay(d: string, practice = PRACTICE_DAYS, dates?: Set<string> | null): string {
  for (let i = 0; i < 15; i++) if (isThrowDay(addDays(d, i), practice, dates)) return addDays(d, i);
  return d;
}

/** Outing dates moved onto team throwing days, keeping their order and never two on one day. Only ever later, never sooner. */
export function snapRoad<T extends { date: string }>(road: readonly T[], practice = PRACTICE_DAYS, dates?: Set<string> | null): T[] {
  let prev = '';
  return road.map((m) => {
    const from = prev && m.date <= prev ? addDays(prev, 1) : m.date;
    prev = snapToThrowDay(from, practice, dates);
    return { ...m, date: prev };
  });
}

export function schedule(today: string, lastBullpen: string | null, practice = PRACTICE_DAYS, days = LOOK_AHEAD, dates?: Set<string> | null): PlanDay[] {
  const on = (d: string) => isThrowDay(d, practice, dates);
  const isPen = (d: string) => on(d) || (!!lastBullpen && d === lastBullpen && lastBullpen < today && gap(lastBullpen, today) <= 4);
  const out: PlanDay[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(today, i);
    let role: Role;
    if (weekday(d) === 0) role = 'off';
    else if (on(d)) role = 'bullpen';
    else if (isPen(addDays(d, -1))) role = 'recover';
    else if (on(addDays(d, 1))) role = 'prep';
    else role = 'strength';
    out.push({ date: d, role });
  }
  return out;
}

const soreTwice = 'If you were sore last session too, see the athletic trainer before you throw again.';
const easyCatch = { ...EX.catchPlay, id: 'easyCatch', name: 'Easy catch play', how: 'Short and relaxed. Only as far as you can throw without strain.' };

const RECOVER: Record<Exclude<Feel, 'pain'>, Plan> = {
  good: {
    headline: 'Recovery day. Light arm care, no hard throwing.',
    say: ['The goal is to feel fresh for your next bullpen.', 'Sleep at least 8 hours tonight.'],
    blocks: [
      { title: 'Recovery', note: 'About 8 minutes, easy pace.', items: [EX.dynamic, EX.shoulderTube, ...mobility] },
      dailySix,
      { title: 'Arm strength, light', note: 'One easy set of each with your lightest weight. It should not feel hard.', items: armStrength.map((x) => ({ ...x, dose: '1 x 10' })) },
      { title: 'Mat flow', note: 'About 8 minutes, slow and controlled.', items: matFlow },
    ],
  },
  tired: {
    headline: 'Recovery day. Easy on the arm.',
    say: ['Use your lightest band. Tell your coach if it still feels tired at your next practice.'],
    blocks: [{ title: 'Recovery', note: 'Lightest band.', items: [EX.lightEr, ...mobility] }, { title: 'Mat flow', note: 'About 8 minutes, slow and controlled.', items: matFlow }],
  },
  sore: {
    headline: 'Recovery day. Mobility only.',
    say: ['No bands and no throwing today.', soreTwice],
    blocks: [{ title: 'Recovery', note: 'No bands.', items: mobility }, { title: 'Mat flow', note: 'Skip side plank and bird dog today.', items: matFlowNoShoulder }],
  },
};

const PREP: Record<Exclude<Feel, 'pain'>, Plan> = {
  good: {
    headline: 'Get ready for your bullpen.',
    say: ['Full arm care, then easy catch play. Nothing hard today.'],
    blocks: [
      { title: 'Warm-up', note: 'About 12 minutes. Same order as bullpen day.', items: [...fullWarmup, EX.shoulderTube] },
      dailySix,
      { title: 'Easy throwing', note: 'Nothing hard today. Regular baseball only.', items: [easyCatch, EX.rocker, EX.walkingWindup] },
    ],
  },
  tired: {
    headline: 'Get ready, easy.',
    say: ['Use your lightest band. Tell your coach how your arm feels before your bullpen.'],
    blocks: [{ title: 'Arm care', note: 'Lightest band.', items: [...armWarmup, easyCatch] }],
  },
  sore: {
    headline: 'Mobility only. No throwing today.',
    say: ['Tell your coach before your bullpen. Your coach decides whether you throw it.', soreTwice],
    blocks: [{ title: 'Arm care', note: 'No bands.', items: mobility }],
  },
};

/** Sunday and other off days: no throwing. The daily six (normal arm only) and the mat flow are there if he wants them. */
const OFF: Record<Exclude<Feel, 'pain'>, Plan> = {
  good: { headline: 'Day off. No throwing.', say: [], blocks: [{ ...dailySix, title: `${dailySix.title}, if you want it` }, { title: 'Mat flow, if you want it', note: 'About 8 minutes. Optional.', items: matFlow }] },
  tired: { headline: 'Day off. No throwing and no arm work.', say: [], blocks: [{ title: 'Mat flow, if you want it', note: 'About 8 minutes. Optional.', items: matFlow }] },
  sore: { headline: 'Day off. Rest the arm.', say: [soreTwice], blocks: [{ title: 'Mat flow, if you want it', note: 'Optional. Skip side plank and bird dog.', items: matFlowNoShoulder }] },
};

export function planForRole(feel: Feel, role: Role): Plan {
  if (feel === 'pain') return PAIN_PLAN;
  if (role === 'bullpen') return PLANS_BY_FEEL[feel].throw;
  if (role === 'strength') return PLANS_BY_FEEL[feel].lift;
  if (role === 'recover') return RECOVER[feel];
  if (role === 'off') return OFF[feel];
  return PREP[feel];
}

/** First official practice. Before it, his week comes from the team schedule, not the game readiness plan. */
export const FIRST_PRACTICE = '2027-02-26';

/** A recent game readiness plan he can see (made in the last 3 days, not stopped). */
export function freshGamePlan<T extends GamePlanDays>(gp: T | null | undefined, today: string): T | null {
  return gp && gp.state !== 'stopped' && gp.made <= today && gap(gp.made, today) <= 3 ? gp : null;
}

/** The coach's game readiness plan, as the player's phone receives it. */
export interface GamePlanDays {
  made: string;
  state: 'stopped' | 'catch-play' | 'building' | 'holding' | 'full';
  next: { date: string; pitches: number } | null;
  road: Array<{ date: string; pitches: number }>;
  week: Array<{ date: string; kind: 'outing' | 'recovery' | 'catch' | 'light' | 'off' | 'stop' }>;
}

const KIND_ROLE: Record<Exclude<GamePlanDays['week'][number]['kind'], 'stop'>, Role> = { outing: 'bullpen', recovery: 'recover', light: 'prep', catch: 'strength', off: 'off' };

/**
 * His own days from the coach's plan, today through his next outing (at most 7 days). Null when there is no plan
 * from the last 3 days, or the plan is stopped (then the stop plan shows instead).
 */
export function daysFromGamePlan(gp: GamePlanDays | null | undefined, today: string): PlanDay[] | null {
  // Before the first official practice the week follows the team schedule (open throwing and two-player turns).
  if (today < FIRST_PRACTICE) return null;
  if (!gp || gp.state === 'stopped' || gp.made > today || gap(gp.made, today) > 3) return null;
  const week = gp.week.filter((d) => d.date >= today);
  if (!week.length || week[0].date !== today) return null;
  const out: PlanDay[] = [];
  for (const d of week) {
    if (d.kind === 'stop') return null;
    const size = gp.road.find((m) => m.date === d.date)?.pitches ?? (gp.next?.date === d.date ? gp.next.pitches : null);
    const throwing = d.kind === 'outing' ? (size ? `Throw: ${size} pitches, after your check-in.` : 'Throw: your planned bullpen or game.')
      : d.kind === 'recovery' ? 'Throw: light catch play, 10 to 15 minutes.'
        : d.kind === 'light' ? 'Throw: light catch play, short distance.'
          : d.kind === 'catch' ? 'Throw: catch play out to 90 to 120 feet on a line.'
            : 'No throwing today.';
    out.push({ date: d.date, role: KIND_ROLE[d.kind], throwing });
    if (d.kind === 'outing') break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Missed days. Throwing is never made up or doubled: the plan carries on by the calendar. A missed arm strength set
// or mat flow can move to the next day once, then it is dropped. Arm strength never moves onto a bullpen day, the day
// before one, or Sunday; the mat flow never moves onto a bullpen day. Pain, holds and trainer programs override this.

export type Carry = { moved: Block | null; line: string } | null;

const hasStrength = (role: Role) => role === 'strength' || role === 'recover';
const hasMat = (role: Role) => role === 'recover';

/** What, if anything, comes forward from yesterday. `yesterdayDone` is his arm care log for yesterday ('all', 'some', 'none' or none at all). */
export function carryFromYesterday(yesterday: Role, yesterdayDone: string | null, today: Role, feel: Feel): Carry {
  if (feel === 'pain' || feel === 'sore') return null;
  if (yesterdayDone === 'all' || yesterdayDone === 'some') return null;
  if (!hasStrength(yesterday) && !hasMat(yesterday)) return null;
  const items: Exercise[] = [];
  const names: string[] = [];
  const dropped: string[] = [];
  if (hasStrength(yesterday) && !hasStrength(today)) {
    if (today === 'bullpen' || today === 'prep' || today === 'off' || feel === 'tired') dropped.push('arm strength');
    else { items.push(...armStrength.map((x) => ({ ...x, dose: yesterday === 'recover' ? '1 x 10' : x.dose }))); names.push('arm strength'); }
  }
  if (hasMat(yesterday) && !hasMat(today)) {
    if (today === 'bullpen') dropped.push('mat flow');
    else if (today !== 'off') { items.push(...matFlow.filter((x) => !items.some((y) => y.id === x.id))); names.push('mat flow'); }
  }
  if (items.length) return { moved: { title: 'From yesterday', note: 'Moved once. If you miss it again, skip it.', items }, line: `Yesterday\u2019s ${names.join(' and ')} moved to today.` };
  if (dropped.length) return { moved: null, line: `Yesterday\u2019s ${dropped.join(' and ')} is skipped. Just do today\u2019s plan.` };
  return null;
}

export function withCarry(plan: Plan, carry: Carry): Plan {
  if (!carry?.moved || plan.stop) return plan;
  return { ...plan, blocks: [...plan.blocks, carry.moved] };
}
