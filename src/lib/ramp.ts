// The road to the season: one row a week from the first bullpen (Sat Jan 2) to full effort and the first game.
// The one source for the count: the team schedule and Game readiness read these rows too.
// Coaching practice, not tested values (started from "Preseason throwing ramp to March 10").
// Plain date rules, no AI. A pitcher climbs one row for each week he throws a bullpen without pain. A missed or
// held week repeats the row; each extra week missed in a row also steps back one row. Missed pitches are never made up.
// Pain, a restriction or an open hold stops the climb until the athletic trainer clears him.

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
  { week: 7, early: pen(35, '90 to 95%'), late: easy(15), effort: '90 to 95%', pct: 95, focus: 'Wednesday: full effort, all pitches. Saturday: long toss or pulldowns first' },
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
  if (today < RAMP_START) return { ...base, state: 'not-started', headline: 'Week 1', why: `First bullpen: ${bigDay(ROWS[0])} pitches at ${ROWS[0].effort}. 100% the week of ${fmt(fullPlanned)} if every week goes to plan.` };
  if (holding) return { ...base, state: 'holding', headline: 'Holding this step', why: 'Arm health is the main focus, so this step repeats until a coach changes it. Missed pitches are never made up.' };
  if (row >= FULL_ROW) return { ...base, state: 'full', headline: 'At 100%', why: doneNow ? 'This week\u2019s bullpen is done.' : `This week: ${daysLine(ROWS[row])}.` };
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

/** The mound work for a given day of his plan, in plain words. Null before the ramp starts or when stopped. */
export function penLine(r: Ramp, date: string): string | null {
  const row = rowOn(r, date);
  if (!row) return null;
  if (row.week >= GAME_ROW) return `Bullpen: Up to ${row.late!.n} pitches on the day your coach picks, ${row.early!.n} in a short bullpen on the other.`;
  const day = (at(date).getUTCDay() >= 4 ? row.late : row.early) ?? row.late!;
  return `Bullpen: Up to ${day.n} pitches ${day.what === 'live hitters' ? 'to live hitters ' : ''}at ${day.effort}.`;
}
