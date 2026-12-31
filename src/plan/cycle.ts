// Bullpen to bullpen: what each day between two bullpens is for. Plain date rules, no AI.
// The plans themselves are the fixed, draft routine in plans.ts; this only decides which one each day gets.
import { EASY_DAY, PAIN_PLAN, PLANS_BY_FEEL, type Feel, type Plan } from './plans';

export type Role = 'bullpen' | 'recover' | 'strength' | 'prep' | 'off';

/** No team practices over winter break (RJ, Dec 30): first practice back is Saturday, January 2. */
export const BREAK_FROM = '2026-12-28';
export const BREAK_TO = '2027-01-02';

/** Hard throwing days before the season: Wednesday afternoon and Saturday morning, the practices RJ is at. */
export const PRACTICE_DAYS = [3, 6];

/** One word for the week calendar. */
export const ROLE_SHORT: Record<Role, string> = { bullpen: 'Bullpen', recover: 'Catch', strength: 'Catch', prep: 'Catch', off: 'Off' };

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
 * Today and the days ahead (a week by default). Sunday is always off. Practice days are bullpens; he plays easy catch on
 * every other day, and arm strength goes on the day after a bullpen and on open days, never the day before a bullpen and never two days in a row. His own recent bullpen on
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
  const plain = (d: string): Role => (weekday(d) === 0 ? 'off' : on(d) ? 'bullpen' : isPen(addDays(d, -1)) ? 'recover' : on(addDays(d, 1)) ? 'prep' : 'strength');
  // Never arm strength two days in a row: in a run of open days, every other one is plain catch. Sunday always ends a run.
  const roleOn = (d: string): Role => { const x = plain(d); return x === 'strength' && isArmStrength(roleOn(addDays(d, -1))) ? 'prep' : x; };
  return Array.from({ length: days }, (_, i) => ({ date: addDays(today, i), role: roleOn(addDays(today, i)) }));
}
const isArmStrength = (r: Role) => r === 'strength' || r === 'recover';

export function planForRole(feel: Feel, role: Role): Plan {
  if (feel === 'pain') return PAIN_PLAN;
  if (role === 'bullpen') return PLANS_BY_FEEL[feel].throw;
  if (role === 'strength' || role === 'recover') return PLANS_BY_FEEL[feel].lift;
  if (role === 'off') return PLANS_BY_FEEL[feel].off;
  return feel === 'good' ? EASY_DAY : PLANS_BY_FEEL[feel].throw;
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
  // The same rule, counted over the coach's whole week so a day keeps its role as the week goes by.
  const roles = new Map<string, Role>();
  let before: Role = 'off';
  for (const d of gp.week) if (d.kind !== 'stop') { const x = KIND_ROLE[d.kind]; before = x === 'strength' && isArmStrength(before) ? 'prep' : x; roles.set(d.date, before); }
  const out: PlanDay[] = [];
  for (const d of week) {
    if (d.kind === 'stop') return null;
    const size = gp.road.find((m) => m.date === d.date)?.pitches ?? (gp.next?.date === d.date ? gp.next.pitches : null);
    const throwing = d.kind === 'outing' ? (size ? `Throw: ${size} pitches, after your check-in.` : 'Throw: your planned bullpen or game.')
      : d.kind === 'recovery' ? 'Throw: light catch play, 10 to 15 minutes.'
        : d.kind === 'light' ? 'Throw: light catch play, short distance.'
          : d.kind === 'catch' ? 'Throw: catch play out to 90 to 120 feet on a line.'
            : 'No throwing today.';
    out.push({ date: d.date, role: roles.get(d.date)!, throwing });
    if (d.kind === 'outing') break;
  }
  return out;
}
