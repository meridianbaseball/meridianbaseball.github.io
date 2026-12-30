// One main focus per pitcher, plus at most one second focus. Plain rules, no AI and no score.
// The app only suggests, from records it already has. Nothing changes for a pitcher until a coach picks it.
// Order (coaching judgment, not a tested rule): arm health, then velocity, then command, then arsenal.
// The day-by-day content is fixed text. It never adds throws: it changes what he pays attention to inside throws
// already planned, and on lift days it can add jumps and two-hand med ball throws.
import type { LabDB } from '../db';
import type { Athlete, CheckIn, Concern, Track, TrackId } from '../types';
import { EX, type Block, type Feel, type Plan } from '../plan/plans';
import type { Role } from '../plan/cycle';
import { armHealth } from './armHealth';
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

/** Why his arm comes first, or null. Draft thresholds for the athletic trainer, the same 5 the daily plan uses. */
export function armReason(checkins: readonly CheckIn[], concerns: readonly Concern[], today: string): string | null {
  if (concerns.some((c) => c.blocking && !c.resolvedAt)) return 'Open hold. Athletic trainer first.';
  const recent = checkins.filter((c) => c.date <= today && ago(c.date, today) < 14);
  if (recent.some(hurt)) return 'Pain or a restriction reported in the last 2 weeks. Athletic trainer first.';
  if (armHealth(checkins, concerns, today).status === 'trainer') return 'Sore at two check-ins in a row. Athletic trainer before he throws again.';
  const sore = new Set(recent.filter((c) => (c.armScale ?? 0) >= 5).map((c) => c.date)).size;
  return sore >= 2 ? `Soreness of 5 or more on ${sore} days in the last 2 weeks.` : null;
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
  if (id === 'command') return { bullpen: 'Find the glove early. Keep your eyes on it until the ball is gone.', strength: LIFT, recover: EASY, prep: 'In catch play, your partner moves the glove every throw. Hit it.' }[role];
  return {
    bullpen: step && step.week >= 3 ? 'Mix your pitches. Never the same one three times in a row, same arm speed on all of them.' : 'After your first 5 fastballs, switch between fastball and changeup. Same arm speed.',
    strength: LIFT, recover: EASY, prep: 'Throw 10 of your catch-play throws with your changeup grip. Same arm speed.',
  }[role];
}

const POWER: Block = { title: 'Power', note: 'Fresh and fast, full rest between sets. Two hands on the ball, never one.', items: [EX.broadJump, EX.medballRotation] };

export interface FocusToday { label: string; line: string }

/** His plan for the day with his focus in it. Only a Good arm gets focus work; pain and soreness always come first. */
export function withTrack(plan: Plan, t: Pick<Track, 'main' | 'second'> | null | undefined, role: Role, feel: Feel, step: Step | null): { plan: Plan; focus: FocusToday | null } {
  if (!t || plan.stop || feel === 'pain' || role === 'off') return { plan, focus: null };
  const lead = leadFor(t, role);
  if (feel !== 'good') return { plan, focus: { label: trackLabel(t.main), line: 'Take care of your arm today. Focus work waits.' } };
  const line = dayLine(lead, role, step);
  let blocks = plan.blocks;
  if (lead === 'velo' && role === 'strength') {
    const i = blocks.findIndex((b) => b.title === 'Before lifting') + 1;
    blocks = [...blocks.slice(0, i), POWER, ...blocks.slice(i)];
  }
  return { plan: { ...plan, blocks }, focus: line ? { label: trackLabel(lead), line } : null };
}

// ---------------------------------------------------------------------------
// For the coach: what each focus rests on, and drills from the approved list that fit.

export const BASIS: Record<TrackId, { evidence: string; theory: string; drills: string }> = {
  arm: {
    evidence: 'Regularly pitching with a tired arm went with far higher odds of elbow or shoulder surgery (Olsen 2006, 140 pitchers aged 14 to 20, looking back).',
    theory: 'Repeating the throwing step until the arm settles, and the soreness cutoffs. Draft for the athletic trainer.',
    drills: 'None added. The athletic trainer\u2019s program replaces his plan when there is one.',
  },
  velo: {
    evidence: 'Strength and resistance programs raised throwing velocity in most studies (Zhang 2023, review of 16). Med ball work alone did not show a clear gain.',
    theory: 'Jumps and med ball before lifting, and saving full effort for the end of a bullpen. Sets and reps are a draft for the strength coach.',
    drills: 'Front leg land strong, King of the Hill, pivot pickoffs.',
  },
  command: {
    evidence: 'Thin. Mixed practice beat repeated practice for 30 college hitters (1994), but a 2024 review found almost no benefit in real sport settings. Eye tracking has been tried on 3 pitchers, with no link to strikes.',
    theory: 'Eyes on the glove and a moving target. Cheap, adds no throws, and his Target % shows whether it works for him.',
    drills: 'Rocker throws, walking windups.',
  },
  arsenal: {
    evidence: 'Thin for high school. No study here shows one order of learning pitches is best.',
    theory: 'Fastball and changeup first, curveball once the ramp allows it, same arm speed on all of them.',
    drills: 'None needed. The work is in catch play and bullpens he already throws.',
  },
};
