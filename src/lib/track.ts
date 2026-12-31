// One main focus per pitcher, plus at most one second focus. Plain rules, no AI and no score.
// The app only suggests, from records it already has. Nothing changes for a pitcher until a coach picks it.
// Order (coaching judgment, not a tested rule): arm health, then velocity, then command, then arsenal.
// A focus also sets his week: velocity, skill, recovery and off days, with lifting and conditioning on four of them.
// All of it is fixed content. Light catch days are added one at a time as he climbs the road to the season, and
// full effort waits for the road. Pulldowns and max long toss are RJ's pick (Dec 30) for one velocity day a week, late in the road;
// weighted balls are not here.
import type { LabDB } from '../db';
import type { Athlete, CheckIn, Concern, Track, TrackId } from '../types';
import { DAILY_TITLE, EX, mobility, type Block, type Exercise, type Feel, type Plan } from '../plan/plans';
import { FIRST_PRACTICE, ROLE_SHORT, planForRole, type Role } from '../plan/cycle';
import { shown } from './armScale';
import { armHealth, median } from './armHealth';
import { MIN_RECENT_PITCHES, TOP_GAP, pitcherProgress, readStandards, type PitcherProgress, type VeloStandards } from './progress';

export const TRACKS: Array<{ id: TrackId; label: string; you: string }> = [
  { id: 'arm', label: 'Arm health', you: 'Get your arm feeling great' },
  { id: 'velo', label: 'Velocity', you: 'Throw harder' },
  { id: 'command', label: 'Command', you: 'Hit your spots' },
  { id: 'arsenal', label: 'Arsenal', you: 'Build your pitches' },
];
export const trackLabel = (id: TrackId) => TRACKS.find((t) => t.id === id)!.label;

// ---------------------------------------------------------------------------
// Suggestion

export interface Suggestion {
  /** Null when there is not enough to go on; `why` then says what is missing. */
  main: TrackId | null;
  second: TrackId | null;
  why: string;
  /** Rests on a small sample or on velocity below game effort. */
  early: boolean;
  /** Missing only because the coach has not entered his velocity standards. */
  needsStandard?: boolean;
}

const GAME_EFFORT = new Set(['100%', 'Game-like']);
/** Fewer pitchers than this with enough called pitches, and there is no staff middle to compare with. */
export const MIN_STAFF_FOR_COMMAND = 6;
const DAY = 86400000;
const ago = (d: string, today: string) => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / DAY);
const hurt = (c: CheckIn) => c.flag === 'pain' || c.flag === 'restriction' || c.armFeel === 'pain' || c.restriction === 'yes';

/** Why his arm comes first, or null. Draft thresholds for the athletic trainer, the same cutoff the daily plan uses. */
export function armReason(checkins: readonly CheckIn[], concerns: readonly Concern[], today: string): string | null {
  if (concerns.some((c) => c.blocking && !c.resolvedAt)) return 'Open hold. Athletic trainer first.';
  const recent = checkins.filter((c) => c.date <= today && ago(c.date, today) < 14);
  if (recent.some(hurt)) return 'Pain or a restriction reported in the last 2 weeks. Athletic trainer first.';
  if (armHealth(checkins, concerns, today).status === 'trainer') return 'Sore at two check-ins in a row. Athletic trainer before he throws again.';
  const sore = new Set(recent.filter((c) => (c.armScale ?? 0) >= 5).map((c) => c.date)).size;
  return sore >= 2 ? `Soreness of 4 or 5 on ${sore} days in the last 2 weeks.` : null;
}

/** The staff's middle Target %, from pitchers with a full bullpen of called pitches. Null under 6 pitchers. */
export function staffTarget(all: Iterable<PitcherProgress>): number | null {
  const v = [...all].filter((p) => p.target.recent !== null && p.target.recentN >= MIN_RECENT_PITCHES).map((p) => p.target.recent as number).sort((a, b) => a - b);
  if (v.length < MIN_STAFF_FOR_COMMAND) return null;
  const m = Math.floor(v.length / 2);
  return Math.round((v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) * 10) / 10;
}

export function suggestTrack(input: { arm: string | null; progress: PitcherProgress | undefined; standards: VeloStandards; staffTarget: number | null }): Suggestion {
  const { arm, progress: p, standards, staffTarget: mid } = input;
  const bar = standards.varsity ?? standards.starter;
  const enoughCalls = !!p && p.target.recent !== null && p.target.recentN >= MIN_RECENT_PITCHES;
  const lowCommand = enoughCalls && mid !== null && (p!.target.recent as number) < mid;
  if (arm) return { main: 'arm', second: lowCommand ? 'command' : null, why: arm, early: false };

  const top = p?.velo.recent ?? null;
  if (top === null) return { main: null, second: null, why: 'Needs a radar reading on his fastball.', early: false };
  if (bar === null) return { main: null, second: null, why: 'Needs your varsity velocity number.', early: false, needsStandard: true };
  const full = GAME_EFFORT.has(p!.veloEffort);
  const at = p!.veloEffort ? ` at ${p!.veloEffort}` : '';
  const checkTop = p!.topCheck.check ? ` Check that reading: more than ${TOP_GAP} mph above his next best.` : '';
  if (top < bar) {
    return { main: 'velo', second: lowCommand ? 'command' : null, early: !full, why: `Top fastball ${top}${at}, your varsity number is ${bar}.${full ? '' : ' Early read: he was not at full effort.'}${checkTop}` };
  }
  const velo = `Top fastball ${top}${at} meets your ${bar}.${checkTop}`;
  if (!enoughCalls || mid === null) return { main: null, second: null, why: `${velo} Needs more called pitches to compare command (${p!.target.recentN} for him, ${MIN_RECENT_PITCHES} each from ${MIN_STAFF_FOR_COMMAND} pitchers).`, early: false };
  const cmd = `On target ${p!.target.recent}% of ${p!.target.recentN}, staff middle is ${mid}%.`;
  if (lowCommand) return { main: 'command', second: 'arsenal', why: `${velo} ${cmd}`, early: false };
  return { main: 'arsenal', second: null, why: `${velo} ${cmd}`, early: false };
}

/** A suggestion for every pitcher, from this phone's records. */
export async function suggestAll(db: LabDB, today: string): Promise<Map<string, Suggestion>> {
  const [athletes, sessions, pitches, checkins, concerns] = await Promise.all([
    db.athletes.filter((a) => !a.archived && !a.staff).toArray(), db.sessions.toArray(), db.pitches.toArray(), db.checkins.toArray(), db.concerns.toArray(),
  ]);
  const progress = new Map(athletes.map((a) => [a.id, pitcherProgress(a.id, sessions, pitches, [])]));
  const mid = staffTarget(progress.values());
  const standards = readStandards();
  return new Map(athletes.map((a) => [a.id, suggestTrack({
    arm: armReason(checkins.filter((c) => c.athleteId === a.id), concerns.filter((c) => c.athleteId === a.id), today),
    progress: progress.get(a.id), standards, staffTarget: mid,
  })]));
}

// ---------------------------------------------------------------------------
// The coach's pick

/** High-intent work never sits beside an arm that comes first. */
export function secondAllowed(main: TrackId, second: TrackId): boolean {
  return main !== second && !(main === 'arm' && second === 'velo');
}

/** A new pick, keeping when each main focus started. A change on the same day replaces that day's entry. */
export function pickTrack(prev: Track | null | undefined, main: TrackId, second: TrackId | null, today: string): Track {
  const log = (prev?.log ?? []).filter((x) => x.from !== today);
  if (log.at(-1)?.main !== main) log.push({ main, from: today });
  return { main, second: second && secondAllowed(main, second) ? second : null, log };
}

export async function saveTrack(db: LabDB, a: Pick<Athlete, 'id' | 'track'>, main: TrackId, second: TrackId | null, today: string): Promise<void> {
  await db.athletes.update(a.id, { track: pickTrack(a.track, main, second, today), updatedAt: new Date().toISOString() });
}

/** The stretches of days when arm health was his main focus. Road to the season repeats its step in those weeks. */
export function armFirstDays(t: Track | null | undefined): Array<{ from: string; to: string | null }> {
  const log = t?.log ?? [];
  return log.flatMap((x, i) => (x.main === 'arm' ? [{ from: x.from, to: log[i + 1]?.from ?? null }] : []));
}

// ---------------------------------------------------------------------------
// What a day looks like

/** Which focus leads a kind of day: lift days suit velocity, the easy throwing day suits command or arsenal. */
export function leadFor(t: Pick<Track, 'main' | 'second'>, role: Role): TrackId {
  if (t.second === 'velo' && role === 'strength') return 'velo';
  if ((t.second === 'command' || t.second === 'arsenal') && role === 'prep') return t.second;
  return t.main;
}

/** The step of Road to the season he is on that day: percent effort and week. Null when unknown. */
export interface Step { pct: number; week: number }

const EASY = 'Easy today. Sleep 8 hours or more tonight.';
const LIFT = 'Lift as planned. Your throwing focus is back next time you throw.';

export function dayLine(id: TrackId, role: Role, step: Step | null): string | null {
  if (role === 'off') return null;
  if (id === 'arm') return { bullpen: 'Smooth and easy. No radar and no full-effort throws.', strength: 'Arm strength is the main job today. Slow and clean.', recover: 'Do every part of today\u2019s arm care.', prep: 'Full warm-up, then throw easy.' }[role];
  if (id === 'velo') {
    if (role === 'bullpen') return step && step.pct >= 100 ? 'Last 5 fastballs at full effort, radar on. They count in your pitch total.' : 'Stay at this week\u2019s effort. The lifting builds your speed now. Full effort comes later.';
    return { strength: 'Your biggest day. Jump and throw the med ball fast, then lift.', recover: EASY, prep: 'Stay fresh. Nothing hard before your bullpen.' }[role];
  }
  if (id === 'command') return { bullpen: 'Find the glove early. Keep your eyes on it until the ball is gone.', strength: LIFT, recover: EASY, prep: 'Pick a target on every throw, even the easy ones.' }[role];
  return {
    bullpen: step && step.week >= 3 ? 'Mix your pitches. Never the same one three times in a row, same arm speed on all of them.' : 'After your first 5 fastballs, switch between fastball and changeup. Same arm speed.',
    strength: LIFT, recover: EASY, prep: 'Same arm speed on your changeup as your fastball.',
  }[role];
}

const POWER: Block = { title: 'Power', note: 'Fresh and fast, full rest between sets. Two hands on the ball, never one.', items: [EX.broadJump, EX.medballRotation] };

export type DayType = 'velo' | 'skill' | 'recovery' | 'off';
export const DAY_TYPES: Array<{ id: DayType; label: string }> = [
  { id: 'velo', label: 'Velocity' }, { id: 'skill', label: 'Skill' }, { id: 'recovery', label: 'Recovery' }, { id: 'off', label: 'Off' },
];
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** What kind of throwing day it is. In a Wednesday and Saturday bullpen week: velocity gets 2 velocity days, command and
 * arsenal 1, arm health none; 2 recovery days and Sunday off for everyone; the rest are skill days. */
export function dayType(t: Pick<Track, 'main'>, role: Role, date: string): DayType {
  if (role === 'off') return 'off';
  if (role === 'recover') return 'recovery';
  if (role === 'prep') return weekday(date) <= 3 ? 'recovery' : 'skill';
  if (role === 'strength') return 'skill';
  if (t.main === 'arm') return 'skill';
  return t.main === 'velo' || weekday(date) >= 4 ? 'velo' : 'skill';
}

/** Throwing days build one at a time with the road: 4 a week to start, 5 from step 3, 6 from step 5. Never before Jan 2. */
export function catchAdded(role: Role, step: Step | null): boolean {
  return !!step && ((role === 'strength' && step.week >= 2) || (role === 'recover' && step.week >= 4));
}
/** Full-effort work on a Saturday velocity day: long toss from 90%, and pulldowns from 95% when velocity is his focus.
 * One kind a day, in place of a hard bullpen, never added to it. Once official practice starts, games are the velocity
 * days and neither shows up. */
export function intentWork(t: Pick<Track, 'main'>, role: Role, date: string, step: Step | null): 'longToss' | 'pulldowns' | null {
  if (role !== 'bullpen' || !step || step.pct < 90 || weekday(date) < 4 || date >= FIRST_PRACTICE || dayType(t, role, date) !== 'velo') return null;
  return t.main === 'velo' && step.pct >= 95 ? 'pulldowns' : 'longToss';
}
/** One word for the week strip. A velocity day says so only once the road is at 100%; until then it is a bullpen. */
export function dayWord(t: Pick<Track, 'main'> | null | undefined, role: Role, date: string, step: Step | null): string {
  if (!t || role === 'off') return ROLE_SHORT[role];
  if (role === 'bullpen') return dayType(t, role, date) === 'velo' && ((!!step && step.pct >= 100) || intentWork(t, role, date, step)) ? 'Velo' : 'Bullpen';
  if (role === 'strength' && !catchAdded(role, step)) return 'Lift';
  return dayType(t, role, date) === 'skill' ? 'Skill' : 'Easy';
}
const CATCH = { ...EX.easyCatch, how: 'Short and relaxed. Give yourself a target on every throw. Only as far as you can throw without strain.' };

// ---------------------------------------------------------------------------
// The exercises. Sets, reps, drills and arm care below are Claude's draft for the strength coach, the athletic trainer and RJ.

/** Two catch-play drills a day, five throws each, inside the catch play he already does. Bullpen days work on the focus;
 * easy days pair one movement drill with one target drill. */
export function drillsFor(lead: TrackId, easy: boolean, step: Step | null): Exercise[] {
  const rocker = { ...EX.rocker, dose: '5 throws' };
  const walk = { ...EX.walkingWindup, dose: '5 throws' };
  if (lead === 'velo') return easy ? [EX.pivotPickoff, EX.movingTarget] : [walk, EX.landStrong];
  if (lead === 'command') return easy ? [EX.oneEye, EX.movingTarget] : [walk, EX.movingTarget];
  if (lead === 'arsenal') return easy ? [EX.changeupCatch, EX.movingTarget] : [EX.changeupCatch, step && step.week >= 3 ? EX.mixedGrips : walk];
  return easy ? [rocker, EX.movingTarget] : [rocker, walk];
}

/** How he throws the bullpen the road already gives him. Full effort only at 100%. */
function penFor(lead: TrackId, step: Step | null): Exercise {
  if (lead === 'command') return EX.penCommand;
  if (lead === 'arm') return EX.penArm;
  if (lead === 'arsenal') return step && step.week >= 3 ? EX.penArsenal : { ...EX.penArsenal, how: 'Fastball and changeup only for now. First half: feel, any strike is good. Second half: call the pitch and the spot, then hit it.' };
  return step && step.pct >= 100 ? { ...EX.penVelo, how: 'Mostly fastballs, then your changeup. Save full effort for the last 5 fastballs, radar on.' } : { ...EX.penVelo, how: 'Mostly fastballs, then your changeup. Stay at this week\u2019s effort the whole way.' };
}

/** Arm strength: every wrist and forearm move, fingers, push-and-hold and slow lowering for the shoulder. Arm health
 * keeps the two older shoulder and elbow exercises as well. */
export function armStrengthFor(lead: TrackId, light: boolean): Exercise[] {
  const extra = lead === 'arm' ? [EX.scaption, EX.elbowCurlPress] : [];
  const list = [EX.wallHold, EX.slowEr, EX.d2Diagonal, EX.proneYT, EX.proneRowEr, ...extra, EX.forearmSix, EX.fingers];
  if (!light) return list;
  const one: Record<string, string> = { wallHold: '1 x 10 seconds each way', forearmSix: '1 x 10 each way', fingers: '1 x 8 each' };
  return list.map((x) => ({ ...x, dose: one[x.id] ?? '1 x 10' }));
}

export type Phase = 'build' | 'strength' | 'season';
/** More sets and reps first to build muscle and learn the lifts, then heavier, then hold it once practice starts. */
export const PHASES: Array<{ id: Phase; label: string; from: string; dose: string; text: string }> = [
  { id: 'build', label: 'Build', from: '', dose: '3 x 8', text: 'Through January 30. More reps, build muscle and learn the lifts.' },
  { id: 'strength', label: 'Strength', from: '2027-01-31', dose: '4 x 5', text: 'January 31 to February 25. Heavier, same clean form.' },
  { id: 'season', label: 'Season', from: FIRST_PRACTICE, dose: '2 x 5', text: 'From the first practice. Fewer sets, keep the strength.' },
];
/** The team's kettlebells are all 20 lb, so those two lifts get harder with reps, not weight. */
const KB_DOSE: Record<Phase, string> = { build: '3 x 10', strength: '3 x 12', season: '2 x 10' };
export const phaseOn = (date: string) => [...PHASES].reverse().find((x) => date >= x.from)!;

/** Lifting four days a week: legs after bullpens, upper body the day after and on Monday. Nothing the day before a
 * bullpen. Once official practice starts, bullpen and game days carry no lifting. */
function liftBlocks(role: Role, date: string): Block[] {
  if (role === 'bullpen' && date >= FIRST_PRACTICE) return [];
  const ph = phaseOn(date);
  const load = (x: Exercise, side = '') => ({ ...x, dose: `${ph.dose}${side}` });
  const legsA = [load(EX.trapBar), load(EX.splitSquat, ' each leg')];
  const legsB = [load(EX.squat), { ...EX.singleLegRdl, dose: KB_DOSE[ph.id] + ' each leg' }, EX.core];
  const legs = (items: Exercise[], extra = '') => ({ title: 'Lift, legs', note: `About 25 minutes${extra}. ${ph.label} phase: leave 2 good reps in the tank.`, items });
  if (role === 'bullpen') return [
    legs(weekday(date) >= 4 ? legsB : legsA, ', after you throw'),
    { title: 'Conditioning', note: 'About 5 minutes. Pitch to pitch: a quick burst, then recover.', items: [EX.sprints] },
  ];
  if (role === 'recover') return [
    { title: 'Lift, upper body', note: `About 20 minutes. ${ph.label} phase.`, items: [EX.chinUps, { ...EX.oneArmRow, dose: KB_DOSE[ph.id] + ' each arm' }, EX.pushUps] },
    { title: 'Conditioning', note: 'About 10 minutes, easy today.', items: [EX.easyCardio] },
  ];
  const midweek = weekday(date) === 2 || weekday(date) === 3;
  return [
    midweek ? legs(legsA) : { title: 'Lift, upper body and turn', note: `About 20 minutes. ${ph.label} phase.`, items: [EX.chinUps, EX.pushUps, load(EX.cableChop, ' each side'), EX.core] },
    { title: 'Conditioning', note: 'About 16 minutes. Inning to inning: work hard, then rest.', items: [EX.intervals] },
  ];
}

/** The day's own blocks with his focus's drills, bullpen and arm care in place of the general ones. */
function focusBlock(b: Block, lead: TrackId, role: Role, step: Step | null): Block {
  if (b.title === 'Throwing warm-up') return { ...b, items: [EX.catchPlay, ...drillsFor(lead, false, step)] };
  if (b.title === 'Easy throwing') return { ...b, items: [...b.items.filter((x) => !x.drill), ...drillsFor(lead, true, step)] };
  if (b.title === 'Throwing') return { ...b, items: [penFor(lead, step)] };
  if (b.title.startsWith('Arm strength')) return { ...b, items: armStrengthFor(lead, role === 'recover') };
  if (b.title === 'After throwing' && lead === 'arm') return { ...b, note: 'About 8 minutes. Ice only if you want it.', items: [...b.items, { ...EX.wallHold, dose: '2 x 10 seconds each way' }, { ...EX.fingers, dose: '1 x 8 each' }] };
  return b;
}

export interface FocusToday { label: string; line: string }

/** His plan for the day with his focus in it. Only a Good arm gets focus work; pain and soreness always come first. */
export function withTrack(plan: Plan, t: Pick<Track, 'main' | 'second'> | null | undefined, role: Role, feel: Feel, step: Step | null, date: string): { plan: Plan; focus: FocusToday | null } {
  if (!t || plan.stop || feel === 'pain' || role === 'off') return { plan, focus: null };
  if (feel !== 'good') return { plan, focus: { label: trackLabel(t.main), line: 'Take care of your arm today. Focus work waits.' } };
  const lead = leadFor(t, role);
  const line = dayLine(lead, role, step);
  if (role === 'prep') return { plan: { ...plan, blocks: plan.blocks.map((b) => focusBlock(b, lead, role, step)) }, focus: line ? { label: trackLabel(lead), line } : null };
  const blocks: Block[] = [];
  const hard = intentWork(t, role, date, step);
  for (const b of plan.blocks) {
    if (b.title === 'Lift') continue;
    if (hard && b.title === 'Throwing warm-up') {
      const drills = drillsFor(lead, false, step);
      if (hard === 'longToss') blocks.push({ ...b, title: 'Long toss, all the way out', note: 'About 20 minutes. This is your hard throwing today.', items: [...drills, EX.maxLongToss] });
      else blocks.push({ ...b, items: [EX.catchPlay, ...drills] }, { title: 'Pulldowns', note: 'About 10 minutes. This is your hard throwing today.', items: [EX.pulldowns] });
      continue;
    }
    if (hard && b.title === 'Throwing') {
      blocks.push({ title: 'Easy bullpen', note: '15 pitches at about 80%. The hard throws are done.', items: [{ ...(lead === 'velo' ? EX.penArm : penFor(lead, step)), dose: '15 pitches, about 80%' }] });
      continue;
    }
    blocks.push(focusBlock(b, lead, role, step));
    if (b === (plan.blocks.find((x) => x.title === DAILY_TITLE) ?? plan.blocks[0])) {
      if (catchAdded(role, step)) blocks.push({ title: 'Catch play', note: 'About 10 minutes, easy.', items: [CATCH] });
      if (lead === 'velo' && role === 'strength') blocks.push(POWER);
    }
  }
  return { plan: { ...plan, say: role === 'strength' ? [] : plan.say, blocks: [...blocks, ...liftBlocks(role, date)] }, focus: hard ? { label: 'Velocity day', line: HARD_LINE[hard] } : line ? { label: trackLabel(lead), line } : null };
}
const HARD_LINE = { longToss: 'Throw it far, then keep your bullpen easy.', pulldowns: 'Six pulldowns as hard as you can, then keep your bullpen easy.' };

/** A full week on one focus, counted from the plans themselves: Wednesday and Saturday bullpens, Sunday off. */
export interface WeekCounts { types: Record<DayType, number>; throwing: number; armCare: number; strength: number; conditioning: number; mobility: number }
export const WEEK: Array<[string, Role]> = [['2027-02-08', 'strength'], ['2027-02-09', 'prep'], ['2027-02-10', 'bullpen'], ['2027-02-11', 'recover'], ['2027-02-12', 'prep'], ['2027-02-13', 'bullpen'], ['2027-02-14', 'off']];
export function weekCounts(t: Pick<Track, 'main' | 'second'>, step: Step = { pct: 100, week: 8 }): WeekCounts {
  const out: WeekCounts = { types: { velo: 0, skill: 0, recovery: 0, off: 0 }, throwing: 0, armCare: 0, strength: 0, conditioning: 0, mobility: 0 };
  const MOVE = new Set(mobility.map((x) => x.id));
  for (const [d, role] of WEEK) {
    out.types[dayType(t, role, d)]++;
    if (role === 'off') continue;
    const { blocks } = withTrack(planForRole('good', role), t, role, 'good', step, d).plan;
    if (role === 'bullpen' || role === 'prep' || catchAdded(role, step)) out.throwing++;
    if (blocks.some((b) => b.items.some((x) => x.band))) out.armCare++;
    if (blocks.some((b) => b.title.startsWith('Lift'))) out.strength++;
    if (blocks.some((b) => b.title === 'Conditioning')) out.conditioning++;
    if (blocks.some((b) => b.items.some((x) => MOVE.has(x.id)))) out.mobility++;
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

export const BASIS: Record<TrackId, { evidence: string; theory: string; drills: string }> = {
  arm: {
    evidence: 'Regularly pitching with a tired arm went with far higher odds of elbow or shoulder surgery (Olsen 2006, 140 pitchers aged 14 to 20, looking back).',
    theory: 'Repeating the throwing step until the arm settles, the soreness cutoffs, push-and-hold and slow-lowering work, and finger strength. Draft for the athletic trainer.',
    drills: 'None added. The athletic trainer\u2019s program replaces his plan when there is one.',
  },
  velo: {
    evidence: 'Strength and resistance programs raised throwing velocity in most studies (Zhang 2023, review of 16). Med ball work alone did not show a clear gain. On pulldowns and max long toss the studies of arm stress are mixed.',
    theory: 'Jumps and med ball before lifting, more reps first and heavier later, and one hard thing a day: pulldowns, max long toss or the end of a bullpen. Sets and reps are a draft for the strength coach.',
    drills: 'Front leg land strong, King of the Hill, pivot pickoffs.',
  },
  command: {
    evidence: 'Thin. Mixed practice beat repeated practice for 30 college hitters (1994), but a 2024 review found almost no benefit in real sport settings. Eye tracking has been tried on 3 pitchers, with no link to strikes.',
    theory: 'Eyes on the glove, one-eye throws and a moving target. Cheap, adds no throws, and his Target % shows whether it works for him.',
    drills: 'Rocker throws, walking windups, pivot pickoffs.',
  },
  arsenal: {
    evidence: 'Thin for high school. No study here shows one order of learning pitches is best.',
    theory: 'Fastball and changeup first, curveball once the ramp allows it, same arm speed on all of them.',
    drills: 'None needed. The work is in catch play and bullpens he already throws.',
  },
};

/** The three steps of each focus, in order. */
export const STEPS: Record<TrackId, Array<[string, string]>> = {
  velo: [
    ['Fix one thing in the delivery', 'Look at his video, pick the one thing that costs him most, and give him one drill for it.'],
    ['Get stronger', 'Four lifting days, three real meals and 8 hours of sleep. For most high school pitchers this is the biggest step.'],
    ['Throw hard on purpose', 'Two velocity days a week once his ramp allows it: a hard bullpen, long toss as far as he can, pulldowns or a game. Radar on.'],
  ],
  arsenal: [
    ['Two pitches for strikes', 'Fastball and changeup, same arm speed, both in the zone early in the count.'],
    ['One slow breaking pitch', 'The curveball: his slowest pitch and his biggest break, for two strikes.'],
    ['A pitch that goes the other way', 'Once those three land for strikes, add movement to the other side, such as a two-seam fastball.'],
  ],
  command: [
    ['Change something every throw', 'New target, new pitch or new tempo each time, because no two game pitches are alike.'],
    ['Eyes on the glove', 'Find the target early and stay on it until the ball is gone, in catch play too.'],
    ['Think only about the glove', 'Mechanics are for drills. On the mound his one thought is the target.'],
  ],
  arm: [
    ['Take the stress down', 'Lighter, smoother throws and no radar while the arm settles. Any pain goes to the athletic trainer.'],
    ['Build the arm', 'Shoulder, forearm and grip work every throwing day, slow and clean.'],
    ['Recover on purpose', '8 hours of sleep, real meals and water, every day.'],
  ],
};
