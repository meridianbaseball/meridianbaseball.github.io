// The road to the season: one row a week from the first bullpen (Sat Jan 2) to full effort and the first game.
// Rows are the Group A table in "Preseason throwing ramp to March 10" (coaching practice, not tested values).
// Plain date rules, no AI. A pitcher climbs one row for each week he throws a bullpen without pain. A missed or
// held week repeats the row; each extra week missed in a row also steps back one row. Missed pitches are never made up.
// Pain, a restriction or an open hold stops the climb until the athletic trainer clears him.

export interface Row { week: number; pitches: string; effort: string; pct: number; focus: string }

export const RAMP_START = '2027-01-02';
/** Weeks run Sunday to Saturday. The Jan 2 bullpen is the last day of the first plan week. */
export const ROWS: Row[] = [
  { week: 0, pitches: '20', effort: 'about 80%', pct: 80, focus: 'Fastball and changeup, command first' },
  { week: 1, pitches: '20', effort: 'about 80%', pct: 80, focus: 'Fastball and changeup, command first' },
  { week: 2, pitches: '25', effort: '80 to 85%', pct: 85, focus: 'Fastball and changeup, a few more pitches' },
  { week: 3, pitches: '30', effort: 'about 85%', pct: 85, focus: 'Add your breaking ball, about 5 easy ones' },
  { week: 4, pitches: '2 bullpens of 20 to 25', effort: 'about 85%', pct: 85, focus: 'Second weekly bullpen starts short' },
  { week: 5, pitches: '25', effort: 'about 85%', pct: 85, focus: 'Lighter week to absorb the build' },
  { week: 6, pitches: '30 Wednesday, 15 easy Saturday', effort: 'about 90%', pct: 90, focus: 'Wednesday: last 5 fastballs at full effort. Saturday: farthest long toss, then a short easy bullpen' },
  { week: 7, pitches: '35 Wednesday, 15 easy Saturday', effort: '90 to 95%', pct: 95, focus: 'Wednesday: full effort, all pitches. Saturday: long toss or pulldowns, then a short easy bullpen' },
  { week: 8, pitches: '35, then live hitters 15 to 25', effort: '100%', pct: 100, focus: 'Full effort. First live at-bats' },
  { week: 9, pitches: 'Live or simulated game 35 to 45, or 15 to 25 in relief', effort: '100%', pct: 100, focus: 'Up and down between innings' },
  { week: 10, pitches: 'First game: about 45 to 55 starting, 15 to 30 in relief', effort: '100%', pct: 100, focus: 'Game ready' },
];
export const FULL_ROW = ROWS.findIndex((r) => r.pct === 100);

const at = (d: string) => new Date(`${d}T12:00:00Z`);
export const plus = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const sunday = (d: string) => plus(d, -at(d).getUTCDay());
const weeksBetween = (a: string, b: string) => Math.round((at(sunday(b)).getTime() - at(sunday(a)).getTime()) / (7 * 86400000));
/** Plan week number for a date: 0 is the week of Jan 2. */
export const weekOf = (d: string) => weeksBetween(RAMP_START, d);
export const weekStart = (w: number) => plus(sunday(RAMP_START), w * 7);

/** While arm health is his main focus: the last step at about 85%. He never holds above it. */
export const ARM_FIRST_ROW = 5;

export type RampState = 'holding' | 'not-started' | 'on-track' | 'behind' | 'stopped' | 'full';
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
}

export interface RampInput {
  today: string;
  /** Days he threw a bullpen, outing or game (charted, logged by hand, or from his app). */
  penDays: readonly string[];
  /** Days with pain or a restriction at check-in. */
  painDays: readonly string[];
  /** An open hold, or pain today: stop. */
  stopped: boolean;
  /** Days his arm number was well above his usual: that week repeats. */
  heldDays?: readonly string[];
  /** Stretches when a coach had arm health as his main focus (to = the day it ended). Those weeks repeat, at 85% or less. */
  armFirst?: ReadonlyArray<{ from: string; to: string | null }>;
}

export function ramp(input: RampInput): Ramp {
  const { today, penDays, painDays, stopped, heldDays = [], armFirst = [] } = input;
  const armFirstIn = (from: string, to: string) => armFirst.some((x) => x.from <= to && (x.to === null || x.to > from));
  const now = Math.max(0, weekOf(today));
  const fullPlanned = weekStart(FULL_ROW);
  const weeks: RampWeek[] = [];
  let row = 0;
  let missedRun = 0;
  for (let w = 0; w < now; w++) {
    const from = weekStart(w);
    const to = plus(from, 6);
    const inWeek = (d: string) => d >= from && d <= to && d >= RAMP_START;
    const threw = penDays.some(inWeek);
    const hurt = painDays.some(inWeek);
    const armWeek = armFirstIn(from, to);
    if (armWeek) row = Math.min(row, ARM_FIRST_ROW);
    const held = armWeek || heldDays.some(inWeek);
    if (threw && !hurt && !held) { weeks.push({ week: w, start: from, row, result: 'done' }); row = Math.min(row + 1, ROWS.length - 1); missedRun = 0; }
    else if (threw) { weeks.push({ week: w, start: from, row, result: 'held' }); missedRun = 0; }
    else { missedRun++; weeks.push({ week: w, start: from, row, result: 'missed' }); if (missedRun >= 2) row = Math.max(0, row - 1); }
  }
  // This week counts once he has thrown it.
  const holding = armFirst.some((x) => x.from <= today && (x.to === null || x.to > today));
  if (holding) row = Math.min(row, ARM_FIRST_ROW);
  const thisFrom = weekStart(now);
  const doneNow = today >= RAMP_START && penDays.some((d) => d >= thisFrom && d <= today) && !painDays.some((d) => d >= thisFrom && d <= today);
  weeks.push({ week: now, start: thisFrom, row, result: 'now' });
  const behind = Math.max(0, now - row);
  const fullOn = weekStart(now + Math.max(0, FULL_ROW - row));
  const gameReadyOn = weekStart(now + Math.max(0, ROWS.length - 1 - row));
  if (!holding) for (let k = 1; row + k < ROWS.length && k <= 12; k++) weeks.push({ week: now + k, start: weekStart(now + k), row: row + k, result: 'ahead' });
  const base = { row: ROWS[row], behind, fullOn, fullPlanned, gameReadyOn, weeks };
  const fmt = (d: string) => at(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

  if (stopped) return { ...base, state: 'stopped', headline: 'Stopped: athletic trainer first', why: 'Pain, a restriction or an open hold. No throwing until the athletic trainer clears it. The plan picks up where it left off.' };
  if (today < RAMP_START) return { ...base, state: 'not-started', headline: 'Week 1', why: `First bullpen: ${ROWS[0].pitches} pitches at ${ROWS[0].effort}. 100% the week of ${fmt(fullPlanned)} if every week goes to plan.` };
  if (holding) return { ...base, state: 'holding', headline: 'Holding this step', why: 'Arm health is the main focus, so this step repeats until a coach changes it. Missed pitches are never made up.' };
  if (row >= FULL_ROW) return { ...base, state: 'full', headline: 'At 100%', why: doneNow ? 'This week\u2019s bullpen is done.' : `This week: ${ROWS[row].pitches}.` };
  const lastMiss = [...weeks].reverse().find((w) => w.result === 'missed' || w.result === 'held');
  if (behind > 0) return { ...base, state: 'behind', headline: `${behind} week${behind === 1 ? '' : 's'} behind`, why: `${lastMiss?.result === 'held' ? 'A week repeated after a sore check-in' : 'A missed week'} moves 100% to the week of ${fmt(fullOn)} (planned ${fmt(fullPlanned)}). Missed pitches are never made up.` };
  return { ...base, state: 'on-track', headline: 'On track', why: `100% the week of ${fmt(fullOn)} if every week\u2019s bullpen gets thrown.` };
}

/** Radar cap from his top fastball: the row's percent of his best, in mph. Calculated, never shown without his best on file. */
export function capMph(topFb: number | null, row: Row): number | null {
  return topFb && row.pct < 100 ? Math.round(topFb * row.pct / 100) : null;
}

/** The coach phone's records for one pitcher, as ramp input. */
export function rampFromRecords(today: string, r: {
  sessions: ReadonlyArray<{ date: string; stopped?: boolean; status?: string }>;
  other: ReadonlyArray<{ date: string; kind: string }>;
  checkins: ReadonlyArray<{ date: string; flag?: string; armFeel?: string; restriction?: string; armScale?: number | null; timing?: string }>;
  concerns: ReadonlyArray<{ blocking: boolean; resolvedAt: string | null }>;
  armFirst?: RampInput['armFirst'];
}): Ramp {
  const penDays = [...r.sessions.filter((s) => !s.stopped).map((s) => s.date), ...r.other.filter((o) => o.kind === 'outing').map((o) => o.date)];
  const hurt = (c: RampCheck) => c.flag === 'pain' || c.flag === 'restriction' || c.armFeel === 'pain' || c.restriction === 'yes';
  const painDays = r.checkins.filter(hurt).map((c) => c.date);
  const heldDays = r.checkins.filter((c) => typeof c.armScale === 'number' && c.armScale >= 5).map((c) => c.date);
  const stopped = r.concerns.some((c) => c.blocking && !c.resolvedAt) || r.checkins.some((c) => c.date === today && hurt(c));
  return ramp({ today, penDays, painDays, heldDays, stopped, armFirst: r.armFirst });
}
type RampCheck = { flag?: string; armFeel?: string; restriction?: string };

/** The step he is on that day. Null before the ramp starts or when stopped. */
export function rowOn(r: Ramp, date: string): Row | null {
  if (r.state === 'stopped' || date < RAMP_START) return null;
  const w = r.weeks.find((x) => date >= x.start && date <= plus(x.start, 6));
  return ROWS[w ? w.row : r.row.week];
}

/** The bullpen for a given day of his plan, in plain words. Null before the ramp starts or when stopped. */
export function penLine(r: Ramp, date: string): string | null {
  const row = rowOn(r, date);
  return row && `Bullpen: ${row.pitches.replace(/^2 bullpens of | Wednesday.*$/g, '')} pitches at ${row.effort}.`;
}
