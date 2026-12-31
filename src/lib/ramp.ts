// The road to the season: one row a week from Sat Jan 2 (they were already throwing bullpens before it) to full effort and the first game.
// The one source for the count: the team schedule and every pitcher's starting place read these rows too.
// Coaching practice, not tested values (started from "Preseason throwing ramp to March 10").
// Plain date rules, no AI. A pitcher climbs one row for each week he throws a bullpen without pain. A missed or
// held week repeats the row; each extra week missed in a row also steps back one row. Missed pitches are never made up.
// Pain, a restriction or an open hold stops the climb until the athletic trainer clears him.

import type { Start, StartId } from '../types';

/** One throwing day. `n` is always the most pitches off the mound that day. */
export interface HardDay { n: number; what: 'bullpen' | 'easy bullpen' | 'live hitters' | 'simulated game' | 'first game'; effort: string }
/** A week has at most two mound days: Wednesday (early) and Saturday (late). In March the coach's schedule sets the days. */
export interface Row { week: number; early: HardDay | null; late: HardDay | null; effort: string; pct: number; focus: string }

export const RAMP_START = '2027-01-02';
/** Weeks run Sunday to Saturday. The Jan 2 bullpen is the last day of the first plan week. */
const pen = (n: number, effort: string): HardDay => ({ n, what: 'bullpen', effort });
const easy = (n: number): HardDay => ({ n, what: 'easy bullpen', effort: 'about 80%' });
export const ROWS: Row[] = [
  { week: 0, early: null, late: pen(20, 'about 80%'), effort: 'about 80%', pct: 80, focus: 'Fastball and changeup, command first' },
  { week: 1, early: pen(20, 'about 80%'), late: pen(20, 'about 80%'), effort: 'about 80%', pct: 80, focus: 'Fastball and changeup, command first' },
  { week: 2, early: pen(25, '80 to 85%'), late: pen(20, '80 to 85%'), effort: '80 to 85%', pct: 85, focus: 'Fastball and changeup, a few more pitches' },
  { week: 3, early: pen(30, 'about 85%'), late: pen(20, 'about 85%'), effort: 'about 85%', pct: 85, focus: 'Add your breaking ball, about 5 easy ones' },
  { week: 4, early: pen(30, 'about 85%'), late: pen(20, 'about 85%'), effort: 'about 85%', pct: 85, focus: 'Same count, cleaner pitches' },
  { week: 5, early: pen(25, 'about 85%'), late: pen(15, 'about 85%'), effort: 'about 85%', pct: 85, focus: 'Lighter on purpose, so your arm catches up before full effort' },
  { week: 6, early: pen(30, 'about 90%'), late: easy(15), effort: 'about 90%', pct: 90, focus: 'Wednesday: last 5 fastballs at full effort. Saturday: long toss first' },
  { week: 7, early: pen(35, '90 to 95%'), late: easy(15), effort: '90 to 95%', pct: 95, focus: 'Wednesday: full effort, all pitches. Saturday: long toss first' },
  { week: 8, early: pen(35, '100%'), late: { n: 20, what: 'live hitters', effort: '100%' }, effort: '100%', pct: 100, focus: 'Same count, now at 100%. First live hitters' },
  { week: 9, early: pen(15, 'about 80%'), late: { n: 45, what: 'simulated game', effort: '100%' }, effort: '100%', pct: 100, focus: 'Simulated game with breaks between innings. Relievers up to 25' },
  { week: 10, early: pen(15, 'about 80%'), late: { n: 55, what: 'first game', effort: '100%' }, effort: '100%', pct: 100, focus: 'First game. Relievers up to 30' },
];
/** The most pitches he throws in any one day that week. This is the only number the road counts up. */
export const bigDay = (r: Row): number => Math.max(r.early?.n ?? 0, r.late?.n ?? 0);
/** From here on the games and the coach's practice plan pick the days, not Wednesday and Saturday. */
const GAME_ROW = 9;
/** Both days in plain words: "35 Wednesday, 15 easy Saturday". */
export function daysLine(r: Row): string {
  if (r.week >= GAME_ROW) return `${r.late!.n} in your ${r.late!.what}, ${r.early!.n} in a short bullpen`;
  const sat = r.late!;
  const late = `${sat.n}${sat.what === 'easy bullpen' ? ' easy' : ''} Saturday${sat.what === 'live hitters' ? ' to live hitters' : ''}`;
  return r.early ? `${r.early.n} Wednesday, ${late}` : late;
}
export const FULL_ROW = ROWS.findIndex((r) => r.pct === 100);

const at = (d: string) => new Date(`${d}T12:00:00Z`);
export const plus = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const sunday = (d: string) => plus(d, -at(d).getUTCDay());
const weeksBetween = (a: string, b: string) => Math.round((at(sunday(b)).getTime() - at(sunday(a)).getTime()) / (7 * 86400000));
/** Plan week number for a date: 0 is the week of Jan 2. */
export const weekOf = (d: string) => weeksBetween(RAMP_START, d);
export const weekStart = (w: number) => plus(sunday(RAMP_START), w * 7);

// ---------------------------------------------------------------------------
// Where he starts. A coach picks it from how much he has been throwing; from then on the same steps, one week each.
// Coaching practice, Claude's draft (the Dec 19 ramp doc): the less he has thrown, the more catch comes before the mound.

/** `pick` is worded so any coach can answer it by asking the player (RJ, Dec 31). */
export const STARTS: Array<{ id: StartId; label: string; pick: string; next: string; catchWeeks: number }> = [
  { id: 'pens', label: 'Bullpens', pick: 'He has thrown bullpens off a mound in the last 2 weeks', next: 'He keeps throwing bullpens, at a count he is used to', catchWeeks: 0 },
  { id: 'catch', label: 'Steady catch', pick: 'He has played catch 3 or more days a week, but no bullpens', next: 'He starts bullpens now, 20 easy pitches', catchWeeks: 0 },
  { id: 'some', label: 'Some catch', pick: 'He has thrown a little, once or twice a week or on and off', next: '2 weeks of catch, then bullpens', catchWeeks: 2 },
  { id: 'none', label: 'Not throwing', pick: 'He has barely thrown for a month or more', next: '4 weeks of catch, then bullpens', catchWeeks: 4 },
];
/** Catch before the mound. The last ones are the ones right before his bullpens start. Days: 0 is Sunday. */
export interface CatchRow { days: number[]; throws: number; feet: number }
export const CATCH_ROWS: CatchRow[] = [
  { days: [1, 3, 6], throws: 25, feet: 60 },
  { days: [1, 3, 6], throws: 30, feet: 75 },
  { days: [1, 3, 4, 6], throws: 35, feet: 90 },
  { days: [1, 2, 3, 5, 6], throws: 45, feet: 120 },
];
/** The step a pitcher who already throws bullpens starts on, by his biggest one lately. Never past 85%: full effort is still earned. */
const penStep = (n: number) => (n >= 30 ? 4 : n >= 25 ? 2 : 1);
/** What his recorded throwing points to. Nothing recorded says nothing: he may be throwing at home. */
export function suggestStart(days: number, pens: number, most: number): Pick<Start, 'level' | 'pitches'> | null {
  if (pens > 0) return { level: 'pens', pitches: most >= 30 ? 30 : most >= 25 ? 25 : 20 };
  return days >= 6 ? { level: 'catch' } : days > 0 ? { level: 'some' } : null;
}

export type RampState = 'catch' | 'not-started' | 'on-track' | 'behind' | 'stopped' | 'full';
export interface RampWeek { week: number; start: string; row: number; result: 'done' | 'missed' | 'held' | 'now' | 'ahead' }
export interface Ramp {
  state: RampState;
  /** Plain words for the coach and the player. */
  headline: string;
  why: string;
  row: Row;
  /** Weeks behind the team schedule (0 when on track). */
  behind: number;
  /** When he reaches 100% if every week from now goes to plan. */
  fullOn: string;
  /** When the team schedule reaches 100%. */
  fullPlanned: string;
  gameReadyOn: string;
  weeks: RampWeek[];
  /** Set when a coach placed him: catch weeks first (may be none), then his first day a bullpen is allowed. */
  own: { from: string; pensFrom: string; catchWeeks: Array<CatchRow & { start: string }> } | null;
}

export interface RampInput {
  /** Where a coach started him. Not set: the team schedule from Jan 2. */
  start?: Start | null;
  today: string;
  /** Days he threw a bullpen, outing or game (charted, logged by hand, or from his app). */
  penDays: readonly string[];
  /** Days with pain or a restriction at check-in. */
  painDays: readonly string[];
  /** An open hold, or pain today: stop. */
  stopped: boolean;
  /** Days that make the week repeat, see `repeats`. */
  heldDays?: readonly string[];
}

/** The week repeats after a 4 or 5 any day, or a 3 on a Wednesday or Saturday: his bullpen became an arm care day, so he has not built it yet. */
export const repeats = (date: string, saved: number | null | undefined): boolean => (saved ?? 0) >= 5 || ((saved ?? 0) >= 3 && [3, 6].includes(at(date).getUTCDay()));

const fmt = (d: string) => at(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function ramp(input: RampInput): Ramp {
  const { today, penDays, painDays, stopped, heldDays = [], start } = input;
  const own = start ? ownStart(start, today, [...painDays, ...heldDays]) : null;
  // The first week he climbs, and the step he climbs from.
  const first = own ? Math.max(0, weekOf(own.pensFrom)) : 0;
  const firstRow = start?.level === 'pens' ? Math.min(penStep(start.pitches ?? 20), first, ROWS.length - 1) : 0;
  const now = Math.max(first, weekOf(today));
  const fullPlanned = weekStart(FULL_ROW);
  const weeks: RampWeek[] = [];
  let row = firstRow;
  let missedRun = 0;
  for (let w = first; w < now; w++) {
    const from = weekStart(w);
    const to = plus(from, 6);
    const inWeek = (d: string) => d >= from && d <= to && d >= RAMP_START && (!own || d >= own.pensFrom);
    const threw = penDays.some(inWeek);
    const hurt = painDays.some(inWeek);
    const held = heldDays.some(inWeek);
    if (threw && !hurt && !held) { weeks.push({ week: w, start: from, row, result: 'done' }); row = Math.min(row + 1, ROWS.length - 1); missedRun = 0; }
    else if (threw) { weeks.push({ week: w, start: from, row, result: 'held' }); missedRun = 0; }
    else { missedRun++; weeks.push({ week: w, start: from, row, result: 'missed' }); if (missedRun >= 2) row = Math.max(0, row - 1); }
  }
  // This week counts once he has thrown it.
  const thisFrom = weekStart(now);
  const doneNow = today >= RAMP_START && penDays.some((d) => d >= thisFrom && d <= today) && !painDays.some((d) => d >= thisFrom && d <= today);
  weeks.push({ week: now, start: thisFrom, row, result: own && today < own.pensFrom ? 'ahead' : 'now' });
  const behind = Math.max(0, now - row);
  const fullOn = weekStart(now + Math.max(0, FULL_ROW - row));
  const gameReadyOn = weekStart(now + Math.max(0, ROWS.length - 1 - row));
  for (let k = 1; row + k < ROWS.length && k <= 12; k++) weeks.push({ week: now + k, start: weekStart(now + k), row: row + k, result: 'ahead' });
  const base = { own, row: ROWS[row], behind, fullOn, fullPlanned, gameReadyOn, weeks };

  if (stopped) return { ...base, state: 'stopped', headline: 'Stopped: athletic trainer first', why: 'Pain, a restriction or an open hold. No throwing until the athletic trainer clears it. The plan picks up where it left off.' };
  // Never rushed: a pitcher who is behind opens the season with a shorter count, and pitches in no game before he is built for one.
  const last = ROWS.length - 1;
  const atOpener = row + last - now;
  const gameWeek = weekStart(now + Math.max(0, GAME_ROW - row));
  const opener = behind <= 0 || row >= GAME_ROW ? ''
    : now <= last && atOpener >= GAME_ROW ? ` He opens the season at about ${bigDay(ROWS[atOpener])} pitches, not ${bigDay(ROWS[last])}.`
      : ` First game no sooner than the week of ${fmt(gameWeek)}, at about ${bigDay(ROWS[GAME_ROW])} pitches.`;
  if (own && today < own.pensFrom && own.catchWeeks.length) return { ...base, state: 'catch', headline: 'Catch first', why: `Bullpens start ${fmt(own.pensFrom)}, or the next bullpen day after it: ${bigDay(ROWS[row])} pitches at ${ROWS[row].effort}.${opener}` };
  if (today < RAMP_START) return { ...base, state: 'not-started', headline: 'On track', why: `Next bullpen: ${bigDay(ROWS[0])} pitches at ${ROWS[0].effort}. 100% the week of ${fmt(fullPlanned)} if every week goes to plan.` };
  if (row >= FULL_ROW) return { ...base, state: 'full', headline: 'At 100%', why: doneNow ? 'This week\u2019s bullpen is done.' : `This week: ${daysLine(ROWS[row])}.` };
  const lastMiss = [...weeks].reverse().find((w) => w.result === 'missed' || w.result === 'held');
  // Placed later than the team is his plan, not a missed week.
  const missed = behind - (first - firstRow);
  if (own && missed <= 0 && behind > 0) return { ...base, state: 'on-track', headline: 'On his own start', why: `100% the week of ${fmt(fullOn)} if every week\u2019s bullpen gets thrown. The team gets there the week of ${fmt(fullPlanned)}.${opener}` };
  if (behind > 0) return { ...base, state: 'behind', headline: `${missed} week${missed === 1 ? '' : 's'} behind${own ? ' his start' : ''}`, why: `${lastMiss?.result === 'held' ? 'A week repeated after a sore check-in' : 'A missed week'} moves 100% to the week of ${fmt(fullOn)} (planned ${fmt(fullPlanned)}). Missed pitches are never made up.${opener}` };
  return { ...base, state: 'on-track', headline: 'On track', why: `100% the week of ${fmt(fullOn)} if every week\u2019s bullpen gets thrown.` };
}

/** The catch weeks and the first day a bullpen is allowed. A catch week with pain or a sore check-in repeats. */
function ownStart(start: Start, today: string, badDays: readonly string[]): NonNullable<Ramp['own']> {
  const n = STARTS.find((x) => x.id === start.level)!.catchWeeks;
  const catchWeeks: Array<CatchRow & { start: string }> = [];
  let day = start.from;
  for (let k = CATCH_ROWS.length - n; k < CATCH_ROWS.length;) {
    const end = plus(day, 6);
    catchWeeks.push({ ...CATCH_ROWS[k], start: day });
    if (!badDays.some((d) => d >= day && d <= end && d <= today)) k++;
    day = plus(day, 7);
  }
  return { from: start.from, pensFrom: day < RAMP_START ? RAMP_START : day, catchWeeks };
}

/** A day before the mound: how much catch, and whether he throws at all. Null on the regular plan. */
export interface CatchDay { throws: number; feet: number; on: boolean }
export function catchDay(r: Ramp, date: string): CatchDay | null {
  if (!r.own || r.state === 'stopped' || date < r.own.from) return null;
  const w = r.own.catchWeeks.find((x) => date >= x.start && date <= plus(x.start, 6));
  if (w) return { throws: w.throws, feet: w.feet, on: w.days.includes(at(date).getUTCDay()) };
  const top = CATCH_ROWS[CATCH_ROWS.length - 1];
  // His first mound week has one bullpen, on Saturday. Wednesday is still catch.
  const early = date >= RAMP_START && !rowOn(r, date)?.early && at(date).getUTCDay() < 4;
  return early ? { throws: top.throws, feet: top.feet, on: at(date).getUTCDay() !== 0 } : null;
}
/** "Catch 3 days, 25 throws out to 60 feet" */
export const catchLine = (w: CatchRow) => `Catch ${w.days.length} days, ${w.throws} throws out to ${w.feet} feet`;
export const catchNow = (r: Ramp, today: string) => r.own?.catchWeeks.find((x) => today >= x.start && today <= plus(x.start, 6)) ?? null;

/** The coach phone's records for one pitcher, as ramp input. */
export function rampFromRecords(today: string, r: {
  sessions: ReadonlyArray<{ date: string; stopped?: boolean; status?: string }>;
  other: ReadonlyArray<{ date: string; kind: string }>;
  checkins: ReadonlyArray<{ date: string; flag?: string; armFeel?: string; restriction?: string; armScale?: number | null; timing?: string }>;
  concerns: ReadonlyArray<{ blocking: boolean; resolvedAt: string | null }>;
  start?: Start | null;
}): Ramp {
  const penDays = [...r.sessions.filter((s) => !s.stopped).map((s) => s.date), ...r.other.filter((o) => o.kind === 'outing').map((o) => o.date)];
  const hurt = (c: RampCheck) => c.flag === 'pain' || c.flag === 'restriction' || c.armFeel === 'pain' || c.restriction === 'yes';
  const painDays = r.checkins.filter(hurt).map((c) => c.date);
  const heldDays = r.checkins.filter((c) => c.timing !== 'after' && repeats(c.date, c.armScale)).map((c) => c.date);
  const stopped = r.concerns.some((c) => c.blocking && !c.resolvedAt) || r.checkins.some((c) => c.date === today && hurt(c));
  return ramp({ today, penDays, painDays, heldDays, stopped, start: r.start });
}
type RampCheck = { flag?: string; armFeel?: string; restriction?: string };

/** The step he is on that day. Null before the ramp starts or when stopped. */
export function rowOn(r: Ramp, date: string): Row | null {
  if (r.state === 'stopped' || date < RAMP_START || (r.own && date < r.own.pensFrom)) return null;
  const w = r.weeks.find((x) => date >= x.start && date <= plus(x.start, 6));
  return ROWS[w ? w.row : r.row.week];
}

/** The mound work for a given day of his plan, in plain words. Null before the ramp starts or when stopped. */
export function penLine(r: Ramp, date: string): string | null {
  const row = rowOn(r, date);
  if (!row || catchDay(r, date)) return null;
  if (row.week >= GAME_ROW) return `Bullpen: Up to ${row.late!.n} pitches on the day your coach picks, ${row.early!.n} in a short bullpen on the other.`;
  const day = (at(date).getUTCDay() >= 4 ? row.late : row.early) ?? row.late!;
  return `Bullpen: Up to ${day.n} pitches ${day.what === 'live hitters' ? 'to live hitters ' : ''}at ${day.effort}.`;
}
