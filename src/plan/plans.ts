import { LEVELS, type Level } from '../lib/strengthGoals';

/** Body-weight multiples from level 2 to 5, e.g. "1.25x, 1.5x, 1.75x, 2x". */
const ratioPath = (pick: (l: Level) => number | null) => LEVELS.map(pick).filter((x): x is number => x != null).map((x) => `${x}x`).join(', ').replace(/, ([^,]+)$/, ' and $1');
// The daily arm plans players see. Fixed, coach-approved content: the page only picks among these,
// it never builds a workout on the spot. Source: "Meridian arm care routine (draft for trainer review)".
// Doses: arm strength from the published Thrower's Ten (2 x 10 off-season, 1 x 10 once games start, hold 2 seconds at the top);
// warm-up and band counts are our starting point. Band colors and every dose are the athletic trainer's to change.

/** 'draft' until RJ, the athletic trainer and the strength coach sign off. While draft, the page says so on every screen. */
export const PLAN_STATUS: 'draft' | 'approved' = 'draft';

export type Feel = 'good' | 'tired' | 'sore' | 'pain';
export type DayKind = 'throw' | 'lift' | 'off';

export const FEELS: Array<{ id: Feel; label: string; hint: string }> = [
  { id: 'good', label: 'Good', hint: 'Normal, ready to go' },
  { id: 'tired', label: 'Tired or tight', hint: 'Heavy, stiff or not fresh' },
  { id: 'sore', label: 'Sore', hint: 'Achy, but not sharp' },
  { id: 'pain', label: 'Pain', hint: 'Sharp, hurts to throw, or something feels wrong' },
];

export const DAYS: Array<{ id: DayKind; label: string; hint: string }> = [
  { id: 'throw', label: 'Throwing day', hint: 'Practice or throwing on your own' },
  { id: 'lift', label: 'Lifting day', hint: 'Strength work, no throwing' },
  { id: 'off', label: 'Off day', hint: 'No practice, no lifting' },
];

export interface Exercise { id: string; name: string; how: string; dose?: string; band?: boolean; /** A throwing drill: only on a Good day. */ drill?: boolean }

export const EX: Record<string, Exercise> = {
  openBooks: { id: 'openBooks', dose: '10 each side', name: 'Open books', how: 'Lie on your side, knees bent, and rotate your top arm open. Both sides.' },
  hip9090: { id: 'hip9090', dose: '10 switches', name: '90/90 hip switches', how: 'Sit with both knees bent at 90 degrees and rotate side to side. Both sides.' },
  shoulderStretch: { id: 'shoulderStretch', dose: '30 seconds, 2 times', name: 'Back-of-shoulder stretch', how: 'Cross-body stretch on your throwing arm. Gentle, no pain.' },
  balanceReach: { id: 'balanceReach', dose: '5 each leg', name: 'Single-leg balance reach', how: 'Stand on one leg and reach out with the other foot. Both legs.' },
  dynamic: { id: 'dynamic', dose: 'About 3 minutes', name: 'Moving warm-up', how: 'Light jog, skips, walking lunges with a twist, leg swings and big arm circles until you break a sweat.' },
  // The daily arm six (RJ, Dec 30): a few combined moves, a band, a bat and a ball, light enough for every day.
  rowRotate: { id: 'rowRotate', dose: '10 slow reps', name: 'Band row, then rotate up', how: 'Band at shoulder height. Pull your elbow back at shoulder height, then turn your hand up to the ceiling. Reverse it slowly.', band: true },
  reverseThrow: { id: 'reverseThrow', dose: '10 slow reps', name: 'Band reverse throw', how: 'Face the band. Go from your follow-through back up to your throwing position. Take 3 seconds on the way down, that is the part that slows your arm.', band: true },
  forwardThrow: { id: 'forwardThrow', dose: '10 slow reps', name: 'Band forward throw', how: 'Back to the band. Slow throwing motion in your own arm slot, all the way to your follow-through. Do not snap it.', band: true },
  bandPunch: { id: 'bandPunch', dose: '10 slow reps', name: 'Band punch', how: 'Back to the band, arm straight out at shoulder height. Keep the elbow straight and reach a little farther, then let it back slowly.', band: true },
  hammerTurns: { id: 'hammerTurns', dose: '10 each way', name: 'Bat turns and tilts', how: 'Elbow bent at your side, hold a bat near the middle, pointing up. Turn it palm down, then palm up. Then arm at your side, tilt it forward and back with only your wrist. Hold closer to the barrel to make it easier, closer to the handle to make it harder.' },
  fingertipSqueeze: { id: 'fingertipSqueeze', dose: '10 x 3 seconds', name: 'Fingertip squeeze', how: 'Hold a baseball with only your fingertips. Squeeze for 3 seconds, then let go all the way.' },
  rocker: { id: 'rocker', dose: "10 throws", name: 'Rocker throws', how: 'Feet apart facing your partner, rock your weight back and forward, then throw. Regular baseball, catch-play effort.', drill: true },
  pivotPickoff: { id: 'pivotPickoff', dose: '5 throws', name: 'Pivot pickoffs', how: 'Back foot planted, chest facing away from your partner. Turn your hips and shoulders to him and throw. Feet stay put until the ball is gone. Regular baseball, catch-play effort.', drill: true },
  walkingWindup: { id: 'walkingWindup', dose: "10 throws", name: 'Walking windups', how: 'Take a few walking steps into your delivery and throw. Regular baseball, catch-play effort.', drill: true },
  catchPlay: { id: 'catchPlay', dose: "About 10 minutes", name: 'Catch play into long toss', how: 'Start short and easy. Move back slowly throwing on an easy arc, only as far as you can throw without strain. Then work back in throwing on a line, a little firmer each step. No max-distance throws.' },
  lightEr: { id: 'lightEr', dose: '10 each', name: 'Light band cool-down', how: 'Easy external rotation, reverse flies and reverse throws with your lightest band.', band: true },
  stretchAgain: { id: 'stretchAgain', dose: '30 seconds each', name: 'Back-of-shoulder stretch and open books', how: 'Same as the warm-up.' },
  sideLyingEr: { id: 'sideLyingEr', dose: '2 x 10', name: 'Side-lying external rotation', how: 'Hold the lightest weighted ball, elbow tucked at your side. Turn your hand up to the ceiling, then lower it slowly.' },
  proneYT: { id: 'proneYT', dose: '2 x 10 each', name: 'Prone Y and T raises', how: 'Face down, lightest weighted ball in each hand, or empty hands. Raise your arms into a Y, then a T, thumbs up. Hold 2 seconds at the top.' },
  d2Diagonal: { id: 'd2Diagonal', dose: '2 x 10', name: 'Band diagonal pull-ups', how: 'Band under the opposite foot. Pull up and out across your body like drawing a sword, thumb ending up.', band: true },
  scaption: { id: 'scaption', dose: '2 x 10', name: 'Scaption raises', how: 'Lightest weighted ball in each hand, thumbs up. Raise to shoulder height slightly in front of your body.' },
  proneRowEr: { id: 'proneRowEr', dose: '2 x 10', name: 'Prone row into rotation', how: 'Face down, lightest weighted ball or 5 lb weight in your hand. Row it up, then rotate it forward until your forearm points ahead. Lower slowly.' },
  elbowCurlPress: { id: 'elbowCurlPress', dose: '2 x 10 each', name: 'Biceps curls and triceps extensions', band: true, how: 'Curl a 5 or 10 lb weight, 3 seconds down. Then band clipped high: elbows at your sides, push down until your arms are straight, 3 seconds back.' },
  forearmGrip: { id: 'forearmGrip', dose: '2 x 10 each', name: 'Forearm work for the elbow', how: 'Wrist curls with a 5 lb weight or lighter, then slow turns palm up and palm down holding a bat near the middle. Finish with a few fingertip squeezes on a baseball.' },
  // Recovery day mat flow (8 to 10 minutes) and the daily dead bug.
  rollDown: { id: 'rollDown', dose: '5 slow reps', name: 'Roll-down', how: 'Stand tall, chin to chest, roll down one bone at a time, hang, roll back up. Knees soft. Breathe out going down.' },
  deadBug: { id: 'deadBug', dose: '2 x 6 each side', name: 'Dead bug', how: 'On your back, arms up, knees over hips. Lower the opposite arm and leg slowly. Low back stays pressed flat. Breathe out as you reach.' },
  singleLegBridge: { id: 'singleLegBridge', dose: '2 x 6 each leg, 2-second hold', name: 'Single-leg bridge', how: 'One foot flat, other knee pulled in. Drive through the heel, hips level, no arching. Feel it in the glute, not the low back.' },
  sideLyingLegLift: { id: 'sideLyingLegLift', dose: '1 x 12 each leg', name: 'Side-lying leg lift', how: 'On your side in a straight line, top leg slightly behind. Lift with the heel leading, toes forward, hips stacked. No rolling back.' },
  sidePlank: { id: 'sidePlank', dose: '2 x 20 seconds each side', name: 'Side plank', how: 'Elbow under shoulder, knees down to start. Straight line head to feet.' },
  birdDog: { id: 'birdDog', dose: '1 x 6 each side, 3-second hold', name: 'Bird dog', how: 'Hands and knees. Reach the opposite arm and leg long, no twisting. Back stays flat enough to hold a ball.' },
  threadNeedle: { id: 'threadNeedle', dose: '8 each side', name: 'Thread the needle', how: 'Hands and knees. Reach one arm under your body, then open it up to the ceiling, eyes following the hand. Both sides.' },
  squeezeCarry: { id: 'squeezeCarry', dose: '1 carry each arm, 20 yards', name: 'Squeeze carry', how: 'Hold a 20 lb kettlebell in one hand. Squeeze as hard as you can, stand tall and walk 20 yards. Switch hands. Lighter if your strength coach says so.' },
  sprints: { id: 'sprints', dose: '6 x 20 yards, walk back', name: 'Short sprints', how: 'Fast but relaxed. Walk back and catch your breath before the next one, like the time between pitches.' },
  intervals: { id: 'intervals', dose: '4 x 2 minutes, 2 minutes easy between', name: 'Hard run or bike', how: 'Work hard for 2 minutes, then go easy for 2, like an inning and then the dugout.' },
  easyCardio: { id: 'easyCardio', dose: '10 minutes', name: 'Easy bike or brisk walk', how: 'You should be able to talk the whole time.' },
  broadJump: { id: 'broadJump', dose: '3 x 3', name: 'Broad jump', how: 'Swing your arms, jump forward off two feet and stick the landing. Walk back and reset every rep.' },
  medballRotation: { id: 'medballRotation', dose: '3 x 5 each side', name: 'Two-hand med ball throw into a wall', how: 'Side-on to the wall, ball at your back hip, both hands on it. Turn your hips and throw it into the wall as fast as you can. Use the ball your strength coach gives you.' },
  bodySplitSquat: { id: 'bodySplitSquat', dose: '3 x 10 each leg', name: 'Body-weight split squat', how: 'One foot forward, one back, hands on your hips. Lower until the back knee is just off the floor, then stand up tall.' },
  easyCatch: { id: 'easyCatch', dose: '20 to 25 throws', name: 'Easy catch play', how: 'Short and relaxed. Only as far as you can throw without strain.' },
  // Arm care that follows the six wrist and forearm moves, finger strength, push-and-hold and slow-lowering shoulder work.
  forearmSix: { id: 'forearmSix', dose: '1 x 10 each way', name: 'Forearm, all six ways', how: 'Forearm on a bench. With a 5 lb weight or lighter, curl the wrist up, then palm down and lift the back of the hand. With a bat held near the middle, turn the palm up, then down. Tilt toward the thumb, then toward the little finger. Slow both ways.' },
  fingers: { id: 'fingers', dose: '2 x 8 each', name: 'Finger strength', how: 'Hold a baseball with only your fingertips and squeeze for 3 seconds. Then put a rubber band around all five fingertips and open your hand slowly.' },
  wallHold: { id: 'wallHold', dose: '3 x 10 seconds each way', name: 'Push into the wall and hold', how: 'Elbow bent 90 degrees at your side. Push the back of your hand into a wall or door frame and hold, then turn and push with your palm. Build up over 3 seconds. Firm, never painful.' },
  slowEr: { id: 'slowEr', dose: '2 x 10', name: 'Side-lying rotation, slow down', how: 'Hold the lightest weighted ball, elbow tucked at your side. Lift it in 1 second, lower it in 4.' },
  // Lifts that make it single-leg and rotational.
  singleLegRdl: { id: 'singleLegRdl', dose: '3 x 8 each leg', name: 'Single-leg Romanian deadlift', how: '20 lb kettlebell in the hand opposite your standing leg. Push your hips back, back flat, until you feel your hamstring, then stand tall.' },
  oneArmRow: { id: 'oneArmRow', dose: '3 x 8 each arm', name: 'One-arm kettlebell row', how: 'Bend over with a flat back, free hand on your knee or a bench. Pull the 20 lb kettlebell to your hip, hold a second, lower it in 3.' },
  cableChop: { id: 'cableChop', dose: '3 x 8 each side', name: 'Half-kneeling chop', how: 'One knee down, side-on to a band clipped up high. Pull it down across your body with both hands and turn your trunk. Hips stay still.' },
  // Catch-play drills by focus. Five throws each, inside the catch play he already does.
  movingTarget: { id: 'movingTarget', dose: '5 throws', name: 'Moving target', how: 'Your partner moves the glove to a new spot before every throw. Hit it, and change your tempo each time.', drill: true },
  oneEye: { id: 'oneEye', dose: '5 throws', name: 'One-eye throws', how: 'At 45 feet or closer. Close one eye, find the glove, throw easy. Open both eyes before the ball comes back.', drill: true },
  changeupCatch: { id: 'changeupCatch', dose: '5 throws', name: 'Changeup-grip catch', how: 'Changeup grip, fastball arm speed, at the distance you are already throwing.', drill: true },
  mixedGrips: { id: 'mixedGrips', dose: '5 throws', name: 'Mixed grips', how: 'Tell your partner a pitch and a spot, then throw it. Change both every throw. Easy effort.', drill: true },
  landStrong: { id: 'landStrong', dose: '5 throws', name: 'Land strong', how: 'Stride, land on a firm front leg and throw over it. Hold your finish for a second.', drill: true },
  // Full-effort throwing on a velocity day (RJ, Dec 30). Regular baseball only, one kind a day, and the bullpen after it is short and easy.
  maxLongToss: { id: 'maxLongToss', dose: '8 to 10 throws at your farthest', name: 'Long toss, as far as you can', how: 'Loosen up on an easy arc and move back until you reach your farthest. Throw 8 to 10 there with a crow hop, resting between throws. Then work back in on a line for 5 or 6 throws. Regular baseball. Stop if it gets sore.' },
  pulldowns: { id: 'pulldowns', dose: '6 throws, a minute between', name: 'Pulldowns', how: 'After your full warm-up and catch play. Shuffle or crow hop into it and throw on a line into a net as hard as you can. Regular baseball, radar on, write down your best. Stop if it gets sore or your speed drops.' },
  // How to throw the bullpen he already has. Never adds a pitch.
  penVelo: { id: 'penVelo', dose: 'Your planned pitches', name: 'Fastball first', how: 'Most of it fastballs, then your changeup. One thought: smooth, then fast at the end.' },
  penCommand: { id: 'penCommand', dose: 'Your planned pitches', name: 'New target every pitch', how: 'Call a spot before every pitch. Never the same spot twice in a row. Think only about the glove.' },
  penArsenal: { id: 'penArsenal', dose: 'Your planned pitches', name: 'Mix every pitch', how: 'First half: shape and feel, any strike is good. Second half: call the pitch and the spot, then hit it. Never the same pitch three times in a row.' },
  penArm: { id: 'penArm', dose: 'Your planned pitches', name: 'Smooth and easy', how: 'Same easy effort on every pitch, no radar. Stop if it gets sorer as you throw.' },
  trapBar: { id: 'trapBar', dose: '3 x 5', name: 'Trap bar deadlift', how: `Feet under the bar, chest up, push the floor away. Use a weight you could lift 2 more times with good form. Goal for levels 2 to 5: ${ratioPath((l) => l.trapBar)} your body weight.` },
  squat: { id: 'squat', dose: '3 x 5', name: 'Squat', how: `Brace, sit down between your heels, knees over toes, stand tall. Level 1 is goblet squats until your strength coach OKs your form. Goal for levels 2 to 5: ${LEVELS.filter((l) => l.squat && l.squat[0] === l.squat[1]).map((l) => `${l.squat?.[0]}x`).join(', ')}, then ${LEVELS[4].squat?.[0]}x to ${LEVELS[4].squat?.[1]}x your body weight.` },
  splitSquat: { id: 'splitSquat', dose: '3 x 6 each leg', name: 'Rear-foot-elevated split squat', how: 'Back foot on a bench, front shin about straight up. Lower until the back knee is just off the floor. Goal: both legs lift the same weight, within about 10%.' },
  chinUps: { id: 'chinUps', dose: '3 sets, stop 2 short of your max', name: 'Chin-ups', how: `Palms toward you, chin over the bar, all the way down each rep. Goal for levels 1 to 5: ${LEVELS.map((l) => l.chinUps).join(', ')} or more in a row.` },
  pushUps: { id: 'pushUps', dose: '3 sets, stop 2 short of your max', name: 'Push-ups', how: `Straight line head to heels, chest to a fist off the floor. Goal for levels 1 to 5: ${LEVELS.map((l) => l.pushUps).join(', ')} or more in a row.` },
  core: { id: 'core', dose: '2 x 20 seconds each side', name: 'Side plank to finish', how: 'Elbow under shoulder, straight line head to feet. Both sides.' },
};

export const lifts = [EX.trapBar, EX.squat, EX.splitSquat, EX.chinUps, EX.pushUps, EX.core];
export const lowerLifts = [EX.trapBar, EX.squat, EX.splitSquat, EX.core];

export const mobility = [EX.openBooks, EX.hip9090, EX.shoulderStretch, EX.balanceReach];
/** The four band moves of the daily six, in order. Together they work the back and front of the shoulder and the shoulder blade. */
export const bandSeries = [EX.rowRotate, EX.reverseThrow, EX.forwardThrow, EX.bandPunch];
export const DAILY_TITLE = 'Daily arm six';
/** Every day, light. A normal arm does all six; a lighter day keeps only the band moves, inside its warm-up. */
export const dailySix: Block = { title: DAILY_TITLE, note: 'About 6 minutes. J-bands, a bat and a baseball, slow and smooth. You should feel warm, not tired.', items: [...bandSeries, EX.hammerTurns, EX.fingertipSqueeze] };
/** Thrower's Ten style arm strength, in order. */
export const armStrength = [EX.d2Diagonal, EX.sideLyingEr, EX.proneYT, EX.scaption, EX.proneRowEr, EX.elbowCurlPress, EX.forearmGrip];
export const armWarmup = [EX.dynamic, EX.deadBug, ...mobility, ...bandSeries];
/** Before throwing: the same warm-up with one heavy squeeze carry per arm after the moving warm-up and dead bug (RJ, Dec 29). */
export const throwWarmup = [EX.dynamic, EX.deadBug, EX.squeezeCarry, ...armWarmup.slice(2)];
/** On a normal day the band moves are in the daily six, so the warm-up leaves them out. */
const withoutBands = (x: Exercise[]) => x.filter((y) => !bandSeries.includes(y));
export const fullWarmup = withoutBands(throwWarmup);
/** Recovery day mat flow, in order. Arm number 5 or more skips the two that put weight through the shoulder. */
export const matFlow = [EX.rollDown, EX.deadBug, EX.singleLegBridge, EX.sideLyingLegLift, EX.sidePlank, EX.birdDog];
export const matFlowNoShoulder = matFlow.filter((x) => x.id !== 'sidePlank' && x.id !== 'birdDog');
export const afterThrowing = [EX.lightEr, EX.stretchAgain];

export interface Block { title: string; note?: string; items: Exercise[] }
export interface Plan {
  headline: string;
  /** Short lines shown above the workout, most important first. */
  say: string[];
  blocks: Block[];
  /** Pain: no exercises at all, only stop and tell. */
  stop?: boolean;
  /** What the next few days look like while the arm comes first. */
  next?: Array<[string, string]>;
  nextTitle?: string;
  /** The arm is resting: shown as a recovery plan, not a workout. */
  rest?: boolean;
}

const tellCoach = 'Tell your coach how your arm feels at the start of practice.';
const soreTwice = 'If you were sore last session too, see the athletic trainer before you throw again.';

export const PAIN_PLAN: Plan = {
  headline: 'Stop. No throwing and no arm exercises today.',
  stop: true,
  say: [
    'Tell your coach and the athletic trainer today.',
    'You go back to throwing only after the athletic trainer clears you.',
    'Telling us about pain never costs you your spot or your playing time.',
  ],
  blocks: [],
  nextTitle: 'What happens next',
  next: [['Tomorrow', 'Your app shows work that doesn\u2019t use your arm.'], ['Once cleared', 'Three easy throwing days, then your next bullpen.']],
};

export const PLANS_BY_FEEL: Record<Exclude<Feel, 'pain'>, Record<DayKind, Plan>> = {
  good: {
    throw: {
      headline: 'Full arm care, then throw your planned work.',
      say: [],
      blocks: [
        { title: 'Warm-up', note: 'About 12 minutes, same order every time.', items: fullWarmup },
        dailySix,
        { title: 'Throwing warm-up', note: 'About 10 minutes. Regular baseball only.', items: [EX.catchPlay, EX.rocker, EX.walkingWindup] },
        { title: 'Throwing', note: 'Throw what your coach planned for today. If anything starts to hurt, stop and tell your coach.', items: [] },
        { title: 'After throwing', note: 'About 5 minutes. Ice only if you want it.', items: afterThrowing },
      ],
    },
    lift: {
      headline: 'Arm care warm-up, then lift.',
      say: ['This warm-up counts as one of your three arm care days this week.'],
      blocks: [
        { title: 'Before lifting', note: 'About 10 minutes.', items: withoutBands(armWarmup) },
        dailySix,
        { title: 'Arm strength', note: 'Start with the lightest weighted ball, 2 pounds or less. Hold it, never throw it. Move up to the 5 lb weight only when every rep is easy and clean. Hold 2 seconds at the top, lower slowly. 1 x 10 once games start. Stop any exercise that hurts.', items: armStrength },
        { title: 'Lift', note: 'Same lifts for everyone. Your strength coach places you in a level from 1 (Learn) to 5 (Elite), and you move up when you hit the numbers with good form. The goal is your own next level, not anyone else\u2019s.', items: lifts },
      ],
    },
    off: {
      headline: 'No throwing today. Just your 10-minute daily arm care.',
      say: ['Every day, even off days: keeps the arm moving without tiring it.'],
      blocks: [dailySix, { title: 'Mobility', note: 'About 6 minutes.', items: mobility }],
    },
  },
  tired: {
    throw: {
      headline: 'Catch play only today.',
      say: ['No bullpen and no hard throws unless your coach says otherwise.', tellCoach],
      blocks: [
        { title: 'Before throwing', note: 'Use your lightest band today.', items: [...armWarmup, { ...EX.catchPlay, name: 'Easy catch play', how: 'Short and relaxed on an easy arc. No long toss today.' }] },
        { title: 'After throwing', note: 'Ice only if you want it.', items: afterThrowing },
      ],
    },
    lift: {
      headline: 'Light arm care, then lower body and core.',
      say: ['Skip the shoulder weights today.'],
      blocks: [
        { title: 'Before lifting', note: 'Use your lightest band today.', items: armWarmup },
        { title: 'Lift', note: 'Legs and core only today. No chin-ups or push-ups.', items: lowerLifts },
      ],
    },
    off: {
      headline: 'No throwing. Easy daily arm care.',
      say: ['Check in again before your next practice.'],
      blocks: [{ title: 'Daily arm care', note: 'About 8 minutes. Lightest band, slow and easy.', items: [...mobility, EX.lightEr] }],
    },
  },
  sore: {
    throw: {
      headline: 'No hard throwing today.',
      say: ['Tell your coach before practice. Your coach decides whether you play light catch.', soreTwice],
      blocks: [{ title: 'Arm care', note: 'Mobility only. No bands.', items: mobility }],
    },
    lift: {
      headline: 'Mobility, then lower body and core only.',
      say: ['Nothing that loads your throwing arm today.', soreTwice],
      blocks: [
        { title: 'Before lifting', note: 'Mobility only. No bands.', items: mobility },
        { title: 'Lift', note: 'Legs and core only today. No chin-ups or push-ups.', items: lowerLifts },
      ],
    },
    off: {
      headline: 'Rest day. Mobility only.',
      say: ['Tell your coach at your next practice.', soreTwice],
      blocks: [{ title: 'Arm care', note: 'No bands.', items: mobility }],
    },
  },
};

/** Pain overrides the day: there is no workout to pick. */
export function planFor(feel: Feel, day: DayKind | null): Plan | null {
  if (feel === 'pain') return PAIN_PLAN;
  if (!day) return null;
  return PLANS_BY_FEEL[feel][day];
}

/** Same places as the coach's check-in. */
export const AREAS = ['Shoulder', 'Elbow', 'Forearm', 'Biceps', 'Back', 'Other'];

/**
 * Which arm care version a saved 0 to 10 check-in gets. DRAFT thresholds for the athletic trainer to approve:
 * 0 to 2 the full routine, 3 to 4 the light version, 5 or more mobility only. Pain or a restriction: stop.
 * This only picks among the fixed plans above. It is never a clearance to throw.
 */
export function feelFromCheckIn(scale: number | null, flag: '' | 'pain' | 'restriction'): Feel {
  if (flag) return 'pain';
  if (scale === null) return 'good';
  if (scale <= 2) return 'good';
  if (scale <= 4) return 'tired';
  return 'sore';
}
