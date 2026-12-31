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
  // Arm care is two jobs (RJ, Dec 30): a light band warm-up that wakes the arm up, and a short strength set with weights.
  rowRotate: { id: 'rowRotate', dose: '1 x 10, light', name: 'Band row, then rotate up', how: 'Band at shoulder height. Pull your elbow back at shoulder height, then turn your hand up to the ceiling. Reverse it slowly.', band: true },
  reverseThrow: { id: 'reverseThrow', dose: '1 x 10, light', name: 'Band reverse throw', how: 'Face the band. Go from your follow-through back up to your throwing position. Take 3 seconds on the way down, that is the part that slows your arm.', band: true },
  forwardThrow: { id: 'forwardThrow', dose: '1 x 10, light', name: 'Band forward throw', how: 'Back to the band. Slow throwing motion in your own arm slot, all the way to your follow-through. Do not snap it.', band: true },
  bandPunch: { id: 'bandPunch', dose: '1 x 10, light', name: 'Band punch', how: 'Back to the band, arm straight out at shoulder height. Keep the elbow straight and reach a little farther, then let it back slowly.', band: true },
  // The lift, twice a week: hips, legs, push and pull. One leg at a time, so 20 lb kettlebells are enough to start (RJ's gear, Dec 30).
  splitSquat: { id: 'splitSquat', dose: '3 x 10 each leg', name: 'Split squat, back foot up', how: 'Back foot on a bench, a 20 lb kettlebell in each hand. Lower until your back knee is just off the floor, then stand up strong. New to it? Start with no weight.' },
  singleLegRdl: { id: 'singleLegRdl', dose: '3 x 10 each leg', name: 'Single-leg deadlift', how: 'Kettlebell in the hand opposite your standing leg. Push your hips back, back flat, until you feel your hamstring, then stand tall.' },
  pushUps: { id: 'pushUps', dose: '3 sets, stop 2 short of your max', name: 'Push-ups', how: 'Straight line head to heels, chest to a fist off the floor.' },
  oneArmRow: { id: 'oneArmRow', dose: '3 x 10 each arm', name: 'One-arm row', how: 'Bend over with a flat back, free hand on your knee or a bench. Pull the kettlebell to your hip, hold a second, 3 seconds down.' },
  // The four arm strength moves. Mostly the muscles that slow the arm down, plus the forearm for the elbow.
  sideLyingEr: { id: 'sideLyingEr', dose: '3 x 10 to 15', name: 'Side-lying rotate out', how: 'Lie on your other side, elbow tucked at your side, lightest weighted ball in your hand. Turn your hand up to the ceiling, then take 3 seconds down. Work up to 5 lb. After that, go slower, not heavier.' },
  proneYT: { id: 'proneYT', dose: '3 x 10 to 15 each', name: 'Face-down Y and T raises', how: 'Face down on a bench or the floor. Raise your arms into a Y, thumbs up, 3 seconds down. Then into a T. Start with empty hands, then the lightest weighted ball. 5 lb is the most. After that, pause 2 seconds at the top.' },
  hammerTurns: { id: 'hammerTurns', dose: '3 x 10 to 15 each way', name: 'Bat turns, both ways', how: 'Sit with your forearm on your leg and hold a bat near the middle. Turn it slowly palm down, then palm up. Hold closer to the handle to make it harder.' },
  wristCurls: { id: 'wristCurls', dose: '3 x 10 to 15 each way', name: 'Wrist curls, both ways', how: 'Forearm on your leg with a 5 lb weight, palm up. Curl your wrist up, 3 seconds down. Then palm down and lift the back of your hand. Move up to 10 lb when it gets easy.' },
  sleeperStretch: { id: 'sleeperStretch', dose: '5 x 1 minute', name: 'Sleeper stretch', how: 'Lie on your throwing side, elbow in front of you and bent 90 degrees. Use your other hand to ease your forearm toward the floor. Gentle, never painful. If it pinches, pull your arm across your chest instead.' },
  rocker: { id: 'rocker', dose: "10 throws", name: 'Rocker throws', how: 'Feet apart facing your partner, rock your weight back and forward, then throw. Regular baseball, catch-play effort.', drill: true },
  pivotPickoff: { id: 'pivotPickoff', dose: '5 throws', name: 'Pivot pickoffs', how: 'Back foot planted, chest facing away from your partner. Turn your hips and shoulders to him and throw. Feet stay put until the ball is gone. Regular baseball, catch-play effort.', drill: true },
  walkingWindup: { id: 'walkingWindup', dose: "10 throws", name: 'Walking windups', how: 'Take a few walking steps into your delivery and throw. Regular baseball, catch-play effort.', drill: true },
  catchPlay: { id: 'catchPlay', dose: "About 10 minutes", name: 'Catch play into long toss', how: 'Start short and easy. Move back slowly throwing on an easy arc, only as far as you can throw without strain. Then work back in throwing on a line, a little firmer each step. No max-distance throws.' },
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
  easyCardio: { id: 'easyCardio', dose: '10 minutes', name: 'Easy bike or brisk walk', how: 'You should be able to talk the whole time.' },
  medballRotation: { id: 'medballRotation', dose: '3 x 5 each side', name: 'Two-hand med ball throw into a wall', how: 'Side-on to the wall, ball at your back hip, both hands on it. Turn your hips and throw it into the wall as fast as you can. Use the ball your strength coach gives you.' },
  bodySplitSquat: { id: 'bodySplitSquat', dose: '3 x 10 each leg', name: 'Body-weight split squat', how: 'One foot forward, one back, hands on your hips. Lower until the back knee is just off the floor, then stand up tall.' },
  easyCatch: { id: 'easyCatch', dose: '20 to 25 throws', name: 'Easy catch play', how: 'Short and relaxed. Only as far as you can throw without strain.' },
  // Catch-play drills by focus. Five throws each, inside the catch play he already does.
  movingTarget: { id: 'movingTarget', dose: '5 throws', name: 'Moving target', how: 'Your partner moves the glove to a new spot before every throw. Hit it, and change your tempo each time.', drill: true },
  oneEye: { id: 'oneEye', dose: '5 throws', name: 'One-eye throws', how: 'At 45 feet or closer. Close one eye, find the glove, throw easy. Open both eyes before the ball comes back.', drill: true },
  changeupCatch: { id: 'changeupCatch', dose: '5 throws', name: 'Changeup-grip catch', how: 'Changeup grip, fastball arm speed, at the distance you are already throwing.', drill: true },
  mixedGrips: { id: 'mixedGrips', dose: '5 throws', name: 'Mixed grips', how: 'Tell your partner a pitch and a spot, then throw it. Change both every throw. Easy effort.', drill: true },
  // Full-effort throwing on a velocity day (RJ, Dec 30). Regular baseball only, one kind a day, and the bullpen after it is short and easy.
  maxLongToss: { id: 'maxLongToss', dose: '8 to 10 throws at your farthest', name: 'Long toss, as far as you can', how: 'Loosen up on an easy arc and move back until you reach your farthest. Throw 8 to 10 there with a crow hop, resting between throws. Then work back in on a line for 5 or 6 throws. Regular baseball. Stop if it gets sore.' },
  pulldowns: { id: 'pulldowns', dose: '6 throws, a minute between', name: 'Pulldowns', how: 'After your full warm-up and catch play. Shuffle or crow hop into it and throw on a line into a net as hard as you can. Regular baseball, radar on, write down your best. Stop if it gets sore or your speed drops.' },
  // How to throw the bullpen he already has. Never adds a pitch.
  penVelo: { id: 'penVelo', dose: 'Your planned pitches', name: 'Fastball first', how: 'Most of it fastballs, then your changeup. One thought: smooth, then fast at the end.' },
  penCommand: { id: 'penCommand', dose: 'Your planned pitches', name: 'New target every pitch', how: 'Call a spot before every pitch. Never the same spot twice in a row. Think only about the glove.' },
  penArsenal: { id: 'penArsenal', dose: 'Your planned pitches', name: 'Mix every pitch', how: 'First half: shape and feel, any strike is good. Second half: call the pitch and the spot, then hit it. Never the same pitch three times in a row.' },
  penArm: { id: 'penArm', dose: 'Your planned pitches', name: 'Smooth and easy', how: 'Same easy effort on every pitch, no radar. Stop if it gets sorer as you throw.' },
};


export const mobility = [EX.openBooks, EX.hip9090, EX.shoulderStretch, EX.balanceReach];
/** The four light band moves, in order: back and front of the shoulder and the shoulder blade. */
export const bandSeries = [EX.rowRotate, EX.reverseThrow, EX.forwardThrow, EX.bandPunch];
/** The whole warm-up, every day he throws or lifts. */
export const armWarmup = [EX.dynamic, ...bandSeries];
export const WARMUP: Block = { title: 'Warm-up', note: 'About 7 minutes. Light bands, one set. You should feel warm, not tired.', items: armWarmup };
/** One stretch, the last thing every day he throws or lifts. */
export const STRETCH: Block = { title: 'Stretch', note: 'About 5 minutes.', items: [EX.sleeperStretch] };
export const LIFT: Block = { title: 'Lift', note: 'About 25 minutes. Throw the med ball first, while you are fresh. When it gets easy, go slower or heavier. 2 sets once games start.', items: [{ ...EX.medballRotation, dose: '3 x 5 each side' }, EX.splitSquat, EX.singleLegRdl, EX.pushUps, EX.oneArmRow] };
export const LEGS: Block = { title: 'Lift', note: 'About 10 minutes. Legs only today.', items: [EX.splitSquat, EX.singleLegRdl] };
/** After the lift, never before throwing. The row in the lift covers the upper back. */
export const armStrength = [EX.sideLyingEr, EX.proneYT, EX.hammerTurns, EX.wristCurls];
export const STRENGTH_TITLE = 'Arm strength';
export const ARM_STRENGTH: Block = { title: STRENGTH_TITLE, note: 'About 12 minutes. When all 3 sets reach 15 clean reps, go up a little. 2 sets once games start. Hold the ball, never throw it.', items: armStrength };
/** Recovery day mat flow, in order. Arm number 5 or more skips the two that put weight through the shoulder. */
export const matFlow = [EX.rollDown, EX.deadBug, EX.singleLegBridge, EX.sideLyingLegLift, EX.sidePlank, EX.birdDog];
export const matFlowNoShoulder = matFlow.filter((x) => x.id !== 'sidePlank' && x.id !== 'birdDog');

export interface Block { title: string; note?: string; items: Exercise[] }
export interface Plan {
  headline: string;
  /** Short lines shown above the workout, most important first. */
  say: string[];
  blocks: Block[];
  /** Never required and never counted: folded away under his list. */
  extra?: Exercise[];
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

const EASY_CATCH = { ...EX.catchPlay, id: 'easyCatch', name: 'Easy catch play', how: 'Short and relaxed. Only as far as you can throw without strain.' };
const REST: Block = { title: 'Loosen up', note: 'About 6 minutes. No bands.', items: mobility };

/** The whole program: warm up, throw, stretch. Twice a week he also lifts. Nothing else is asked of him. */
export const PLANS_BY_FEEL: Record<Exclude<Feel, 'pain'>, Record<DayKind, Plan>> = {
  good: {
    throw: {
      headline: 'Warm up, throw, stretch.',
      say: [],
      blocks: [WARMUP, { title: 'Throwing', note: 'Throw what your coach planned for today. If anything starts to hurt, stop and tell your coach.', items: [EX.catchPlay, { ...EX.rocker, dose: '5 throws' }] }, STRETCH],
      extra: [EX.sprints],
    },
    lift: { headline: 'Warm up, lift, stretch.', say: [], blocks: [WARMUP, LIFT, ARM_STRENGTH, STRETCH], extra: [EX.squeezeCarry] },
    off: { headline: 'Day off. No throwing.', say: [], blocks: [], extra: matFlow },
  },
  tired: {
    throw: {
      headline: 'Catch play only today.',
      say: ['No bullpen and no hard throws unless your coach says otherwise.', tellCoach],
      blocks: [{ ...WARMUP, note: 'About 7 minutes. Lightest band today.' }, { title: 'Easy throwing', note: 'About 10 minutes, nothing hard.', items: [EASY_CATCH] }, STRETCH],
    },
    lift: { headline: 'Warm up, legs, stretch.', say: ['Skip the arm weights today.'], blocks: [{ ...WARMUP, note: 'About 7 minutes. Lightest band today.' }, LEGS, STRETCH] },
    off: { headline: 'Day off. No throwing and no arm work.', say: [], blocks: [], extra: matFlow },
  },
  sore: {
    throw: { headline: 'No hard throwing today.', say: ['Tell your coach before practice. Your coach decides whether you play light catch.', soreTwice], blocks: [REST] },
    lift: { headline: 'Loosen up, then legs only.', say: ['Nothing that loads your throwing arm today.', soreTwice], blocks: [REST, { title: 'Legs, body weight', note: 'About 5 minutes. Nothing in your hands.', items: [EX.bodySplitSquat] }] },
    off: { headline: 'Day off. Rest the arm.', say: [soreTwice], blocks: [], extra: matFlowNoShoulder },
  },
};
/** The day before a bullpen, and any other easy throwing day. */
export const EASY_DAY: Plan = { headline: 'Easy day. Warm up, throw, stretch.', say: [], blocks: [WARMUP, { title: 'Easy throwing', note: 'About 10 minutes, nothing hard.', items: [EASY_CATCH, EX.rocker] }, STRETCH], extra: matFlow };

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
