// The coaches' game plan for a sore arm: today and the next few days, from his own 0 to 10 check-ins.
// The scale (bands proposed to RJ Dec 30, draft until the coaches and the athletic trainer sign off):
//   0 to 2 full plan, 3 to 4 lighter day, 5 or more no throwing and a recovery day.
//   Pain, numbness, or anything that changes how he throws: stop at any number. The athletic trainer runs the arm;
//   this only covers what does not use it, and an easy way back into throwing once he is cleared.
// Plain date rules, no AI. It never clears anyone, and a missed bullpen is never made up.
import type { CheckIn, Concern } from '../types';
import { EX, PAIN_PLAN, armWarmup, feelFromCheckIn, matFlowNoShoulder, mobility, throwWarmup, type Block, type Feel, type Plan } from '../plan/plans';
import { addDays, planForRole, type Role } from '../plan/cycle';

/** What each number feels like. Shown when he taps it, so everyone means the same thing by a 4. No consequences here, so nobody rounds down. */
export function scaleWords(n: number): string {
  if (n === 0) return 'No soreness.';
  if (n <= 2) return 'A little sore. Gone once you warm up.';
  if (n <= 4) return 'Sore. It eases as you warm up.';
  if (n <= 6) return 'Sore all day, or still there after you warm up.';
  return 'Very sore. You feel it doing normal things.';
}

export const BANDS: Array<{ range: string; name: string; feels: string; today: string }> = [
  { range: '0 to 2', name: 'Full plan', feels: scaleWords(1), today: 'Everything on his plan.' },
  { range: '3 to 4', name: 'Lighter day', feels: scaleWords(3), today: 'Lightest band and easy catch. No bullpen, no hard throws, no dumbbell arm work. Legs are fine.' },
  { range: '5 to 10', name: 'Recovery day', feels: scaleWords(5), today: 'No throwing and no bands. Easy bike, mobility and floor work. Then two easy throwing days before the full plan is back.' },
  { range: 'Pain', name: 'Stop', feels: 'Sharp, numb or tingling, or it changes how he throws.', today: 'Stop at any number and tell a coach. The athletic trainer sees him and runs the arm. We cover the rest of him.' },
];

export interface Entry { date: string; scale: number | null; flag: string }
export interface Hold { open: boolean; /** Boise date a coach last recorded that he was cleared. */ cleared: string | null }

/** full/light/sore follow today's number. stop = pain today. around = waiting on the athletic trainer. back = easing into throwing again. */
export type Stage = 'full' | 'light' | 'sore' | 'stop' | 'around' | 'back';
export interface ArmState { stage: Stage; /** back only: which easy day this is. */ step: number; of: number; afterPain: boolean; /** 5 or more at two check-in days in a row. */ twice: boolean }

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
  if (n !== null && n >= 5) return { ...FULL, stage: 'sore', twice: sore(days.at(-2)) };

  // The last thing that took him off throwing, and the good check-in days since. Sundays are off, so they do not count.
  const lastSore = days.filter(sore).at(-1)?.date ?? null;
  const clearedOn = cleared && cleared <= today && cleared >= addDays(today, -LOOK_BACK) ? cleared : null;
  const afterPain = !!clearedOn && (!lastSore || clearedOn > lastSore);
  const from = afterPain ? clearedOn! : lastSore ? addDays(lastSore, 1) : null;
  if (n !== null && n >= 3) return { ...FULL, stage: 'light', afterPain };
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
  return checkins.filter((c) => c.timing !== 'after').sort((a, b) => a.at.localeCompare(b.at)).map((c) => ({ date: c.date, scale: c.armScale ?? null, flag: hurt(c) ? 'pain' : '' }));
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
const COOL: Block = { title: 'After throwing', note: 'About 5 minutes.', items: [EX.lightEr, EX.stretchAgain] };

const BACK_DAYS: Array<{ headline: string; warm: Block; throwing: Block }> = [
  {
    headline: 'First day back. Short, easy catch.',
    warm: { title: 'Warm-up', note: 'About 15 minutes. Lightest band.', items: armWarmup },
    throwing: { title: 'Easy catch', note: '20 to 25 throws, no farther than 60 feet.', items: [{ ...EX.easyCatch, dose: '20 to 25 throws', how: 'No farther than 60 feet. Smooth and easy, no spin work and no drills. If it gets sorer as you throw, stop and tell your coach.' }] },
  },
  {
    headline: 'Second day back. Catch play, a little farther.',
    warm: { title: 'Warm-up', note: 'About 20 minutes, same order every time.', items: throwWarmup },
    throwing: { title: 'Catch play', note: '30 to 35 throws, no farther than 90 feet.', items: [{ ...EX.easyCatch, dose: '30 to 35 throws', how: 'Move back slowly to 90 feet, then work back in. Still easy. If it gets sorer as you throw, stop and tell your coach.' }] },
  },
  {
    headline: 'Third day back. Normal catch play.',
    warm: { title: 'Warm-up', note: 'About 20 minutes, same order every time.', items: throwWarmup },
    throwing: { title: 'Catch play', note: '40 to 45 throws. No mound yet.', items: [{ ...EX.easyCatch, dose: '40 to 45 throws', how: 'Out to 120 feet if it feels easy, then back in on a line. No mound yet.' }] },
  },
];

const NEXT_SORE: Plan['next'] = [
  ['0 to 2', 'Short, easy catch. Then one more easy day, then your full plan.'],
  ['3 to 4', 'A lighter day. Easy catch only.'],
  ['5 or more', 'Another recovery day, and the athletic trainer looks at it before you throw.'],
];
const NEXT_LIGHT: Plan['next'] = [
  ['0 to 2', 'Back to your full plan. A missed bullpen is not made up.'],
  ['3 to 4', 'Another lighter day. Three in a row, talk to your coach.'],
  ['5 or more', 'No throwing. A recovery day.'],
];

export function sorePlan(s: ArmState, role: Role): Plan | null {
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
  if (s.stage === 'sore') return {
    headline: 'Recovery day. No throwing.',
    say: s.twice ? ['Two days in a row at 5 or more. See the athletic trainer before you throw again.'] : ['Sleep 8 hours, eat three real meals and drink water. That is most of the work today.'],
    blocks: [BIKE, MOBILITY, { title: 'Mat flow', note: 'About 8 minutes, slow. No weight on your arm.', items: matFlowNoShoulder }, ...(role === 'strength' ? [LEGS_NO_ARM] : [])],
    nextTitle: 'Tomorrow, by your number',
    next: s.twice ? [['Next', 'Athletic trainer first. Then two easy throwing days, then your full plan.']] : NEXT_SORE,
    rest: true,
  };
  if (s.stage === 'light') return { ...planForRole('tired', role), nextTitle: 'Tomorrow, by your number', next: NEXT_LIGHT };
  const d = BACK_DAYS[s.step - 1];
  const after = s.of - s.step;
  return {
    headline: d.headline,
    say: s.afterPain ? ['If the athletic trainer gave you different steps, do those.'] : [],
    blocks: [d.warm, d.throwing, COOL, ...(role === 'strength' ? [LEGS_NO_ARM] : [])],
    nextTitle: 'Next',
    next: [['0 to 2', after > 0 ? 'The next easy day, a little farther.' : 'Your full plan. A missed bullpen is not made up.'], ['3 or more', 'Tell your coach. You go lighter, not farther.']],
  };
}

/** One word for the week strip while the arm comes first. Null when his normal word fits. */
export function soreWord(s: ArmState, role: Role): string | null {
  if (role === 'off' || s.stage === 'full') return null;
  return { stop: 'Stop', around: 'Legs', sore: 'Rest', light: 'Light', back: 'Catch' }[s.stage];
}

/** The coach's line for today. */
export function coachLine(s: ArmState): string | null {
  if (s.stage === 'back') return `Easy throwing day ${s.step} of ${s.of} on the way back${s.afterPain ? ' after pain' : ' from soreness'}. No bullpen today.`;
  if (s.stage === 'around') return 'Waiting on the athletic trainer. His app shows only work that does not use his arm.';
  return null;
}
