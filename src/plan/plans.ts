// The daily arm plans players see. Fixed, coach-approved content: the page only picks among these,
// it never builds a workout on the spot. Every day is three steps (RJ, Dec 30): warm up, throw, after you throw. Lifts are goals
// he tracks (src/lib/lifts.ts), not a workout here. Source: "Meridian arm care routine (draft for trainer review)".
// Doses: arm strength from the published Thrower's Ten (2 x 10 off-season, 1 x 10 once games start, hold 2 seconds at the top);
// The warm-up runs easy to fast (raise, loosen, then speed; Pfeifer 2020). Warm-up and band counts are our starting point. Band colors and every dose are the athletic trainer's to change.

export type Feel = 'good' | 'tired' | 'sore' | 'pain';
export type DayKind = 'throw' | 'lift' | 'off';

export const FEELS: Array<{ id: Feel; label: string; hint: string }> = [
  { id: 'good', label: 'Good', hint: 'Normal, ready to go' },
  { id: 'tired', label: 'Tired or tight', hint: 'Heavy, stiff or not fresh' },
  { id: 'sore', label: 'Sore', hint: 'Achy, but not sharp' },
  { id: 'pain', label: 'Pain', hint: 'Sharp, hurts to throw, or something feels wrong' },
];

export const DAYS: Array<{ id: DayKind; label: string; hint: string }> = [
  { id: 'throw', label: 'Hard throwing day', hint: 'Bullpen or long toss' },
  { id: 'lift', label: 'Catch day', hint: 'Easy catch, then arm work' },
  { id: 'off', label: 'Off day', hint: 'No throwing' },
];

export interface Exercise { id: string; name: string; how: string; /** What it does for him, one line. */ why: string; dose?: string; /** Small heading inside a longer list. */ part?: string; band?: boolean; /** A throwing drill: only on a Good day. */ drill?: boolean; /** Another move he may do instead, by id. */ alt?: string; /** Set when a coach has deleted some of the other ways to do it. */ ways?: string[] }

/** RJ, Dec 31: catch ends with a feel for the changeup. Inside the throws he already makes, never extra. */
export const CHANGEUP_FINISH = 'As you come back in, use your changeup grip for the last 5 throws.';

export const EX: Record<string, Exercise> = {
  openBooks: { id: 'openBooks', dose: '10 each side', name: 'Open books', why: 'Loosens your upper back so your arm does not have to do all the turning.', how: 'Lie on your side, knees bent, and rotate your top arm open. Both sides.' },
  hip9090: { id: 'hip9090', dose: '10 switches', name: '90/90 hip switches', why: 'Loosens your hips so you can stride and turn.', how: 'Sit with both knees bent at 90 degrees and rotate side to side. Both sides.' },
  shoulderStretch: { id: 'shoulderStretch', dose: '30 seconds, 2 times', name: 'Back-of-shoulder stretch', why: 'Eases tightness behind your shoulder.', how: 'Cross-body stretch on your throwing arm. Gentle, no pain.' },
  balanceReach: { id: 'balanceReach', dose: '5 each leg', name: 'Single-leg balance reach', why: 'Steadies the leg you push off and the leg you land on.', how: 'Stand on one leg and reach out with the other foot. Both legs.' },
  // The pre-throw warm-up (RJ, Dec 30): get warm, loosen up, run, then the arm. Easy to fast, so the floor work comes before the sprints.
  jog: { id: 'jog', part: 'Get moving', dose: '2 minutes', name: 'Easy jog', why: 'Warm muscles stretch and move better.', how: 'Easy enough to talk. By the end you should be starting to sweat.' },
  swoops: { id: 'swoops', part: 'Get moving', dose: '20 yards', name: 'Swoops', why: 'Loosens your hamstrings and calves for your stride.', how: 'Step out with one heel, toes up, leg almost straight. Push your hips back and swoop both hands down past your toes, then stand and step to the other leg. Keep your back flat.' },
  karaoke: { id: 'karaoke', part: 'Get moving', dose: '20 yards each way', name: 'Karaoke', why: 'Gets your hips turning while your shoulders stay quiet, like your delivery.', how: 'Move sideways, crossing your back leg in front, then behind. Turn your hips and keep your chest facing the same way. Face the same way coming back.' },
  skaters: { id: 'skaters', part: 'Get moving', dose: '5 each side, easy', name: 'Side skaters', why: 'Wakes up your groin and the hip you push off with.', how: 'Push off one leg sideways and land softly on the other, knee bent. Hold it for a second, then push back. Smooth, not as far as you can.' },
  hipTurns: { id: 'hipTurns', part: 'Get moving', dose: '5 turns each side', name: '90/90 hips with a turn', why: 'Loosens your hips and upper back, so your arm does not have to do all the turning.', how: 'Sit with both knees bent at 90 degrees, one leg in front and one to the side. Turn your chest over your front leg, then open up and turn the other way, eyes following your hand. Turn from your upper back, not your lower back. After 5, switch your knees to the other side.' },
  buildUps: { id: 'buildUps', part: 'Get moving', dose: '2 x 30 yards', name: 'Build-up sprints', why: 'Tells your body it is about to move fast.', how: 'Start easy and get faster the whole way. Finish the first one at about 80%, the second at about 90%. Never all-out. Slow down gradually and walk back.' },
  // Hard days only, when RJ is there to watch. Bent at landing, then firm: in 52 pitchers around 15, the knee's angle at landing did not go with ball
  // speed, but a knee that was straighter from late cocking to release did (van Trigt 2018). An association, not proof the drill adds speed.
  firmFrontLeg: { id: 'firmFrontLeg', part: 'Get your arm ready', dose: '5 throws', name: 'Lead leg block med ball throw', why: 'Teaches your front leg to stop you, so your speed goes into the ball.', how: 'Med ball, 4 to 6 lb, held at your throwing shoulder with both hands. Stand sideways to a wall, load your back leg and stride like a pitch. Land with your front knee bent, then push the ground away so the leg gets firm while your hips and chest turn and throw the ball into the wall. Keep both hands on it until it leaves, and let your back leg come through. Never snap the knee straight.' },
  squeezeCarry: { id: 'squeezeCarry', part: 'Get your arm ready', dose: '30 seconds, once', name: 'Squeeze carry', why: 'Turns on your grip and forearm, the muscles that help support your elbow.', how: 'A 20 lb kettlebell in each hand. Squeeze until your knuckles go white, stand tall and walk. Only one? Do 30 seconds each hand. No kettlebell at home? Use anything heavy with a handle. One time only, so your grip is fresh to throw.' },
  // Arm care is two jobs (RJ, Dec 30): a light band warm-up that wakes the arm up, and a short strength set with weights.
  bandITY: { id: 'bandITY', dose: '6 of each, light', name: 'J-band I-T-Y’s', why: 'Wakes up the back of your shoulders and the muscles that hold your shoulder blades.', how: 'Face the fence with a band on each wrist, arms straight and thumbs up. Raise both arms straight overhead for the I, straight out to your sides for the T, and in between for the Y. Slow on the way back, and do not shrug.', band: true },
  // Both arms, and a reach at the end: the reach keeps the shoulder blade work the old band punch did.
  bandChestFly: { id: 'bandChestFly', dose: '1 x 10, light', name: 'J-band forward flys', why: 'Warms up your chest and the front of your shoulders.', how: 'Back to the fence with a band on each wrist, arms out to your sides just below shoulder height, elbows a little bent. Bring your hands together in front of you and reach a little farther. Go back slowly, and stop when your hands are even with your chest.', band: true },
  reverseThrow: { id: 'reverseThrow', dose: '1 x 10, light', name: 'J-band reverse throws', why: 'Practices slowing your arm down, before you ask it to at full speed.', how: 'Face the band. Go from your follow-through back up to your throwing position. Take 3 seconds on the way down, that is the part that slows your arm.', band: true },
  // RJ, Dec 30: a player may swap the band for a ball if it feels better. Instead of the band, never on top of it, and only on a normal arm.
  reverseThrowBall: { id: 'reverseThrowBall', dose: '8 to 10 easy throws', name: 'Reverse throws with a ball', why: 'Same job as the band, slowing your arm down. Pick whichever feels better.', how: 'Do these instead of the band, not both. Lightest weighted ball, 2 lb or less. Kneel with your back to a wall or net, throwing-side knee down. Turn your chest and toss the ball behind you, thumb up, letting it go above your throwing shoulder. Easy effort, never hard.' },
  forwardThrow: { id: 'forwardThrow', dose: '10 easy, warm-up only', name: 'J-band forward throws', why: 'Takes your arm through your throwing path with no stress on it.', how: 'Back to the band. Loose, easy arm circle in your own arm slot, all the way to your follow-through. This is only to get loose, so never pull hard or snap it.', band: true },
  // The arm moves. Everything on the daily list uses bands, a bat or dumbbells (RJ, Jan 2). Mostly the muscles that slow the arm down, plus the elbow. Elbow map (Werner 1993, 7 adult pitchers): biceps works
  // while lengthening to stop the elbow after release, wrist extensors slow the wrist, forearm flexors and pronator hold the inside. Triceps gets its work from bench.
  sideLyingEr: { id: 'sideLyingEr', dose: '1 x 10 to 15, light', name: 'Side-lying rotate out', why: 'Your brakes. These small muscles slow your arm down after every throw.', how: 'Lie on your other side, elbow tucked at your side, a light dumbbell in your hand. No dumbbell? Use a full water bottle, not a bat. Turn your hand up to the ceiling, then take 3 seconds down. Work up to 5 lb. After that, go slower, not heavier.' },
  proneYT: { id: 'proneYT', dose: '1 x 10 to 15 each, light', name: 'Face-down Y and T raises', why: 'Your arm throws off your shoulder blade. These muscles hold it steady.', how: 'Face down on a bed, a bench or the floor. Raise your arms into a Y, thumbs up, 3 seconds down. Then into a T. Empty hands are enough. When 15 is easy, pause 2 seconds at the top.' },
  // The one real gap in the old list: nothing after throwing trained the front of the cuff (subscapularis) or the serratus, both at their peak as the arm comes forward.
  pushUpPlus: { id: 'pushUpPlus', dose: '1 x 10 to 15', name: 'Push-up plus', why: 'Your gas pedal. These muscles whip your arm forward into release.', how: 'Do a push-up. At the top, keep your elbows straight and push the floor away until your upper back rounds a little. Hold 1 second. Too hard? Do it on your knees.' },
  turnOverCurls: { id: 'turnOverCurls', dose: '1 x 10 to 15, light', name: 'Turn-over curls', why: 'Your elbow snaps straight when you throw. Your biceps is its brake.', how: 'Stand with a light dumbbell in your throwing hand, palm up. No dumbbell? Hold a bat in the middle. Curl up, turn your palm down at the top, then take 4 seconds to lower. The slow way down is the part that counts. Keep your wrist straight.' },
  hammerTurns: { id: 'hammerTurns', dose: '1 x 10 to 15 each way, light', name: 'Bat turns', why: 'Every pitch pulls your elbow open on the inside. These muscles help pull it closed.', how: 'Sit with your forearm on your leg and hold a bat near the middle. Turn it slowly palm down, then palm up. Palm down is the one that helps your elbow most. Hold closer to the handle to make it harder.' },
  // Fingers on purpose (RJ, Dec 30). Tightening the index or middle finger muscle held the inside of the elbow closer together than the ring finger did
  // (PMC7110663: 17 healthy men, not pitchers, one test and no training), so the squeeze uses the two fingers on top of the ball.
  wristCurls: { id: 'wristCurls', dose: '1 x 10 to 15, light', name: 'Fingertip curls', why: 'Builds the finger and forearm muscles that back up your elbow.', how: 'Forearm on your leg, palm up, a light dumbbell in your throwing hand. No dumbbell? Hold a bat in the middle. Let it roll down to your fingertips, close your hand, then curl your wrist up. 3 seconds down.' },
  // RJ, Jan 2: Trevor Bauer's short, as one step. The video shows the moves and the order; the words here only add what keeps it light after throwing.
  elbowBands: { id: 'elbowBands', dose: 'Follow the video, light band', name: 'J-band elbow set', why: 'Works the muscles around your elbow.', how: 'Have J-bands? You can do this instead of the curls, not both. Put the band on your throwing wrist and do the band moves with the video. Skip the hang block, your fingertip hold covers it. Use a light band and go slow both ways. Stop if your elbow hurts, and tell your coach.', band: true },
  // The short's third move needs a hang block. RJ, Jan 2: an easy swap without one. Same job, fingers holding a load with a straight arm, far less weight. Dose is Claude's draft.
  fingertipHold: { id: 'fingertipHold', dose: '1 x 15 seconds', name: 'Fingertip dumbbell hold', why: 'Your fingers touch the ball last. Their muscles help hold your elbow together.', how: 'Stand tall, throwing arm straight at your side. Hold a 20 lb dumbbell with the ends of your four fingers, no thumb. A kettlebell or the top loop of a loaded backpack works too. Keep your fingers bent. Set it down before it slips. When 15 seconds is easy, go up 5 lb.' },
  // Feet stay down on purpose: a full hang is his whole body weight on his fingertips, and finger growth plates are still open at this age.
  barHang: { id: 'barHang', dose: '1 x 15 seconds', name: 'Fingertip bar hang, feet on a box', why: 'Same job as the dumbbell hold. Pick one.', how: 'Do this instead of the dumbbell hold, not both. Stand on a box under a pull-up bar. Hook the ends of your fingers over the bar, arms straight, and bend your knees until your fingers take some of your weight. Keep your feet on the box the whole time. Stop if a finger or your shoulder hurts.' },
  sleeperStretch: { id: 'sleeperStretch', dose: '5 x 1 minute', name: 'Sleeper stretch', why: 'Throwing tightens the back of your shoulder. This has the best research on the list.', how: 'Lie on your throwing side, elbow in front of you and bent 90 degrees. Use your other hand to ease your forearm toward the floor. Gentle, never painful. If it pinches, pull your arm across your chest instead.' },
  rocker: { id: 'rocker', dose: "10 throws", name: 'Rocker throws', why: 'Teaches you to move your weight into the throw.', how: 'Feet apart facing your partner, rock your weight back and forward, then throw. Regular baseball, catch-play effort.', drill: true },
  pivotPickoff: { id: 'pivotPickoff', dose: '5 throws', name: 'Pivot pickoffs', why: 'Teaches your hips to start the throw, not your arm.', how: 'Back foot planted, chest facing away from your partner. Turn your hips and shoulders to him and throw. Feet stay put until the ball is gone. Regular baseball, catch-play effort.', drill: true },
  walkingWindup: { id: 'walkingWindup', dose: "10 throws", name: 'Walking windups', why: 'Teaches you to carry speed toward the plate.', how: 'Take a few walking steps into your delivery and throw. Regular baseball, catch-play effort.', drill: true },
  catchPlay: { id: 'catchPlay', dose: "About 10 minutes", name: 'Catch play into long toss', why: 'Gets your arm loose and ready to throw hard.', how: `Start easy and move back as your arm gets loose. Build up to the same effort as your bullpen. ${CHANGEUP_FINISH}` },
  // For a sore arm: legs and hips only.
  singleLegBridge: { id: 'singleLegBridge', dose: '2 x 6 each leg, 2-second hold', name: 'Single-leg bridge', why: 'Keeps your legs strong while your arm rests.', how: 'One foot flat, other knee pulled in. Drive through the heel, hips level, no arching. Feel it in the glute, not the low back.' },
  easyCardio: { id: 'easyCardio', dose: '10 minutes', name: 'Easy bike or brisk walk', why: 'Gets your blood moving with no stress on your arm.', how: 'You should be able to talk the whole time.' },
  medballRotation: { id: 'medballRotation', dose: '3 x 5 each side', name: 'Two-hand med ball throw into a wall', why: 'Trains your hips and trunk to turn fast.', how: 'Side-on to the wall, ball at your back hip, both hands on it. Turn your hips and throw it into the wall as fast as you can. Use the ball your strength coach gives you.' },
  bodySplitSquat: { id: 'bodySplitSquat', dose: '3 x 10 each leg', name: 'Body-weight split squat', why: 'Keeps your legs strong while your arm rests.', how: 'One foot forward, one back, hands on your hips. Lower until the back knee is just off the floor, then stand up tall.' },
  easyCatch: { id: 'easyCatch', dose: '20 to 25 throws', name: 'Easy catch play', why: 'Builds your arm a little every day and gives you time to work on control.', how: 'Easy effort the whole time. Only as far as you can throw without strain.' },
  // Full-effort throwing on a velocity day (RJ, Dec 30). Regular baseball only, one kind a day, and the bullpen after it is short and easy.
  maxLongToss: { id: 'maxLongToss', dose: '8 to 10 throws at your farthest', name: 'Long toss, as far as you can', why: 'Practices throwing with everything you have, without a mound.', how: 'Loosen up on an easy arc and move back until you reach your farthest. Throw 8 to 10 there with a crow hop, resting between throws. Then work back in on a line for 5 or 6 throws, the last few with your changeup grip. Regular baseball. Stop if it gets sore.' },
  // The lifts he tracks. Goals are in src/lib/lifts.ts.
  squat: { id: 'squat', dose: 'Heaviest clean set of 3 to 5', name: 'Squat', why: 'Leg strength. Your legs start every pitch.', how: 'Brace, sit down between your heels until your thighs are level, then stand tall. Use a rack and a spotter. New to it? Learn it with your strength coach first.' },
  hexBar: { id: 'hexBar', dose: 'Heaviest clean set of 3 to 5', name: 'Hex bar deadlift', why: 'Hip and back strength, for pushing off the mound.', how: 'Stand in the middle of the bar, chest up, back flat. Push the floor away and stand tall. Set it down under control.' },
  bench: { id: 'bench', dose: 'Heaviest clean set of 3 to 5', name: 'Bench press', why: 'Upper body strength. Squat and hex bar come first.', how: 'Shoulder blades pulled back, feet flat. Lower to your chest with your elbows about 45 degrees from your sides, then press. Always use a spotter. Stop if your shoulder hurts.' },
  // How to throw the bullpen he already has. Never adds a pitch.
  pen: { id: 'pen', dose: 'Your planned pitches', name: 'Bullpen', why: 'Practice pitching from the mound.', how: 'Throw to the glove at today\u2019s effort.' },
  penArm: { id: 'penArm', dose: 'Your planned pitches', name: 'Smooth and easy', why: 'Keeps your feel for the mound while your arm stays fresh.', how: 'Same easy effort on every pitch, no radar. Stop if it gets sorer as you throw.' },
  // Other ways to do a move, for when he has no gear or no room, or needs it easier. Claude's picks. Each does the same job as the move it stands in for.
  highKnees: { id: 'highKnees', dose: '2 minutes', name: 'Jog in place', why: 'Same job with no room to run.', how: 'Light on your feet, knees coming up, arms moving. Easy enough to talk.' },
  quickFeet: { id: 'quickFeet', dose: '2 x 10 seconds', name: 'Run in place, slow to fast', why: 'Same job with no room to sprint.', how: 'Start easy and get faster the whole 10 seconds. Stay on the balls of your feet, knees up. Finish at about 90%, never all-out. Rest between the two.' },
  bentITY: { id: 'bentITY', dose: '6 of each, empty hands', name: 'Bent-over I-T-Y\u2019s', why: 'Same muscles with no bands.', how: 'Push your hips back and lean over with a flat back, arms hanging. Raise both arms past your ears for the I, straight out for the T, and in between for the Y. Thumbs up. Slow on the way down, and do not shrug.' },
  wallPushReach: { id: 'wallPushReach', dose: '1 x 10, easy', name: 'Wall push-ups with a reach', why: 'Warms up your chest and shoulder blades with no bands.', how: 'Hands on a wall or fence at chest height, feet back. Bring your chest toward it, push away, then keep your elbows straight and reach a little farther so your upper back rounds.' },
  armCircles: { id: 'armCircles', dose: '10 each way', name: 'Arm circles', why: 'Gets your shoulder moving with no bands.', how: 'Arms straight out to your sides. Start with small circles and let them get bigger. Loose and easy, then go the other way.' },
  ballSqueeze: { id: 'ballSqueeze', dose: '5 x 5 seconds', name: 'Two-finger ball squeeze', why: 'Turns on your grip and forearm with no weights.', how: 'Hold a baseball like your fastball, two fingers on top and your thumb under it. Squeeze hard for 5 seconds, then let go. Just before you throw, so stop at 5.' },
  bandEr: { id: 'bandEr', dose: '1 x 10 to 15, light', name: 'Standing rotate out with a band', why: 'Same brakes, standing up, with a band.', how: 'Stand with your glove side toward the fence and the band in your throwing hand. Elbow tucked at your side and bent 90 degrees, thumb up. Turn your hand out, then take 3 seconds to come back. Your elbow never leaves your side.', band: true },
  bentYT: { id: 'bentYT', dose: '1 x 10 to 15 each, empty hands', name: 'Bent-over Y and T raises', why: 'Same muscles when there is nowhere to lie down.', how: 'Push your hips back and lean over with a flat back, arms hanging. Raise your arms into a Y, thumbs up, 3 seconds down. Then into a T. Do not swing or stand up as you lift.' },
  dumbbellTurns: { id: 'dumbbellTurns', dose: '1 x 10 to 15 each way, light', name: 'Dumbbell turns', why: 'Same muscles when you have no bat.', how: 'Sit with your forearm on your leg and hold a light dumbbell by one end, so the weight sticks out past your thumb. Turn it slowly palm down, then palm up.' },
  kneePushUpPlus: { id: 'kneePushUpPlus', dose: '1 x 10 to 15', name: 'Push-up plus on your knees', why: 'Same muscles, easier.', how: 'Knees on the floor, straight line from your knees to your head. Do a push-up. At the top, keep your elbows straight and push the floor away until your upper back rounds a little. Hold 1 second.' },
  twoLegBridge: { id: 'twoLegBridge', dose: '2 x 10, 2-second hold', name: 'Two-leg bridge', why: 'Same muscles, easier.', how: 'Both feet flat. Drive through your heels, hips level, no arching. Feel it in your glutes, not your low back.' },
};

/** Other ways to do a move, on any day it shows up. Nothing here is harder on the arm than the move itself. The choices that are only for a
 * normal arm stay on the plan as `alt`. */
export const OTHER_WAYS: Record<string, string[]> = {
  jog: ['highKnees'], buildUps: ['quickFeet'], bandITY: ['bentITY'], bandChestFly: ['wallPushReach'], forwardThrow: ['armCircles'], squeezeCarry: ['ballSqueeze'],
  sideLyingEr: ['bandEr'], proneYT: ['bentYT'], hammerTurns: ['dumbbellTurns'], pushUpPlus: ['kneePushUpPlus'], sleeperStretch: ['shoulderStretch'], singleLegBridge: ['twoLegBridge'],
};
/** Everything he can do in place of this move, the plan's own choice first. */
export const waysFor = (x: Exercise): string[] => [...(x.alt ? [x.alt] : []), ...(x.ways ?? OTHER_WAYS[x.id] ?? [])];


/** Ordinary throwing is one plain line: no video and no picture (RJ, Dec 31), unless a coach saves a video for it. */
export const PLAIN = new Set(['easyCatch', 'catchPlay', 'maxLongToss', 'pen', 'penArm']);

export const mobility = [EX.openBooks, EX.hip9090, EX.shoulderStretch, EX.balanceReach];
/** The four light J-band moves, in RJ's order. */
export const bandSeries = [EX.bandITY, EX.bandChestFly, EX.forwardThrow, EX.reverseThrow];
const ARM_PART = 'Get your arm ready';
/** Jog, then loosen up, then run. */
export const moveWarmup = [EX.jog, EX.swoops, EX.karaoke, EX.skaters, EX.hipTurns, EX.buildUps];
/** A tired arm, or one just back from being sore, skips the hard squeeze. */
export const lightWarmup = [...moveWarmup, ...bandSeries.map((x) => ({ ...x, part: ARM_PART }))];
/** The whole warm-up, before every throwing day. Only a normal arm gets the ball option. */
export const armWarmup = [...lightWarmup.map((x) => (x.id === 'reverseThrow' ? { ...x, alt: 'reverseThrowBall' } : x)), EX.squeezeCarry];
export const WARMUP: Block = { title: 'Warm up', note: 'About 12 minutes. Light bands, one set. You should feel warm, not tired.', items: armWarmup };
/** The stretch alone: a tired arm, one just back from being sore, and after a start. */
export const AFTER: Block = { title: 'After you throw', note: 'About 5 minutes.', items: [EX.sleeperStretch] };
/** The arm moves. One light set of each on every throwing day (RJ, Jan 1: easy to do every day), so the week adds up to the same six sets a move
 * the old Monday and Thursday sets gave, without a hard session around a bullpen. Doses are Claude's draft. */
export const armStrength: Exercise[] = [EX.sideLyingEr, EX.proneYT, EX.hammerTurns];
/** The rest of the routine, never on a sore arm: the muscles that start the arm, the elbow's brake, and the fingers. */
export const elbowSet: Exercise[] = [EX.pushUpPlus, { ...EX.turnOverCurls, alt: 'elbowBands' }, { ...EX.fingertipHold, alt: 'barHang' }];
/** The whole routine, the same every day he throws and after he pitches. */
export const AFTER_DAILY: Block = { title: AFTER.title, note: 'About 13 minutes, the same every day. One light set of each, then stretch. Stop well before you get tired.', items: [...armStrength, ...elbowSet, EX.sleeperStretch] };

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

const REST: Block = { title: 'Loosen up', note: 'About 6 minutes. No bands.', items: mobility };
export const CATCH: Block = { title: 'Throw', note: 'About 10 minutes, easy.', items: [EX.easyCatch] };
/** Wednesday and Saturday: one front leg drill, last thing before he throws. */
export const HARD_WARMUP: Block = { ...WARMUP, note: WARMUP.note!.replace('12', '13'), items: [...armWarmup, EX.firmFrontLeg] };
export const LIGHT_WARMUP: Block = { ...WARMUP, note: 'About 11 minutes. Lightest band today.', items: lightWarmup };
const TIRED: Plan = { headline: 'Easy catch today.', say: ['No bullpen and no hard throws unless your coach says otherwise.', tellCoach], blocks: [LIGHT_WARMUP, CATCH, AFTER] };
const SORE: Plan = { headline: 'No hard throwing today.', say: ['Tell your coach before practice. Your coach decides whether you play light catch.', soreTwice], blocks: [REST] };
const OFF: Plan = { headline: 'Day off. No throwing.', say: [], blocks: [] };

/** The whole program: warm up, throw, after you throw. Six days a week, nothing on Sunday. */
export const PLANS_BY_FEEL: Record<Exclude<Feel, 'pain'>, Record<DayKind, Plan>> = {
  good: {
    throw: { headline: 'Hard throwing day.', say: [], blocks: [HARD_WARMUP, { title: 'Throw', note: 'Throw what your coach planned for today.', items: [EX.catchPlay, EX.pen] }, AFTER_DAILY] },
    lift: { headline: 'Catch day.', say: [], blocks: [WARMUP, CATCH, AFTER_DAILY] },
    off: OFF,
  },
  tired: { throw: TIRED, lift: TIRED, off: OFF },
  sore: { throw: SORE, lift: SORE, off: { ...OFF, headline: 'Day off. Rest the arm.', say: [soreTwice] } },
};
/** The day before hard throwing, and any other easy day. */
export const EASY_DAY: Plan = { headline: 'Catch day.', say: [], blocks: [WARMUP, CATCH, AFTER_DAILY] };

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
