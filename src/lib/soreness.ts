// The coaches' game plan for a sore arm: today and the next few days, from his own 1 to 5 check-ins.
// The scale (1 to 5, RJ's pick Dec 30; cutoffs draft until the athletic trainer signs off). Numbers in this file are the
// saved 0 to 10 behind it, see armScale.ts:
//   1 to 2 regular plan. 3 easy catch, and a bullpen day turns into an arm care day (RJ, Dec 31). 4 to 5 no throwing and a recovery day.
//   Sore in the same spot at two check-ins in a row, 3 or higher: athletic trainer. The app never picks exercises from where it hurts;
//   those come from the athletic trainer's own program.
//   Pain, numbness, or anything that changes how he throws: stop at any number. The athletic trainer runs the arm;
//   this only covers what does not use it, and an easy way back into throwing once he is cleared.
// Plain date rules, no AI. It never clears anyone, and a missed bullpen is never made up.
import { SCALE_WORDS, shown } from './armScale';
import type { CheckIn, Concern } from '../types';
import { sayLines, toBlocks, toSaved, type LevelKey, type Levels, type SavedLevel } from './planLevels';
import { CATCH, EX, LIGHT_WARMUP, PAIN_PLAN, armStrength, lightWarmup, feelFromCheckIn, mobility, AFTER, type Block, type Exercise, type Feel, type Plan } from '../plan/plans';
import { addDays, planForRole, type Role } from '../plan/cycle';

export const BANDS: Array<{ range: string; name: string; feels: string; today: string }> = [
  { range: '1 to 2', name: 'Regular plan', feels: SCALE_WORDS[2], today: 'Every pitcher, unless his arm is sore.' },
  { range: '3', name: 'Easy catch', feels: SCALE_WORDS[3], today: 'He still throws, 20 to 25 easy. If it was a bullpen day it turns into an arm care day: easy catch, one light arm set, stretches, legs and hips. The bullpen is not made up.' },
  { range: '4', name: 'Recovery day', feels: SCALE_WORDS[4], today: 'No throwing. Then two easy throwing days before the regular plan is back.' },
  { range: '5', name: 'Athletic trainer', feels: SCALE_WORDS[5], today: 'No throwing, and he tells the athletic trainer. Give him his own plan once you know what the trainer wants. Until then he gets this.' },
  { range: 'Pain', name: 'Stop', feels: 'Sharp, numb or tingling, or it changes how he throws.', today: 'Stop at any number and tell a coach. The athletic trainer sees him and runs the arm. We cover the rest of him.' },
];

export interface Entry { date: string; scale: number | null; flag: string; /** Where it is sore. */ areas?: readonly string[] }
export interface Hold { open: boolean; /** Boise date a coach last recorded that he was cleared. */ cleared: string | null }

/** full/light/sore follow today's number. stop = pain today. around = waiting on the athletic trainer. back = easing into throwing again. */
export type Stage = 'full' | 'light' | 'sore' | 'stop' | 'around' | 'back';
export interface ArmState { stage: Stage; /** back only: which easy day this is. */ step: number; of: number; afterPain: boolean; /** 5 or more at two check-in days in a row. */ twice: boolean; /** Today is a 5, not a 4. */ five?: boolean; /** 3 or more in this same place at two check-in days in a row. */ spot?: string }

/** Easy throwing days before the full plan: two after a 5 or more, three after pain once cleared. Coaching judgment, not a tested number. */
export const BACK_AFTER_SORE = 2;
export const BACK_AFTER_PAIN = 3;
/** Older than this no longer changes today. */
const LOOK_BACK = 14;
const sunday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0;
const FULL: ArmState = { stage: 'full', step: 0, of: 0, afterPain: false, twice: false };

export function armState(entries: readonly Entry[], hold: Hold | null | undefined, today: string): ArmState {
  // One entry a day, the latest one he saved.
  const byDay = new Map<string, Entry>();
  for (const e of entries) if (e.date <= today && e.date >= addDays(today, -LOOK_BACK)) byDay.set(e.date, e);
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  const now = byDay.get(today);
  if (now?.flag) return { ...FULL, stage: 'stop' };
  // Any pain report counts, even if he changed his answer later that day: a coach clears it, not a second tap.
  const pain = entries.filter((e) => e.flag && e.date <= today && e.date >= addDays(today, -LOOK_BACK)).map((e) => e.date).sort().at(-1) ?? null;
  const cleared = hold?.cleared ?? null;
  if (hold?.open || (pain && !(cleared && cleared >= pain))) return { ...FULL, stage: 'around' };

  const n = now?.scale ?? null;
  const sore = (e: Entry | undefined) => (e?.scale ?? 0) >= 5;
  const prev = days.filter((e) => e.date < today).at(-1);
  const spot = n !== null && n >= 3 && (prev?.scale ?? 0) >= 3 ? now!.areas?.find((x) => prev!.areas?.includes(x)) : undefined;
  if (n !== null && n >= 5) return { ...FULL, stage: 'sore', twice: sore(prev), ...(shown(n) === 5 && { five: true }), ...(spot && { spot }) };

  // The last thing that took him off throwing, and the good check-in days since. Sundays are off, so they do not count.
  const lastSore = days.filter(sore).at(-1)?.date ?? null;
  const clearedOn = cleared && cleared <= today && cleared >= addDays(today, -LOOK_BACK) ? cleared : null;
  const afterPain = !!clearedOn && (!lastSore || clearedOn > lastSore);
  const from = afterPain ? clearedOn! : lastSore ? addDays(lastSore, 1) : null;
  if (n !== null && n >= 3) return { ...FULL, stage: 'light', afterPain, ...(spot && { spot }) };
  if (!from) return FULL;
  const of = afterPain ? BACK_AFTER_PAIN : BACK_AFTER_SORE;
  const good = days.filter((e) => e.date >= from && e.date < today && e.scale !== null && e.scale <= 2 && !e.flag && !sunday(e.date)).length;
  return good >= of ? FULL : { stage: 'back', step: good + 1, of, afterPain, twice: false };
}

/** The same rules for a day ahead, as if he checks in good every day until then. A hold stays a hold. */
export function armStateOn(entries: readonly Entry[], hold: Hold | null | undefined, today: string, date: string): ArmState {
  const now = armState(entries, hold, today);
  if (date <= today) return now;
  if (now.stage === 'stop' || now.stage === 'around') return { ...FULL, stage: 'around' };
  const ahead: Entry[] = [];
  for (let d = addDays(today, entries.some((e) => e.date === today) ? 1 : 0); d <= date; d = addDays(d, 1)) ahead.push({ date: d, scale: 0, flag: '' });
  return armState([...entries, ...ahead], hold, date);
}

export const feelOf = (s: ArmState): Feel => (s.stage === 'stop' || s.stage === 'around' ? 'pain' : s.stage === 'sore' ? 'sore' : s.stage === 'light' ? 'tired' : 'good');
/** When a day has only a feel word and no history, such as before the parent OK. */
export const stateFromFeel = (f: Feel): ArmState => ({ ...FULL, stage: f === 'pain' ? 'stop' : f === 'sore' ? 'sore' : f === 'tired' ? 'light' : 'full' });

const hurt = (c: CheckIn) => c.flag === 'pain' || c.flag === 'restriction' || c.armFeel === 'pain' || c.restriction === 'yes';
/** The coach phone's records. Right-after-throwing numbers are left out: only the check-in before a day decides that day. */
export function entriesFrom(checkins: readonly CheckIn[]): Entry[] {
  return checkins.filter((c) => c.timing !== 'after').sort((a, b) => a.at.localeCompare(b.at)).map((c) => ({ date: c.date, scale: c.armScale ?? null, flag: hurt(c) ? 'pain' : '', areas: c.areas }));
}
const boise = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
export function holdFrom(concerns: readonly Concern[]): Hold {
  const b = concerns.filter((c) => c.blocking);
  return { open: b.some((c) => !c.resolvedAt), cleared: b.flatMap((c) => (c.resolvedAt ? [boise(c.resolvedAt)] : [])).sort().at(-1) ?? null };
}

// ---------------------------------------------------------------------------
// The day itself

const BIKE: Block = { title: 'Easy bike or walk', note: 'About 10 minutes, easy.', items: [EX.easyCardio] };
const LEGS_NO_ARM: Block = { title: 'Legs, body weight', note: 'About 10 minutes. Nothing in your hands.', items: [EX.bodySplitSquat, EX.singleLegBridge] };
const MOBILITY: Block = { title: 'Mobility', note: 'About 8 minutes. No bands.', items: mobility };

const BACK_DAYS: Array<{ headline: string; warm: Block; throwing: Block }> = [
  {
    headline: 'First day back. Short, easy catch.',
    warm: { title: 'Warm up', note: 'About 11 minutes. Lightest band.', items: lightWarmup },
    throwing: { title: 'Throw', note: '20 to 25 throws, no farther than 60 feet.', items: [{ ...EX.easyCatch, dose: '20 to 25 throws', how: 'No farther than 60 feet. Smooth and easy, no spin work and no drills. If it gets sorer as you throw, stop and tell your coach.' }] },
  },
  {
    headline: 'Second day back. Catch play, a little farther.',
    warm: { title: 'Warm up', note: 'About 11 minutes. Light bands, one set.', items: lightWarmup },
    throwing: { title: 'Throw', note: '30 to 35 throws, no farther than 90 feet.', items: [{ ...EX.easyCatch, dose: '30 to 35 throws', how: 'Move back slowly to 90 feet, then work back in. Still easy. If it gets sorer as you throw, stop and tell your coach.' }] },
  },
  {
    headline: 'Third day back. Normal catch play.',
    warm: { title: 'Warm up', note: 'About 11 minutes. Light bands, one set.', items: lightWarmup },
    throwing: { title: 'Throw', note: '40 to 45 throws. No mound yet.', items: [{ ...EX.easyCatch, dose: '40 to 45 throws', how: 'Out to 120 feet if it feels easy, then back in on a line. No mound yet.' }] },
  },
];

const at = (part: string, items: Exercise[]) => items.map((x) => ({ ...x, part }));
/** A 3 on a bullpen day. He still throws, and the bullpen's time goes to his arm, legs and hips. The same for everyone, wherever it is sore. */
const armCareDay = (spot: string | undefined): Plan => ({
  headline: 'Arm care day. Easy catch, no bullpen.',
  say: spot ? [seeTrainer(spot)] : [],
  blocks: [LIGHT_WARMUP, CATCH, {
    title: 'Arm care',
    note: `About ${spot ? 12 : 20} minutes. Easy the whole way. Skip anything that makes your arm sorer.`,
    items: [...(spot ? [] : at('One light set', armStrength)), ...at('Loosen up', [EX.sleeperStretch, EX.openBooks]), ...at('Legs and hips', [EX.bodySplitSquat, EX.singleLegBridge])],
  }],
});
const seeTrainer = (spot: string) => `${spot === 'Other' ? 'Sore in the same spot' : `Same spot (${spot.toLowerCase()})`} two check-ins in a row. See the athletic trainer before you throw today.`;

const NEXT_SORE: Plan['next'] = [
  ['1 or 2', 'Short, easy catch. Then one more easy day, then your regular plan.'],
  ['3', 'Easy catch. A bullpen day turns into an arm care day.'],
  ['4 or 5', 'Another recovery day, and the athletic trainer looks at it before you throw.'],
];
const NEXT_LIGHT: Plan['next'] = [
  ['1 or 2', 'Back to the regular plan. A missed bullpen is not made up.'],
  ['3', 'Easy catch again. Same spot as today, see the athletic trainer first.'],
  ['4 or 5', 'No throwing. A recovery day.'],
];

const REST_SAY = 'Sleep 8 hours, eat three real meals and drink water. That is most of the work today.';
const FIVE_SAY = 'Tell the athletic trainer and your coach today. Your plan from here comes from what the trainer says.';

/** Each number as the app ships it, in the form a coach edits. */
export function builtIn(k: LevelKey): SavedLevel {
  if (k === '3') return toSaved(planForRole('tired', 'prep'));
  if (k === '3pen') return toSaved(armCareDay(undefined));
  return { ...toSaved({ headline: '', say: k === '5' ? [FIVE_SAY, REST_SAY] : [REST_SAY], blocks: [BIKE, MOBILITY] }) };
}

/** His day while his arm comes first. `levels` is what the coaches have changed; anything they have not touched is the built-in plan. */
export function sorePlan(s: ArmState, role: Role, levels: Levels = {}): Plan | null {
  if (s.stage === 'full') return null;
  if (s.stage === 'stop') return PAIN_PLAN;
  if (s.stage === 'around') return {
    headline: 'No throwing and no arm work until the athletic trainer clears you.',
    say: ['Nothing below uses your arm. Skip it if the athletic trainer tells you to rest.'],
    blocks: role === 'off' ? [] : [BIKE, LEGS_NO_ARM, { title: 'Hips and balance', note: 'About 5 minutes.', items: [EX.hip9090, EX.balanceReach] }],
    nextTitle: 'Once you\u2019re cleared',
    next: [['Day 1', '20 to 25 easy throws, up to 60 feet.'], ['Day 2', '30 to 35 throws, up to 90 feet.'], ['Day 3', '40 to 45 throws, up to 120 feet. Then your next bullpen.']],
    rest: true,
  };
  if (role === 'off') return { ...planForRole(feelOf(s), 'off'), next: s.stage === 'sore' ? NEXT_SORE : undefined };
  const num: LevelKey = s.five ? '5' : '4';
  const level = levels[num] ?? builtIn(num);
  if (s.stage === 'sore') return {
    headline: 'Recovery day. No throwing.',
    say: s.twice ? ['Two days in a row at 4 or 5. See the athletic trainer before you throw again.', ...(levels[num] ? sayLines(level) : [])] : sayLines(level),
    blocks: toBlocks(num, level),
    nextTitle: 'Tomorrow, by your number',
    next: s.twice ? [['Next', 'Athletic trainer first. Then two easy throwing days, then your regular plan.']] : NEXT_SORE,
    rest: true,
  };
  // The same sore spot twice in a row waits for the athletic trainer, so he gets the built-in day, never a coach's edited one.
  const three = s.spot ? undefined : levels[role === 'bullpen' ? '3pen' : '3'];
  if (s.stage === 'light' && three) return { headline: role === 'bullpen' ? armCareDay(undefined).headline : planForRole('tired', role).headline, say: sayLines(three), blocks: toBlocks(role === 'bullpen' ? '3pen' : '3', three), nextTitle: 'Tomorrow, by your number', next: NEXT_LIGHT };
  if (s.stage === 'light') return { ...(role === 'bullpen' ? armCareDay(s.spot) : { ...planForRole('tired', role), ...(s.spot && { say: [seeTrainer(s.spot)] }) }), nextTitle: 'Tomorrow, by your number', next: NEXT_LIGHT };
  const d = BACK_DAYS[s.step - 1];
  const after = s.of - s.step;
  return {
    headline: d.headline,
    say: s.afterPain ? ['If the athletic trainer gave you different steps, do those.'] : [],
    blocks: [d.warm, d.throwing, AFTER],
    nextTitle: 'Next',
    next: [['1 or 2', after > 0 ? 'The next easy day, a little farther.' : 'The regular plan. A missed bullpen is not made up.'], ['3 or more', 'Tell your coach. You go lighter, not farther.']],
  };
}

/** One word for the week strip while the arm comes first. Null when his normal word fits. */
export function soreWord(s: ArmState, role: Role): string | null {
  if (role === 'off' || s.stage === 'full') return null;
  if (s.stage === 'light') return role === 'bullpen' ? 'Care' : 'Catch';
  return { stop: 'Stop', around: 'Legs', sore: 'Rest', back: 'Catch' }[s.stage];
}

/** The coach's line for today. */
export function coachLine(s: ArmState): string | null {
  if (s.stage === 'back') return `Easy throwing day ${s.step} of ${s.of} on the way back${s.afterPain ? ' after pain' : ' from soreness'}. No bullpen today.`;
  if (s.stage === 'around') return 'Waiting on the athletic trainer. His app shows only work that does not use his arm.';
  if (s.spot) return `Sore in the same spot (${s.spot.toLowerCase()}) two check-ins in a row. Athletic trainer before he throws.`;
  return null;
}
