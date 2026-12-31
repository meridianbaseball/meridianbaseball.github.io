// The team schedule: practices, open sessions, games and days a coach is out, plus a builder that lays out
// January 2 to the end of the season inside the rules. Plain date rules, no AI. The coach can change anything.
// Rules checked Dec 29, 2026: IDHSAA 2026-27 Rules 8-12-2 and 17, the IDHSAA 2027 baseball sheet, and the West Ada
// athletics handbook dated July 2023 (sections 37, 52, 59; the newer one could not be opened).

import { ROWS, weekOf as rampWeek } from './ramp';

/** open = open throwing, coaches supervise only. lesson = one coach with one or two players. */
export type SchedKind = 'open' | 'lesson' | 'practice' | 'game' | 'date';
export type SchedLevel = 'All' | 'Varsity' | 'JV' | 'Freshman';

/** One piece of a practice. open = players work on their own and coaches supervise; team = official practice, full coaching. */
export interface Block { min: number; title: string; detail: string; mode: 'open' | 'team' }

export interface SchedEvent {
  id: string;
  date: string;
  /** "HH:MM", or empty when the time is not set yet. */
  start: string;
  end: string;
  kind: SchedKind;
  title: string;
  place: string;
  level: SchedLevel;
  /** What pitchers do that day. Players see this. */
  plan: string;
  /** Coaches only. */
  coachNote: string;
  /** Not used since the staff chose two players at a time. Stays 0. */
  groupMin: number;
  /** The practice, piece by piece. Minutes add up to the session. */
  blocks?: Block[];
  /** The coach who took it. */
  lead?: string;
  /** Lesson only: the one or two pitchers being coached. Coaches only. */
  players?: string[];
  /** Made by the builder and not touched since; building again replaces it. */
  built: boolean;
  updatedAt: string;
}

export interface Away {
  id: string;
  who: string;
  from: string;
  to: string;
  /** Free before this time on those days, "HH:MM". Empty means out all day. */
  freeBefore: string;
}

export const FIRST_PRACTICE = '2027-02-26';
export const FIRST_GAME = '2027-03-10';
export const SEASON_START = '2027-01-02';
export const DISTRICT_DONE = '2027-05-08';
export const STATE_END = '2027-05-22';
export const DAY_CAP_MIN = 180;
export const PRACTICE_DAYS_NEEDED = 10;
export const GAME_CAP = 22;

/** West Ada days with no school that fall on a weekday, January to May 2027. */
export const NO_SCHOOL: Record<string, string> = {
  '2027-01-04': 'No students', '2027-01-18': 'MLK Day', '2027-01-27': 'No students', '2027-02-15': 'Presidents\u2019 Day', '2027-03-03': 'No students',
  '2027-03-15': 'Spring break', '2027-03-16': 'Spring break', '2027-03-17': 'Spring break', '2027-03-18': 'Spring break', '2027-03-19': 'Spring break', '2027-04-09': 'No school',
};

/** Varsity and JV games posted on MaxPreps as of Dec 16, 2026. [date, time, opponent, home, conference, level] */
export const GAMES: Array<[string, string, string, boolean, boolean, SchedLevel]> = [
  ['2027-03-10', '19:00', 'Borah', true, false, 'Varsity'],
  ['2027-03-11', '19:00', 'Kuna', true, false, 'Varsity'],
  ['2027-03-13', '11:00', 'Mountain Home', false, false, 'Varsity'],
  ['2027-03-16', '15:00', 'Columbia', true, false, 'Varsity'],
  ['2027-03-23', '19:00', 'Timberline', false, false, 'Varsity'],
  ['2027-03-25', '16:00', 'Centennial', true, false, 'JV'],
  ['2027-03-25', '18:30', 'Centennial', true, true, 'Varsity'],
  ['2027-03-30', '19:00', 'Borah', false, true, 'Varsity'],
  ['2027-04-01', '19:00', 'Middleton', false, true, 'Varsity'],
  ['2027-04-06', '19:00', 'Ridgevue', true, true, 'Varsity'],
  ['2027-04-07', '19:00', 'Eagle', false, true, 'Varsity'],
  ['2027-04-08', '18:30', 'Eagle', false, false, 'JV'],
  ['2027-04-08', '19:00', 'Owyhee', true, true, 'Varsity'],
  ['2027-04-13', '19:00', 'Kuna', false, true, 'Varsity'],
  ['2027-04-14', '16:30', 'Capital', false, false, 'JV'],
  ['2027-04-14', '19:00', 'Capital', false, true, 'Varsity'],
  ['2027-04-16', '19:00', 'Boise', true, true, 'Varsity'],
  ['2027-04-20', '19:00', 'Rocky Mountain', true, true, 'Varsity'],
  ['2027-04-22', '19:00', 'Mountain View', false, true, 'Varsity'],
  ['2027-04-23', '19:00', 'Timberline', true, true, 'Varsity'],
  ['2027-04-26', '19:00', 'Mountain Home', true, false, 'Varsity'],
];

const at = (d: string) => new Date(`${d}T12:00:00Z`);
export const weekday = (d: string) => at(d).getUTCDay();
export function plusDays(d: string, n: number): string {
  const x = at(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export const daysUntil = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / 86400000);
const versus = (opp: string, home: boolean) => `${home ? 'vs' : 'at'} ${opp}`;
export interface Opener { date: string; title: string }
/** The first game on the shared schedule, or the posted opener when there is no schedule to read. */
export function firstGame(events: Array<Pick<SchedEvent, 'kind' | 'date' | 'title'>>): Opener {
  const g = events.filter((e) => e.kind === 'game').sort((a, b) => a.date.localeCompare(b.date))[0];
  return g ? { date: g.date, title: g.title } : { date: FIRST_GAME, title: versus(GAMES[0][2], GAMES[0][3]) };
}
/** The Sunday that starts this day's week, the way Rule 8-12-2 counts weeks. */
export const weekOf = (d: string) => plusDays(d, -weekday(d));

export const minutesOf = (t: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export function addMinutes(t: string, n: number): string {
  const m = minutesOf(t);
  if (m === null) return '';
  const x = Math.min(m + n, 23 * 60 + 59);
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
}
export function clock(t: string): string {
  const m = minutesOf(t);
  if (m === null) return '';
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
export const timeLine = (e: Pick<SchedEvent, 'start' | 'end' | 'kind'>) => (e.start ? `${clock(e.start)}${e.end ? ` to ${clock(e.end)}` : ''}` : e.kind === 'date' ? '' : 'Time not set');
export const hours = (min: number) => `${Math.round((min / 60) * 10) / 10}`;
export const byTime = (a: SchedEvent, b: SchedEvent) => a.date.localeCompare(b.date) || (a.start || '99').localeCompare(b.start || '99') || a.id.localeCompare(b.id);

export interface BuildSettings {
  wedStart1: string;
  wedStart2: string;
  satStart: string;
  openMin: number;
  /** Two-player lessons on each offseason day, one after another, and how long each one is. */
  lessons: number;
  lessonMin: number;
  weekdayStart: string;
  practiceMin: number;
  place: string;
  /** Pitchers who take turns in the lessons: first name and last initial. */
  pitchers: string[];
  /** Players see the schedule, and every change to it, once a coach turns this on. */
  live: boolean;
}
export const DEFAULTS: BuildSettings = { live: false, wedStart1: '', wedStart2: '', satStart: '09:00', openMin: 90, lessons: 3, lessonMin: 20, weekdayStart: '', practiceMin: 120, place: '', pitchers: [] };
/** Offseason sessions: what pitchers throw (the preseason ramp for a pitcher already throwing), then what the two-player lessons work on that day. */
/** The count and effort come from Road to the season, so the schedule and each player's road always match. */
const penPlan = (date: string, extra: string): string => {
  const row = ROWS[rampWeek(date)];
  const day = (weekday(date) >= 4 ? row.late : row.early)!;
  return `Bullpen up to ${day.n} pitches at ${day.effort}. ${extra}`;
};
const OPEN_PLAN: Record<string, [string, string, string]> = {
  '2027-01-02': ['Fastball and changeup.', 'His one focus', 'Film a few easy throws from the side. Pick the one thing he works on this month.'],
  '2027-01-06': ['Fastball and changeup.', 'Fastball command', 'Rocker throws, then walking windups, 3 to 5 each at catch-play effort. One target, middle of the zone.'],
  '2027-01-09': ['Fastball and changeup.', 'Changeup', 'Set his grip, then 5 to 8 easy throws with fastball arm speed.'],
  '2027-01-13': ['Fastball and changeup.', 'Windup and stretch', 'Front leg land strong, 3 to 5 throws each way. Same timing from both.'],
  '2027-01-16': ['Fastball and changeup.', 'Changeup off the fastball', 'Fastball, then changeup, same target and same arm speed. 3 to 5 pairs at catch-play effort.'],
  '2027-01-20': ['Add about 5 easy curveballs.', 'Curveball', 'Grip and release up close, then 5 to 8 easy spins to a partner.'],
  '2027-01-23': ['Add about 5 easy curveballs.', 'Curveball for a strike', 'Start it at the catcher\u2019s mask and let it fall in. 5 to 8 easy throws.'],
  '2027-01-27': ['Add about 5 easy curveballs.', 'Holding runners', 'Change your hold times. Time him to the plate with a phone, no throw needed.'],
  '2027-01-30': ['Add about 5 easy curveballs.', 'Fielding the position', 'Bunts and covering first. Footwork first, easy throws.'],
  '2027-02-03': ['Lighter week.', 'Changeup check', 'Same grip, same arm speed as the fastball. 5 easy throws.'],
  '2027-02-06': ['Lighter week.', 'Changeup check', 'Same grip, same arm speed as the fastball. 5 easy throws.'],
  '2027-02-10': ['Last 5 fastballs at full effort.', 'Full effort, same delivery', 'Drive drill, 3 to 5 throws at catch-play effort. Then talk through what stays the same at full effort.'],
  '2027-02-13': ['Long toss first.', 'Two-pitch sequences', 'Fastball sets up the changeup and curveball. He says his two best pairs out loud.'],
  '2027-02-17': ['All pitches.', 'Pickoffs', 'Pivot pickoffs, 3 to 5 easy throws, then the move to first.'],
  '2027-02-20': ['Long toss or pulldowns first.', 'His one focus', 'Film a few easy throws again. Compare them with January.'],
  '2027-02-24': ['All pitches.', 'Game routine', 'He writes his warm-up, between innings and day-after routine.'],
};

/** Open throwing: each player works through his own app. Coaches supervise only. */
export function openBlocks(total: number, plan: string): Block[] {
  return [
    { min: 15, title: 'Warm-up', detail: 'Moving warm-up, mobility and light bands from your app.', mode: 'open' },
    { min: Math.max(10, total - 25), title: 'Throwing', detail: plan, mode: 'open' },
    { min: 10, title: 'Cool-down', detail: 'Band cool-down and stretches. Enter how sore your arm is.', mode: 'open' },
  ];
}

const FIELDING: Array<[string, string]> = [
  ['Bunts', 'Field it, set the feet, throw to first and third.'],
  ['Covering first', 'Break on every ball to the right side. Touch the inside of the bag.'],
  ['Pickoffs', 'Moves to first and second, holding runners between them.'],
  ['Comebackers and double plays', 'Turn, find the base, firm throw to the middle infielder.'],
];

/** Official practice: everything can be coached. The mound piece takes whatever time the rest leaves. */
export function practiceBlocks(total: number, plan: string, n: number, light: boolean): Block[] {
  const [f, how] = FIELDING[n % FIELDING.length];
  const strength = !light && total >= 105;
  const rest = 15 + 15 + 20 + 10 + (strength ? 15 : 0);
  const out: Block[] = [
    { min: 15, title: 'Warm-up', detail: 'Moving warm-up, mobility and light bands from your app.', mode: 'team' },
    { min: 15, title: 'Catch play', detail: light ? 'Short and easy.' : 'Out to long toss on a line, then 3 to 5 rocker throws.', mode: 'team' },
    { min: 20, title: f, detail: how, mode: 'team' },
    { min: Math.max(10, total - rest), title: light ? 'Light day' : 'Mound work', detail: plan, mode: 'team' },
  ];
  if (strength) out.push({ min: 15, title: 'Strength', detail: 'What your strength coach has for the day. Skip it the day before you pitch.', mode: 'team' });
  out.push({ min: 10, title: 'Cool-down', detail: 'Band cool-down and stretches. Enter how sore your arm is.', mode: 'team' });
  return out;
}

/** The ten practice days before the opener. Big pitching days land on Mar 4 and 5; nobody throws both. */
const PRE_PLAN: Record<string, string> = {
  '2027-02-26': 'Catch play and fielding. No bullpens, two days after the last one.',
  '2027-02-27': 'Live hitters: up to 20 pitches each.',
  '2027-03-01': 'Catch play, bunts and covering first. Pitchers who did not face hitters Saturday throw a bullpen.',
  '2027-03-02': 'Short bullpen, up to 15 pitches.',
  '2027-03-03': 'Light catch play, holding runners.',
  '2027-03-04': 'Simulated game, group 1: the March 10 and 11 starters up to 45 pitches with breaks between innings.',
  '2027-03-05': 'Simulated game, group 2: the March 13 starter up to 45 pitches, relievers up to 25.',
  '2027-03-06': 'Recovery throwing for anyone who pitched Thursday or Friday. Team defense.',
  '2027-03-08': 'March 10 and 11 starters: short bullpen, up to 15 pitches. Signs and game routine.',
  '2027-03-09': 'Light day before the opener. March 13 starter: short bullpen, up to 15 pitches.',
};

/** Practice days in season get their pitching plan from the games around them. */
function seasonPlan(date: string, gameDays: Set<string>): string {
  const y = gameDays.has(plusDays(date, -1));
  const t = gameDays.has(plusDays(date, 1));
  if (y && t) return 'Recovery throwing for whoever pitched yesterday. Everyone else light, fielding and pickoffs.';
  if (y) return 'Recovery throwing for whoever pitched yesterday. Bullpens for pitchers who have not thrown in games.';
  if (t) return 'Light catch play and fielding. Tomorrow\u2019s pitchers stay off the mound.';
  return 'Starters\u2019 bullpen between games. Relievers face hitters if they are rested.';
}

const event = (e: Partial<SchedEvent> & Pick<SchedEvent, 'id' | 'date' | 'kind' | 'title'>): SchedEvent => ({
  start: '', end: '', place: '', level: 'All', plan: '', coachNote: '', groupMin: 0, built: true, updatedAt: new Date().toISOString(), ...e,
});

/** True when this coach is out for the whole event: all day, or past the time he is free until. */
export function isOut(a: Away, e: Pick<SchedEvent, 'date' | 'start' | 'end'>): boolean {
  if (e.date < a.from || e.date > a.to) return false;
  if (!a.freeBefore) return true;
  const until = minutesOf(a.freeBefore);
  const start = minutesOf(e.start);
  const end = minutesOf(e.end) ?? start;
  return until === null || start === null || (end ?? 0) > until;
}

/** Lays out every open session, practice, game and key date from January 2 to state. */
export function buildSchedule(s: BuildSettings, away: Away[], coach = 'Coach Rouse'): SchedEvent[] {
  const out: SchedEvent[] = [];
  const mine = away.filter((a) => a.who.trim() === coach);

  // Offseason: open throwing Wednesday (two sessions) and Saturday until the first official practice, then two-player
  // lessons once it is over. More than two players in one place counts as open throwing, so the two never overlap.
  for (const [planned, [extra, topic, how]] of Object.entries(OPEN_PLAN)) {
    const plan = penPlan(planned, extra);
    const wed = weekday(planned) === 3;
    const outAt = (date: string, start: string) => mine.some((a) => isOut(a, { date, start, end: start ? addMinutes(start, s.openMin) : '' }));
    // The coach is out Wednesday but not Tuesday: hold it Tuesday. Free only early on a Saturday: finish before he has to leave.
    const dayBefore = plusDays(planned, -1);
    const date = wed && outAt(planned, s.wedStart1) && !outAt(dayBefore, s.wedStart1) ? dayBefore : planned;
    const early = !wed ? mine.find((a) => a.freeBefore && planned >= a.from && planned <= a.to) : undefined;
    const until = early ? minutesOf(early.freeBefore) : null;
    const satStart = until !== null && until - s.openMin >= 420 ? addMinutes('00:00', until - s.openMin) : s.satStart;
    const starts = wed ? [s.wedStart1, s.wedStart2] : [satStart];
    starts.forEach((start, i) => {
      out.push(event({
        id: `b-${planned}-${i + 1}`, date, kind: 'open', title: wed ? `Open throwing ${i + 1}` : 'Open throwing', place: s.place,
        start, end: start ? addMinutes(start, s.openMin) : '', plan, blocks: openBlocks(s.openMin, plan),
      }));
    });
    const last = starts.every(Boolean) ? starts.map((x) => addMinutes(x, s.openMin)).sort()[starts.length - 1] : '';
    for (let i = 0; i < s.lessons; i++) {
      const start = last ? addMinutes(last, i * s.lessonMin) : '';
      out.push(event({ id: `t-${planned}-${i + 1}`, date, kind: 'lesson', title: topic, plan: how, place: s.place, start, end: start ? addMinutes(start, s.lessonMin) : '', players: [] }));
    }
  }

  // Games.
  const gameDays = new Set<string>();
  for (const [date, start, opp, home, conf, level] of GAMES) {
    if (level === 'Varsity') gameDays.add(date);
    out.push(event({ id: `g-${date}-${level}`, date, kind: 'game', start, level, title: `${home ? 'vs' : 'at'} ${opp}`, place: home ? 'Home' : 'Away', coachNote: conf ? 'Conference game' : '' }));
  }

  // Official practices: every day but Sunday to the opener, then weekdays around the games. Saturdays only when
  // the week has fewer than two games. The Friday after three straight game days is off.
  const lastGame = GAMES[GAMES.length - 1][0];
  let n = 0;
  for (let d = FIRST_PRACTICE; d < STATE_END; d = plusDays(d, 1)) {
    const wd = weekday(d);
    if (wd === 0 || gameDays.has(d) || d >= '2027-05-14') continue;
    if (d > FIRST_GAME && wd === 6) {
      const week = [...gameDays].filter((g) => weekOf(g) === weekOf(d)).length;
      if (week >= 2 || d > lastGame) continue;
    }
    if ([1, 2, 3].every((k) => gameDays.has(plusDays(d, -k)))) continue;
    const start = wd === 6 ? s.satStart : s.weekdayStart;
    const post = d > lastGame;
    const plan = PRE_PLAN[d] ?? (post ? 'Bullpens and rest follow the district bracket.' : seasonPlan(d, gameDays));
    const light = gameDays.has(plusDays(d, 1)) || ['2027-02-26', '2027-03-03', '2027-03-06'].includes(d);
    out.push(event({
      id: `b-${d}-1`, date: d, kind: 'practice', start, end: start ? addMinutes(start, s.practiceMin) : '', place: s.place,
      title: d > DISTRICT_DONE ? 'Practice, if we are still playing' : 'Practice',
      plan, blocks: practiceBlocks(s.practiceMin, plan, n++, light),
    }));
  }

  // Dates the state has posted.
  const key = (date: string, title: string, coachNote = '') => out.push(event({ id: `k-${date}`, date, kind: 'date', title, coachNote }));
  key(FIRST_PRACTICE, 'First official practice');
  key('2027-04-02', 'Higher pitch limits start', 'Rest chart changes: varsity 86 to 110 pitches needs 3 days, sub-varsity 61 to 85.');
  key(DISTRICT_DONE, 'District tournament done by today', 'District dates are not posted yet.');
  key('2027-05-14', 'State regional series, May 14 and 15');
  key('2027-05-20', 'State championships, May 20 to 22');
  return out.sort(byTime);
}

/** What a new build changes. Anything a coach added or changed stays as it is, and so does the past. */
export function buildChanges(have: SchedEvent[], away: Away[], s: BuildSettings, today: string): { put: SchedEvent[]; drop: string[] } {
  const keep = new Set(have.filter((e) => !e.built || e.date < today).map((e) => e.id));
  const fresh = buildSchedule(s, away).filter((e) => !keep.has(e.id));
  const turns = new Map(giveTurns([...have.filter((e) => keep.has(e.id)), ...fresh], s.pitchers, today).map((e) => [e.id, e]));
  const put = fresh.map((e) => turns.get(e.id) ?? e);
  const next = new Set(put.map((e) => e.id));
  return { put, drop: have.filter((e) => !keep.has(e.id) && !next.has(e.id)).map((e) => e.id) };
}

/** How many lessons each pitcher has. */
export function turnCount(events: SchedEvent[], pitchers: string[]): Map<string, number> {
  const n = new Map(pitchers.map((p) => [p, 0]));
  for (const e of events) if (e.kind === 'lesson') for (const p of e.players ?? []) if (n.has(p)) n.set(p, n.get(p)! + 1);
  return n;
}

/** Fills empty places in coming lessons. Whoever has had the fewest turns goes next. Names already picked stay.
 *  Returns only the lessons it changed. */
export function giveTurns(events: SchedEvent[], pitchers: string[], today: string): SchedEvent[] {
  const count = turnCount(events, pitchers);
  const last = new Map<string, string>();
  const out: SchedEvent[] = [];
  for (const e of events.filter((x) => x.kind === 'lesson').sort(byTime)) {
    const has = [...(e.players ?? [])];
    if (e.date >= today) {
      const sameDay = new Set(events.filter((x) => x.kind === 'lesson' && x.date === e.date && x.id !== e.id).flatMap((x) => out.find((o) => o.id === x.id)?.players ?? x.players ?? []));
      while (has.length < 2) {
        const next = pitchers.filter((p) => !has.includes(p) && !sameDay.has(p))
          .sort((a, b) => count.get(a)! - count.get(b)! || (last.get(a) ?? '').localeCompare(last.get(b) ?? '') || pitchers.indexOf(a) - pitchers.indexOf(b))[0];
        if (!next) break;
        has.push(next);
        count.set(next, count.get(next)! + 1);
      }
      if (has.length !== (e.players ?? []).length) out.push({ ...e, players: has });
    }
    for (const p of has) last.set(p, e.date);
  }
  return out;
}

export interface Check { level: 'fix' | 'ask' | 'ok'; text: string }
const short = (d: string) => at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const list = (ds: string[]) => [...new Set(ds)].map(short).join(', ');

/** Official practice days before the first game, counting at most six in a Sunday-to-Saturday week. */
export function practiceDaysBefore(events: SchedEvent[], game: string): number {
  const weeks = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.kind !== 'practice' || e.date < FIRST_PRACTICE || e.date >= game) continue;
    const w = weekOf(e.date);
    weeks.set(w, (weeks.get(w) ?? new Set()).add(e.date));
  }
  return [...weeks.values()].reduce((n, d) => n + Math.min(6, d.size), 0);
}

/** Everything about the schedule a coach should fix or ask about, from the written rules. */
export function checks(events: SchedEvent[], away: Away[]): Check[] {
  const out: Check[] = [];
  const meets = (a: SchedEvent, b: SchedEvent) => a.id !== b.id && a.date === b.date && a.start && b.start && a.start < b.end && b.start < a.end;
  const lessons = events.filter((e) => e.kind === 'lesson');
  const mixed = lessons.filter((l) => events.some((e) => (e.kind === 'open' || e.kind === 'lesson') && meets(l, e)));
  if (mixed.length) out.push({ level: 'fix', text: `Two-player turns overlap something else: ${list(mixed.map((e) => e.date))}. More than two players in one place counts as open throwing, and coaches can\u2019t teach.` });
  const sundays = events.filter((e) => e.kind !== 'date' && weekday(e.date) === 0);
  if (sundays.length) out.push({ level: 'fix', text: `West Ada does not allow Sunday practice: ${list(sundays.map((e) => e.date))}.` });
  const early = events.filter((e) => (e.kind === 'practice' && e.date < FIRST_PRACTICE) || (e.kind === 'game' && e.date < FIRST_GAME));
  if (early.length) out.push({ level: 'fix', text: `Official practice starts Feb 26 and games Mar 10. Too early: ${list(early.map((e) => e.date))}.` });

  const byDay = new Map<string, number>();
  for (const e of events) {
    const a = minutesOf(e.start), b = minutesOf(e.end);
    if (e.kind !== 'practice' || a === null || b === null) continue;
    byDay.set(e.date, (byDay.get(e.date) ?? 0) + b - a);
  }
  const long = [...byDay].filter(([, m]) => m > DAY_CAP_MIN).map(([d]) => d);
  if (long.length) out.push({ level: 'fix', text: `Over West Ada\u2019s 3 hours of practice in a day: ${list(long)}.` });

  const first = events.filter((e) => e.kind === 'game').map((e) => e.date).sort()[0];
  if (first) {
    const n = practiceDaysBefore(events, first);
    if (n < PRACTICE_DAYS_NEEDED) out.push({ level: 'fix', text: `Only ${n} practice days before the ${short(first)} game. Each player needs 10.` });
    else if (n === PRACTICE_DAYS_NEEDED) out.push({ level: 'ask', text: `Exactly 10 practice days before the ${short(first)} game, and each player needs 10. A pitcher who misses one sits that game, unless he just finished another school sport.` });
  }
  const games = events.filter((e) => e.kind === 'game' && e.level === 'Varsity').length;
  if (games > GAME_CAP) out.push({ level: 'fix', text: `${games} varsity games. The limit is 22, or 20 plus a tournament up to 24.` });

  for (const who of [...new Set(away.map((a) => a.who))]) {
    const hit = events.filter((e) => e.kind !== 'date' && away.some((a) => a.who === who && isOut(a, e)));
    const g = hit.filter((e) => e.kind === 'game');
    const p = hit.filter((e) => e.kind !== 'game' && e.kind !== 'lesson' && !e.lead && who === 'Coach Rouse');
    if (g.length) out.push({ level: 'ask', text: `${who} is out for ${g.length === 1 ? 'a game' : `${g.length} games`}: ${g.map((e) => `${short(e.date)} ${e.title}`).join(', ')}.` });
    if (p.length) out.push({ level: 'ask', text: `Pick who runs it while ${who} is out: ${list(p.map((e) => e.date))}.` });
    const took = hit.filter((e) => e.lead === who);
    if (took.length) out.push({ level: 'fix', text: `${who} is out but down to run ${list(took.map((e) => e.date))}.` });
  }

  const closed = events.filter((e) => (e.kind === 'practice' || e.kind === 'open' || e.kind === 'game') && NO_SCHOOL[e.date]);
  if (closed.length) out.push({ level: 'ask', text: `No school on these days, so your AD and the district both need to OK them: ${list(closed.map((e) => e.date))}.` });
  return out;
}

/** What goes to players' phones and the coach view. No lessons, no names, no coach notes. */
export interface SharedSchedule { events: Array<Omit<SchedEvent, 'coachNote' | 'groupMin' | 'built' | 'updatedAt' | 'blocks' | 'lead' | 'players'> & { blocks?: Array<Omit<Block, 'mode'>> }>; away: Array<Omit<Away, 'id'>> }
export function forSharing(events: SchedEvent[], away: Away[]): SharedSchedule {
  return {
    events: events.filter((e) => e.kind !== 'lesson').sort(byTime).map(({ id, date, start, end, kind, title, place, level, plan, blocks }) => ({ id, date, start, end, kind, title, place, level, plan, blocks: (blocks ?? []).map(({ min, title: t, detail }) => ({ min, title: t, detail })) })),
    away: [...away].sort((a, b) => a.from.localeCompare(b.from)).map(({ who, from, to, freeBefore }) => ({ who, from, to, freeBefore })),
  };
}

export function awayLine(a: Omit<Away, 'id'>): string {
  const days = a.from === a.to ? short(a.from) : `${short(a.from)} to ${short(a.to)}`;
  return `${a.who} out ${days}${a.freeBefore ? `, free before ${clock(a.freeBefore)}` : ''}`;
}

/** The schedule as plain text, for a message to the staff. */
export function asText(s: SharedSchedule, from: string): string {
  const lines = s.events.filter((e) => e.date >= from).map((e) => {
    const day = at(e.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    const t = timeLine(e);
    return `${day}: ${e.kind === 'game' ? `${e.level} ` : ''}${e.title}${t ? `, ${t}` : ''}${e.place ? `, ${e.place}` : ''}`;
  });
  const out = s.away.filter((a) => a.to >= from).map(awayLine);
  return [...lines, ...(out.length ? ['', ...out] : [])].join('\n');
}
