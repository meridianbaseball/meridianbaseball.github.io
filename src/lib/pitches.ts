// The pitch library and what pairs with what. Grips and hand angles follow Tom House's system (cut the ball in half with the middle
// finger and thumb; the angle of the hand makes the pitch). Pairings are plain rules from MLB data and coaching, never a measurement
// or a verdict: a coach tests them with each pitcher. Nothing here shows a movement number, because the program can't measure one.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import type { Arsenal } from '../types';
import { must } from './playerApp';

export type Family = 'fast' | 'change' | 'break' | 'rare';
export const FAMILIES: ReadonlyArray<{ id: Family; title: string }> = [
  { id: 'fast', title: 'Fastballs' }, { id: 'change', title: 'Changeups and splitters' }, { id: 'break', title: 'Breaking balls' }, { id: 'rare', title: 'Rare pitches' },
];
/** Drawn from the hitter's side. x: 0 is the center line, plus is toward the index finger. y: how far the fingertip reaches down the ball. */
export interface Tip { x: number; y?: number; bent?: boolean }
export interface Pitch {
  id: string; name: string; family: Family;
  /** The button it uses on the bullpen chart. Close cousins share one, so each has enough pitches to mean something. */
  chart: string;
  /** Learn it only after a coach says so, and why. */
  ask?: string;
  does: string; grip: string; hand: string;
  seams: 'across' | 'along' | 'one'; tips: Tip[]; thumb: number;
  /** False for the grips where the middle finger can't sit on the center line. */
  half: boolean;
  /** Which way it goes against a straight ball: [arm side, up]. For the arrow only. */
  move: [number, number]; slower: boolean;
}

/** What each pitch does best in the big leagues. Every pitch of the 2025 and 2026 MLB regular seasons, Baseball Savant; each line held in both.
 *  Only for pitches that data has a name for. Strikes are a share of all pitches, misses of swings, chases of pitches off the plate. */
const CHANGE_BEST = 'Getting hitters to chase, mostly ones who bat from the other side.';
const CURVE_BEST = 'Putting hitters away with two strikes.';
const SINKER_BEST = 'Strikes and ground balls. The pitch thrown for a strike most often.';
const SLIDER_BEST = 'Misses, and it\u2019s the slow pitch thrown for a strike most often.';
const BEST: Record<string, string> = {
  fourSeam: 'Strikes, and misses when it\u2019s up.', twoSeam: SINKER_BEST, sinker: SINKER_BEST, oneSeam: SINKER_BEST, cutter: 'Strikes.',
  circle: CHANGE_BEST, threeFinger: CHANGE_BEST, kick: CHANGE_BEST, vulcan: CHANGE_BEST, splitter: 'Misses and chases. The most of any pitch.',
  curve: CURVE_BEST, curve126: CURVE_BEST, knuckleCurve: CURVE_BEST, slider: SLIDER_BEST, gyro: SLIDER_BEST, sweeper: 'Hitters who bat from the same side you throw.',
};
export const bestFor = (id: string): string | undefined => BEST[id];

const TWO: Tip[] = [{ x: 0 }, { x: 25 }];
const THREE: Tip[] = [{ x: 0 }, { x: 25 }, { x: -25 }];
export const PITCHES: readonly Pitch[] = [
  { id: 'fourSeam', name: 'Four-seam fastball', family: 'fast', chart: 'Fastball', does: 'Your straightest and hardest pitch. Good ones look like they stay up.', grip: 'Middle and index fingertips across the wide seam, a small gap between them. Thumb under the middle finger.', hand: 'Palm faces the target.', seams: 'across', tips: TWO, thumb: 0, half: true, move: [0.15, 0.7], slower: false },
  { id: 'twoSeam', name: 'Two-seam fastball', family: 'fast', chart: 'Sinker', does: 'Runs toward your arm side, a little lower than a four-seam.', grip: 'Fingers along the two narrow seams. Thumb under the middle finger.', hand: 'Palm turned out a quarter.', seams: 'along', tips: TWO, thumb: 0, half: true, move: [0.65, 0.2], slower: false },
  { id: 'sinker', name: 'Sinker', family: 'fast', chart: 'Sinker', does: 'Runs to your arm side and sinks. Made for ground balls.', grip: 'Two-seam grip, fingers close together on the seams.', hand: 'Palm turned out halfway.', seams: 'along', tips: [{ x: 0 }, { x: 21 }], thumb: 0, half: true, move: [0.65, -0.35], slower: false },
  { id: 'oneSeam', name: 'One-seam sinker', family: 'fast', chart: 'Sinker', does: 'A sinker off a single seam. Late run and sink.', grip: 'Middle and index fingers together, right alongside one seam.', hand: 'Palm turned out halfway.', seams: 'one', tips: [{ x: 0 }, { x: 21 }], thumb: 0, half: true, move: [0.75, -0.3], slower: false },
  { id: 'cutter', name: 'Cutter', family: 'fast', chart: 'Cutter', ask: 'Tom House calls it the hardest pitch on the arm and says to wait on it.', does: 'A fastball with a short, late move to your glove side.', grip: 'Four-seam grip, middle finger still on the center line.', hand: 'A quarter turn toward a karate chop.', seams: 'across', tips: [{ x: 0 }, { x: 22 }], thumb: 0, half: true, move: [-0.4, 0.3], slower: false },

  { id: 'circle', name: 'Circle changeup', family: 'change', chart: 'Changeup', does: 'Looks like your fastball, gets there late, fades to your arm side.', grip: 'Middle and ring fingers on top. Index finger and thumb make a circle on the side.', hand: 'Palm turned out three quarters. Same arm speed as your fastball.', seams: 'along', tips: [{ x: 0 }, { x: -25 }, { x: -48, y: 104 }, { x: 40, y: 124, bent: true }], thumb: 18, half: true, move: [0.55, -0.4], slower: true },
  { id: 'threeFinger', name: 'Three-finger changeup', family: 'change', chart: 'Changeup', does: 'The simplest changeup. Same look as your fastball, just slower, with a little drop.', grip: 'Index, middle and ring fingers across the top. Thumb under the middle finger. Hold it deeper in your hand.', hand: 'Palm turned out a little. Same arm speed as your fastball.', seams: 'across', tips: THREE, thumb: 0, half: true, move: [0.25, -0.3], slower: true },
  { id: 'kick', name: 'Kick change', family: 'change', chart: 'Changeup', does: 'Drops more than a normal changeup. Helps if you can\u2019t turn your palm out.', grip: 'Changeup grip with your middle fingertip spiked up on the seam, on the center line.', hand: 'Close to your fastball hand. Same arm speed.', seams: 'along', tips: [{ x: 0, y: 72, bent: true }, { x: 26 }, { x: -26 }], thumb: 0, half: true, move: [0.3, -0.7], slower: true },
  { id: 'vulcan', name: 'Vulcan changeup', family: 'change', chart: 'Changeup', does: 'Fades and drops, a lot like a splitter.', grip: 'Ball wedged between your middle and ring fingers. Thumb under the gap.', hand: 'Palm turned out. Same arm speed as your fastball.', seams: 'along', tips: [{ x: 17 }, { x: 42, y: 96 }, { x: -19 }, { x: -44, y: 102 }], thumb: 0, half: false, move: [0.5, -0.6], slower: true },
  { id: 'palmball', name: 'Palmball', family: 'change', chart: 'Changeup', does: 'Slow, with very little spin and some drop.', grip: 'Ball deep against your palm, all four fingers spread, light fingertips.', hand: 'Palm faces the target, push it through. Same arm speed.', seams: 'across', tips: [{ x: 0 }, { x: 27 }, { x: -27 }, { x: -50, y: 104 }], thumb: 0, half: true, move: [0.1, -0.5], slower: true },
  { id: 'splitter', name: 'Splitter', family: 'change', chart: 'Splitter', ask: 'It takes a big hand, and your fingers have to be spread wide.', does: 'Looks like a fastball, then drops off late.', grip: 'Index and middle fingers split wide on the outside of the seams. Thumb under the middle of the gap.', hand: 'Palm faces the target. Throw it like a fastball.', seams: 'along', tips: [{ x: -36, y: 100 }, { x: 36, y: 100 }], thumb: 0, half: false, move: [0.25, -0.8], slower: true },
  { id: 'forkball', name: 'Forkball', family: 'change', chart: 'Splitter', ask: 'It takes a big hand, and it\u2019s jammed deeper than a splitter.', does: 'Slower than a splitter with a bigger drop.', grip: 'Ball jammed deep between your index and middle fingers. Thumb under the middle of the gap.', hand: 'Palm faces the target. Loose wrist.', seams: 'along', tips: [{ x: -48, y: 116 }, { x: 48, y: 116 }], thumb: 0, half: false, move: [0.05, -0.95], slower: true },

  { id: 'curve', name: 'Curveball', family: 'break', chart: 'Curveball', does: 'Slower, with a big break down and toward your glove side.', grip: 'Middle finger along a seam, index finger right next to it. Thumb under the middle finger.', hand: 'Full karate chop, set before you throw. No twisting or snapping your wrist.', seams: 'one', tips: [{ x: 0 }, { x: 21 }], thumb: 0, half: true, move: [-0.45, -0.75], slower: true },
  { id: 'curve126', name: '12-6 curveball', family: 'break', chart: 'Curveball', does: 'Straight down, top to bottom. Fits a high arm slot.', grip: 'Curveball grip, middle finger along the seam.', hand: 'Full karate chop with your fingers on top of the ball.', seams: 'one', tips: [{ x: 0 }, { x: 21 }], thumb: 0, half: true, move: [0, -0.95], slower: true },
  { id: 'knuckleCurve', name: 'Knuckle curve', family: 'break', chart: 'Curveball', does: 'A curveball that\u2019s usually harder and sharper, mostly down.', grip: 'Curveball grip with your index fingertip spiked into the ball.', hand: 'Full karate chop. Your middle finger does the work.', seams: 'one', tips: [{ x: 0 }, { x: 24, y: 66, bent: true }], thumb: 0, half: true, move: [-0.2, -0.85], slower: true },
  { id: 'slurve', name: 'Slurve', family: 'break', chart: 'Curveball', does: 'Between a slider and a curveball. Big break, across and down.', grip: 'Curveball grip.', hand: 'Three quarters of a karate chop.', seams: 'one', tips: [{ x: 0 }, { x: 21 }], thumb: 0, half: true, move: [-0.7, -0.5], slower: true },
  { id: 'slider', name: 'Slider', family: 'break', chart: 'Slider', does: 'Harder than a curveball. Late break to your glove side with some drop.', grip: 'Middle finger along a seam, index finger next to it. Thumb under the middle finger.', hand: 'Half a karate chop. No twisting your wrist.', seams: 'one', tips: [{ x: 0 }, { x: 22 }], thumb: 0, half: true, move: [-0.45, -0.35], slower: true },
  { id: 'gyro', name: 'Gyro slider', family: 'break', chart: 'Slider', does: 'Your hardest breaking ball. Spins like a football, so it drops late with little side movement.', grip: 'Slider grip, fingers close together.', hand: 'Half a karate chop. Throw it like a football.', seams: 'one', tips: [{ x: 0 }, { x: 20 }], thumb: 0, half: true, move: [-0.12, -0.45], slower: true },
  { id: 'sweeper', name: 'Sweeper', family: 'break', chart: 'Slider', does: 'Goes a long way sideways to your glove side with little drop.', grip: 'Fingers together along the narrow seams.', hand: 'About half a karate chop, fingers coming around the side.', seams: 'along', tips: [{ x: 0 }, { x: 20 }], thumb: 0, half: true, move: [-0.95, -0.05], slower: true },
  { id: 'deathBall', name: 'Death ball', family: 'break', chart: 'Curveball', does: 'A hard breaking ball that goes almost straight down.', grip: 'Curveball or slider grip. Your coach helps you find it.', hand: 'Between a slider and a curveball.', seams: 'one', tips: [{ x: 0 }, { x: 22 }], thumb: 0, half: true, move: [-0.08, -0.8], slower: true },

  { id: 'splinker', name: 'Splinker', family: 'rare', chart: 'Sinker', ask: 'It comes from a splitter grip, so it takes a big hand.', does: 'Half splitter, half sinker. Close to fastball speed with sink and run.', grip: 'A narrow split on the two-seam side. Thumb under the gap.', hand: 'Like a sinker. Throw it hard.', seams: 'along', tips: [{ x: -26, y: 94 }, { x: 26, y: 94 }], thumb: 0, half: false, move: [0.6, -0.6], slower: false },
  { id: 'knuckleball', name: 'Knuckleball', family: 'rare', chart: 'Other', ask: 'It takes most of your practice, so it\u2019s a decision to make together.', does: 'Almost no spin, so nobody knows where it goes. Not even you.', grip: 'Index and middle fingertips dug in behind the seam. Thumb and ring finger hold the sides.', hand: 'Stiff wrist. Push it, no spin.', seams: 'across', tips: [{ x: 12, y: 76, bent: true }, { x: -14, y: 76, bent: true }], thumb: 0, half: false, move: [0, -0.4], slower: true },
  { id: 'screwball', name: 'Screwball', family: 'rare', chart: 'Other', ask: 'Your hand turns all the way out. A circle changeup goes the same way and is simpler.', does: 'Breaks the opposite way from a curveball.', grip: 'Middle finger on the center line, thumb under it.', hand: 'Palm turned all the way out, thumb down.', seams: 'across', tips: TWO, thumb: 0, half: true, move: [0.6, -0.7], slower: true },
  { id: 'eephus', name: 'Eephus', family: 'rare', chart: 'Other', ask: 'A once-in-a-while surprise, not a pitch to spend bullpens on.', does: 'A very slow, very high lob.', grip: 'Four-seam grip, held loose.', hand: 'Palm faces the target. Lob it.', seams: 'across', tips: TWO, thumb: 0, half: true, move: [0, -0.9], slower: true },
];
export const pitchById = (id: string): Pitch | undefined => PITCHES.find((p) => p.id === id);
export const videoId = (id: string): string => `pitch-${id}`;
export const HALF_VIDEO = 'pitch-half';

// ---- What each pitcher throws ----
export type Slot = '' | 'high' | 'mid' | 'low';
export type FbShape = '' | 'ride' | 'run' | 'sink' | 'cut' | 'straight';
export type BbShape = '' | 'down' | 'both' | 'side' | 'tight' | 'none';
export type ChShape = '' | 'drop' | 'fade' | 'slow' | 'none';
export const BLANK_ARSENAL: Arsenal = { throws: [], learn: '', learnOk: false, hand: '', slot: '', fb: '', bb: '', ch: '', at: '' };

type Q = 'slot' | 'fb' | 'bb' | 'ch';
export const QUESTIONS: ReadonlyArray<{ id: Q; ask: string; options: ReadonlyArray<[string, string]> }> = [
  { id: 'slot', ask: 'Arm slot', options: [['high', 'Over the top'], ['mid', 'Three quarter'], ['low', 'Low or sidearm']] },
  { id: 'fb', ask: 'Fastball', options: [['ride', 'Stays up'], ['run', 'Runs to arm side'], ['sink', 'Sinks'], ['cut', 'Cuts to glove side'], ['straight', 'Straight']] },
  { id: 'bb', ask: 'Breaking ball', options: [['down', 'Straight down'], ['both', 'Down and across'], ['side', 'Mostly sideways'], ['tight', 'Short and late'], ['none', 'Don\u2019t have one']] },
  { id: 'ch', ask: 'Changeup', options: [['drop', 'Drops'], ['fade', 'Fades to arm side'], ['slow', 'Just slower'], ['none', 'Don\u2019t have one']] },
];

export type Role = 'ch' | 'bb' | 'fb2';
export const ROLE_TITLE: Record<Role, string> = { ch: 'Changeup', bb: 'Breaking ball', fb2: 'Second fastball' };
interface Rule { when: Partial<Record<Q, string>>; role: Role; picks: string[]; why: string }
/** Order inside picks: the one to try first, then others that fit. */
export const RULES: readonly Rule[] = [
  { when: { fb: 'ride' }, role: 'ch', picks: ['threeFinger', 'kick', 'splitter'], why: 'Your fastball stays up, so a changeup that drops gives the hitter two different heights.' },
  { when: { fb: 'run' }, role: 'ch', picks: ['circle', 'vulcan'], why: 'A circle change runs the same way as your fastball, so it looks the same until it\u2019s late and lower.' },
  { when: { fb: 'sink' }, role: 'ch', picks: ['circle', 'vulcan'], why: 'A circle change moves like your sinker but slower, so the hitter is out in front.' },
  { when: { fb: 'cut' }, role: 'ch', picks: ['circle', 'kick'], why: 'Your fastball cuts one way. A circle change goes the other way.' },
  { when: { fb: 'straight' }, role: 'ch', picks: ['circle', 'threeFinger', 'kick'], why: 'A straight fastball needs a big change of speed behind it.' },
  { when: { bb: 'side' }, role: 'ch', picks: ['circle', 'vulcan'], why: 'Your breaking ball goes to your glove side. A fading changeup covers the other side of the plate.' },
  { when: { bb: 'both' }, role: 'ch', picks: ['circle', 'vulcan'], why: 'Your breaking ball goes down and to your glove side. A fading changeup goes the other way.' },
  { when: { bb: 'down' }, role: 'ch', picks: ['circle', 'threeFinger'], why: 'Your breaking ball already goes straight down, so a changeup that fades gives you a side-to-side pitch.' },
  { when: { bb: 'tight' }, role: 'ch', picks: ['circle', 'threeFinger', 'kick'], why: 'Your breaking ball is hard and short, so you need something clearly slower.' },
  { when: { slot: 'low' }, role: 'ch', picks: ['circle', 'vulcan'], why: 'A lower arm slot already moves the ball to your arm side, which is what a circle change does.' },
  { when: { slot: 'high' }, role: 'ch', picks: ['threeFinger', 'kick', 'splitter'], why: 'Changeups get plenty of misses from a high slot. Make it clearly slower than your fastball.' },

  { when: { fb: 'ride' }, role: 'bb', picks: ['curve126', 'curve', 'knuckleCurve', 'gyro'], why: 'Fastball up, curveball down. They start on the same line and split apart.' },
  { when: { fb: 'run' }, role: 'bb', picks: ['slider', 'sweeper', 'curve'], why: 'Your fastball runs to your arm side. A slider goes the other way.' },
  { when: { fb: 'sink' }, role: 'bb', picks: ['sweeper', 'slider', 'curve'], why: 'Your sinker goes to your arm side and a sweeper goes the other way, so the hitter has to cover both sides of the plate.' },
  { when: { fb: 'cut' }, role: 'bb', picks: ['curve', 'curve126', 'knuckleCurve'], why: 'A slider can look too much like a fastball that cuts. A curveball gives you a different speed and more drop.' },
  { when: { fb: 'straight' }, role: 'bb', picks: ['slider', 'gyro', 'curve'], why: 'A late, hard break off a straight fastball is tough to tell apart early.' },
  { when: { slot: 'high' }, role: 'bb', picks: ['curve126', 'slider', 'curve', 'knuckleCurve'], why: 'A high arm slot gets on top of the ball, which helps it go down.' },
  { when: { slot: 'mid' }, role: 'bb', picks: ['slider', 'curve', 'sweeper'], why: 'Three quarter can make a slider or a curveball. Keep the one you can throw for a strike.' },
  { when: { slot: 'low' }, role: 'bb', picks: ['sweeper', 'slider'], why: 'A lower arm slot gets around the ball, which helps it go sideways.' },
  { when: { ch: 'fade' }, role: 'bb', picks: ['slider', 'sweeper', 'curve'], why: 'Your changeup goes to your arm side. This goes the other way.' },
  { when: { ch: 'drop' }, role: 'bb', picks: ['slider', 'sweeper'], why: 'Your changeup already goes down, so a pitch that goes across gives the hitter something new.' },

  { when: { fb: 'ride' }, role: 'fb2', picks: ['twoSeam', 'sinker'], why: 'Something that runs in on a hitter who sits on the high fastball.' },
  { when: { fb: 'run' }, role: 'fb2', picks: ['fourSeam'], why: 'A four-seam up in the zone keeps hitters from looking only down.' },
  { when: { fb: 'sink' }, role: 'fb2', picks: ['fourSeam'], why: 'A four-seam up in the zone keeps hitters from looking only down.' },
  { when: { fb: 'cut' }, role: 'fb2', picks: ['twoSeam', 'sinker'], why: 'Your four-seam cuts, so one that runs the other way protects it.' },
  { when: { fb: 'straight' }, role: 'fb2', picks: ['twoSeam', 'sinker', 'oneSeam'], why: 'If your four-seam doesn\u2019t stay up, a sinker gives it movement.' },
  { when: { slot: 'low' }, role: 'fb2', picks: ['sinker', 'twoSeam'], why: 'A lower arm slot already gives you run and sink.' },
  { when: { bb: 'down' }, role: 'fb2', picks: ['fourSeam'], why: 'A curveball that goes straight down works off a four-seam up in the zone.' },
  { when: { bb: 'side' }, role: 'fb2', picks: ['sinker', 'twoSeam'], why: 'A sinker goes the opposite way from a sweeping breaking ball.' },
];

export interface Pairing { role: Role; pitch: Pitch; others: Pitch[]; why: string[]; have: boolean }
/** What fits him, from what he said his pitches do. Leaves out what he already has a good answer for, and never leads with a pitch that needs a coach's OK. */
export function pairings(a: Pick<Arsenal, Q | 'throws'>): Pairing[] {
  const out: Pairing[] = [];
  for (const role of ['ch', 'bb', 'fb2'] as const) {
    if (role !== 'fb2' && a[role] && a[role] !== 'none') continue;
    // An arm slot alone says too little about a second fastball.
    if (role === 'fb2' && !a.fb && !a.bb) continue;
    const hits = RULES.filter((r) => r.role === role && Object.entries(r.when).every(([q, v]) => a[q as Q] === v));
    if (!hits.length) continue;
    const votes = new Map<string, number>();
    hits.forEach((r) => r.picks.forEach((id, i) => votes.set(id, (votes.get(id) ?? 0) + (i === 0 ? 1.5 : 1) - i * 0.01)));
    const ranked = [...votes].sort((x, y) => y[1] - x[1]).map(([id]) => pitchById(id)!);
    const pitch = ranked.find((p) => !p.ask)!;
    out.push({ role, pitch, others: ranked.filter((p) => p !== pitch).slice(0, 2), why: hits.filter((r) => r.picks.includes(pitch.id)).slice(0, 2).map((r) => r.why), have: a.throws.includes(pitch.id) });
  }
  return out;
}

/** How to use what he already has, together. */
export function mixes(a: Pick<Arsenal, Q>): string[] {
  const out: string[] = [];
  if (a.bb && a.bb !== 'none') {
    if (a.fb === 'ride' && (a.bb === 'down' || a.bb === 'both')) out.push('Fastball at the top of the zone, then your breaking ball down.');
    else if ((a.fb === 'run' || a.fb === 'sink') && a.bb !== 'down') out.push('Fastball on your arm side, breaking ball on your glove side. Make him cover both.');
    else if (a.fb === 'cut' && (a.bb === 'side' || a.bb === 'tight')) out.push('Your fastball and breaking ball go the same way, so change the speed and height between them.');
    else if (a.fb) out.push('Finish your breaking ball at the bottom edge of the zone or just below. Where it ends up matters most.');
  }
  if (a.ch && a.ch !== 'none') out.push('Changeup with the same arm speed as your fastball, started on the same line. The slower it gets there, the more he\u2019s out in front.');
  if (a.ch && a.ch !== 'none' && a.bb && a.bb !== 'none') out.push('Try two different slow pitches in a row, like a changeup right after a breaking ball. Big league hitters miss the second one a little more.');
  if (a.ch === 'fade') out.push('A fading changeup is good against a hitter who bats from the other side.');
  return out;
}

/** Fastball stays on his bullpen chart, because top velocity is read from it. */
export function chartNames(a: Pick<Arsenal, 'throws' | 'learn'>): string[] {
  const ids = [...a.throws, a.learn].filter(Boolean);
  return ids.length ? [...new Set(['Fastball', ...PITCHES.filter((p) => ids.includes(p.id)).map((p) => p.chart)])] : [];
}

/** A coach's or a player's change. The coach's OK belongs to one pitch, so it goes when the pitch does. */
export function nextArsenal(prev: Arsenal | null | undefined, change: Partial<Arsenal>): Arsenal {
  const was = { ...BLANK_ARSENAL, ...prev };
  const n = { ...was, ...change, at: new Date().toISOString() };
  if (n.throws.includes(n.learn)) n.learn = '';
  if (!n.learn || (n.learn !== was.learn && change.learnOk === undefined)) n.learnOk = false;
  return n;
}
export async function saveArsenal(db: LabDB, id: string, arsenal: Arsenal): Promise<void> {
  const names = chartNames(arsenal);
  await db.athletes.update(id, { arsenal, ...(names.length ? { pitches: names } : {}), updatedAt: new Date().toISOString() });
}
/** From the coach view. The pitching coach's phone picks it up on its next sync. */
export async function setPlayerArsenal(sb: SupabaseClient, playerId: string, arsenal: Arsenal): Promise<void> {
  must(await sb.from('players').update({ arsenal }).eq('id', playerId));
}
/** From his own phone. The server keeps the coach's OK out of his hands. */
export async function setMyArsenal(sb: SupabaseClient, a: Arsenal): Promise<Arsenal> {
  const { data, error } = await sb.rpc('set_my_arsenal', { a: { throws: a.throws, learn: a.learn, hand: a.hand, slot: a.slot, fb: a.fb, bb: a.bb, ch: a.ch } });
  if (error) throw new Error('That didn\u2019t save. Check your connection and try again.');
  return data as Arsenal;
}
