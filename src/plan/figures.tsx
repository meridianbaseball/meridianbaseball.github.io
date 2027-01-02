// A moving figure for every arm care exercise: two key positions drawn as a simple body, looping between them.
// Built into the app (no outside video, no ads, works offline). Throwing arm in maize.
// When a coach films a short clip of an exercise, put it at public/clips/<exercise id>.mp4 and list the id in CLIPS:
// the clip then shows in place of the drawing.

/** Exercise ids that have a coach-filmed clip at public/clips/<id>.mp4. */
export const CLIPS: string[] = [];

type P = [number, number];
/** Head, neck, left shoulder, right shoulder, left elbow, left hand, right elbow, right hand, pelvis, left knee, left foot, right knee, right foot. Right arm = throwing arm. */
interface Pose { H: P; N: P; Ls: P; Rs: P; Le: P; Lh: P; Re: P; Rh: P; Pv: P; Lk: P; Lf: P; Rk: P; Rf: P }
type Prop = 'medball' | 'wall' | 'roller' | 'dbR' | 'dbBoth' | 'ball' | 'bench' | 'table' | 'hammer' | 'bar';
interface Fig { a: Pose; b: Pose; band?: P; bandBoth?: boolean; props?: Prop[]; label: string; dur?: number }

const side: Pose = { H: [60, 20], N: [60, 31], Ls: [60, 33], Rs: [60, 33], Le: [60, 50], Lh: [62, 64], Re: [61, 50], Rh: [63, 64], Pv: [60, 64], Lk: [60, 85], Lf: [60, 107], Rk: [61, 85], Rf: [61, 107] };
const front: Pose = { H: [60, 20], N: [60, 31], Ls: [50, 34], Rs: [70, 34], Le: [46, 50], Lh: [45, 64], Re: [74, 50], Rh: [75, 64], Pv: [60, 64], Lk: [54, 86], Lf: [53, 107], Rk: [66, 86], Rf: [67, 107] };
const p = (base: Pose, o: Partial<Pose>): Pose => ({ ...base, ...o });
const sideLying: Pose = { H: [20, 88], N: [31, 90], Ls: [32, 90], Rs: [32, 89], Le: [44, 93], Lh: [56, 94], Re: [44, 86], Rh: [56, 88], Pv: [70, 92], Lk: [86, 82], Lf: [98, 97], Rk: [86, 80], Rf: [98, 95] };
const prone: Pose = { H: [100, 63], N: [90, 66], Ls: [88, 67], Rs: [88, 66], Le: [87, 80], Lh: [87, 94], Re: [89, 80], Rh: [89, 94], Pv: [52, 68], Lk: [32, 69], Lf: [12, 70], Rk: [32, 68], Rf: [12, 69] };
const lunge = { Pv: [58, 70] as P, Rk: [76, 86] as P, Rf: [82, 107] as P, Lk: [46, 96] as P, Lf: [32, 106] as P };
const throwA = p(side, { H: [56, 22], N: [57, 33], Ls: [58, 35], Rs: [56, 35], Le: [72, 38], Lh: [84, 34], Re: [44, 34], Rh: [38, 20], Lk: [78, 88], Lf: [88, 107], Rk: [50, 90], Rf: [40, 107], Pv: [60, 66] });
const throwB = p(side, { H: [76, 30], N: [70, 39], Ls: [70, 40], Rs: [70, 40], Le: [62, 52], Lh: [56, 60], Re: [80, 52], Rh: [80, 70], Pv: [62, 68], Lk: [78, 88], Lf: [88, 107], Rk: [52, 86], Rf: [44, 100] });

export const FIGURES: Record<string, Fig> = {
  jog: { label: 'Easy jog', a: p(side, { Re: [54, 48], Rh: [50, 60], Le: [66, 48], Lh: [72, 58], Lk: [66, 86], Lf: [72, 107], Rk: [56, 86], Rf: [48, 107] }), b: p(side, { Re: [66, 48], Rh: [72, 58], Le: [54, 48], Lh: [50, 60], Lk: [56, 86], Lf: [48, 107], Rk: [66, 86], Rf: [72, 107] }) },
  buildUps: { label: 'Start easy, finish fast', a: p(side, { Re: [54, 48], Rh: [50, 60], Le: [66, 48], Lh: [72, 58], Lk: [66, 86], Lf: [72, 107], Rk: [56, 86], Rf: [48, 107] }), b: p(side, { Re: [66, 48], Rh: [72, 58], Le: [54, 48], Lh: [50, 60], Lk: [56, 86], Lf: [48, 107], Rk: [66, 86], Rf: [72, 107] }) },
  swoops: { label: 'Heel out, toes up, swoop your hands past your toes', a: p(side, { Lk: [70, 85], Lf: [80, 105] }), b: p(side, { H: [84, 50], N: [78, 58], Ls: [77, 60], Rs: [77, 60], Le: [82, 76], Lh: [88, 94], Re: [83, 76], Rh: [90, 93], Pv: [54, 66], Lk: [68, 86], Lf: [82, 105], Rk: [58, 88], Rf: [52, 107] }) },
  karaoke: { label: 'Move sideways, cross one leg in front, then behind', a: p(front, { Le: [34, 38], Lh: [20, 36], Re: [86, 38], Rh: [100, 36], Lk: [50, 86], Lf: [42, 107], Rk: [70, 86], Rf: [78, 107] }), b: p(front, { Le: [34, 38], Lh: [20, 36], Re: [86, 38], Rh: [100, 36], Lk: [66, 84], Lf: [76, 105], Rk: [58, 86], Rf: [54, 107] }) },
  skaters: { label: 'Push off one leg, land soft on the other', a: p(front, { H: [36, 28], N: [38, 39], Ls: [29, 42], Rs: [47, 42], Le: [26, 58], Lh: [38, 66], Re: [58, 54], Rh: [68, 62], Pv: [38, 70], Lk: [32, 88], Lf: [34, 107], Rk: [54, 86], Rf: [64, 98] }), b: p(front, { H: [84, 28], N: [82, 39], Ls: [73, 42], Rs: [91, 42], Le: [62, 54], Lh: [52, 62], Re: [94, 58], Rh: [82, 66], Pv: [82, 70], Lk: [66, 86], Lf: [56, 98], Rk: [88, 88], Rf: [86, 107] }) },
  hipTurns: { label: 'Seated, knees at 90, turn your chest and open up', dur: 3,
    a: { H: [46, 56], N: [50, 66], Ls: [47, 68], Rs: [53, 68], Le: [38, 80], Lh: [30, 92], Re: [42, 80], Rh: [34, 90], Pv: [60, 96], Lk: [38, 90], Lf: [40, 106], Rk: [80, 100], Rf: [92, 92] },
    b: { H: [64, 50], N: [62, 61], Ls: [56, 63], Rs: [68, 63], Le: [50, 78], Lh: [46, 96], Re: [84, 56], Rh: [98, 46], Pv: [60, 96], Lk: [38, 90], Lf: [40, 106], Rk: [80, 100], Rf: [92, 92] } },
  firmFrontLeg: { label: 'Stride, land bent, firm up the front leg and throw with both hands', props: ['medball'], dur: 1.8,
    a: p(side, { H: [54, 26], N: [55, 37], Ls: [55, 39], Rs: [55, 39], Le: [50, 22], Lh: [44, 10], Re: [51, 22], Rh: [45, 10], Pv: [58, 70], Lk: [80, 84], Lf: [84, 107], Rk: [46, 90], Rf: [34, 105] }),
    b: p(side, { H: [84, 34], N: [78, 42], Ls: [77, 44], Rs: [77, 44], Le: [92, 44], Lh: [106, 46], Re: [93, 44], Rh: [107, 46], Pv: [66, 66], Lk: [76, 86], Lf: [84, 107], Rk: [54, 86], Rf: [42, 102] }) },
  openBooks: { label: 'Lie on your side, open the top arm back', a: sideLying, b: p(sideLying, { Re: [28, 74], Rh: [16, 72] }) },
  hip9090: {
    label: 'Seated, both knees at 90, rotate side to side',
    a: { H: [60, 50], N: [60, 61], Ls: [60, 63], Rs: [60, 63], Le: [50, 78], Lh: [46, 96], Re: [70, 78], Rh: [74, 96], Pv: [60, 96], Lk: [38, 90], Lf: [40, 106], Rk: [80, 100], Rf: [92, 92] },
    b: { H: [60, 50], N: [60, 61], Ls: [60, 63], Rs: [60, 63], Le: [50, 78], Lh: [46, 96], Re: [70, 78], Rh: [74, 96], Pv: [60, 96], Lk: [40, 100], Lf: [28, 92], Rk: [82, 90], Rf: [80, 106] },
  },
  shoulderStretch: { label: 'Pull the throwing arm across your chest', a: p(front, { Re: [62, 42], Rh: [46, 38], Le: [46, 52], Lh: [58, 43] }), b: p(front, { Re: [56, 40], Rh: [38, 36], Le: [44, 50], Lh: [53, 40] }) },
  balanceReach: { label: 'Balance on one leg, reach with the other foot', a: p(side, { Rk: [72, 82], Rf: [90, 100], Le: [50, 42], Lh: [40, 46], Re: [70, 42], Rh: [80, 46] }), b: p(side, { H: [68, 24], N: [64, 34], Ls: [64, 36], Rs: [64, 36], Rk: [50, 82], Rf: [30, 96], Le: [54, 44], Lh: [44, 48], Re: [74, 44], Rh: [84, 48] }) },
  bandFwdExt: { label: 'Elbows up, straighten the forearms forward', band: [6, 30], bandBoth: true, a: p(side, { ...lunge, Le: [64, 14], Lh: [52, 20], Re: [65, 14], Rh: [53, 20] }), b: p(side, { ...lunge, Le: [64, 14], Lh: [82, 8], Re: [65, 14], Rh: [83, 8] }) },
  bandSideExt: { label: 'Reach up and out from your back hip', band: [8, 96], a: p(front, { Re: [72, 50], Rh: [66, 62] }), b: p(front, { Re: [82, 22], Rh: [94, 8] }) },
  bandFlies: { label: 'Bring the hands together, then pull them apart', a: p(front, { Le: [36, 38], Lh: [22, 40], Re: [84, 38], Rh: [98, 40] }), b: p(front, { Le: [48, 42], Lh: [57, 44], Re: [72, 42], Rh: [63, 44] }), band: [60, 6], bandBoth: true },
  bandIrEr: { label: 'Elbow pinned to your side, turn the arm out and in', band: [112, 52], a: p(front, { Re: [74, 50], Rh: [90, 48] }), b: p(front, { Re: [74, 50], Rh: [62, 54] }) },
  bandElevated: { label: 'Elbow up at shoulder height, rotate up and down', band: [112, 30], a: p(front, { Re: [86, 34], Rh: [86, 16] }), b: p(front, { Re: [86, 34], Rh: [88, 52] }) },
  bandThrows: { label: 'Slow arm circles in your throwing motion', band: [6, 60], a: p(side, { Re: [50, 36], Rh: [42, 22] }), b: p(side, { Re: [72, 30], Rh: [84, 42] }) },
  pushUpPlus: {
    label: 'Push all the way through at the top',
    a: { H: [98, 68], N: [88, 71], Ls: [88, 71], Rs: [88, 70], Le: [88, 84], Lh: [88, 98], Re: [89, 84], Rh: [89, 98], Pv: [52, 78], Lk: [34, 86], Lf: [14, 96], Rk: [34, 85], Rf: [14, 95] },
    b: { H: [98, 74], N: [88, 77], Ls: [88, 78], Rs: [88, 77], Le: [80, 88], Lh: [88, 98], Re: [81, 88], Rh: [89, 98], Pv: [52, 82], Lk: [34, 88], Lf: [14, 96], Rk: [34, 87], Rf: [14, 95] },
  },
  catchPlay: { label: 'Catch play: smooth and easy', props: ['ball'], a: throwA, b: throwB },
  easyCatch: { label: 'Easy catch play', props: ['ball'], a: throwA, b: throwB },
  rocker: { label: 'Rock back, rock forward, throw', props: ['ball'], a: p(throwA, { H: [52, 22], N: [53, 33], Pv: [56, 66] }), b: throwB },
  walkingWindup: { label: 'Walk into your delivery and throw', props: ['ball'], a: p(side, { Lk: [72, 72], Lf: [66, 90], Re: [62, 46], Rh: [66, 56], Le: [60, 46], Lh: [64, 56] }), b: throwB },
  sideLyingEr: { label: 'Elbow tucked, lift the weight', props: ['dbR'], a: p(sideLying, { Re: [50, 84], Rh: [60, 90] }), b: p(sideLying, { Re: [50, 84], Rh: [52, 70] }) },
  proneYT: { label: 'Face down, raise the arms into a Y, then a T', props: ['dbBoth', 'bench'], a: prone, b: p(prone, { Le: [100, 60], Lh: [112, 52], Re: [101, 59], Rh: [113, 51] }) },
  squeezeCarry: { label: 'Squeeze the weight hard and walk tall', props: ['dbR'], a: p(side, { Re: [61, 50], Rh: [62, 66], Lk: [66, 86], Lf: [70, 107], Rk: [56, 86], Rf: [50, 107] }), b: p(side, { Re: [61, 50], Rh: [62, 66], Lk: [56, 86], Lf: [50, 107], Rk: [66, 86], Rf: [70, 107] }) },
  bandRow: { label: 'Pull the elbows back, squeeze the shoulder blades', band: [112, 50], bandBoth: true, a: p(side, { Re: [76, 48], Rh: [92, 50], Le: [75, 48], Lh: [91, 50] }), b: p(side, { Re: [50, 48], Rh: [66, 50], Le: [49, 48], Lh: [65, 50] }) },
  easyCardio: { label: 'Easy bike or brisk walk', a: p(side, { Re: [54, 48], Rh: [50, 60], Le: [66, 48], Lh: [72, 58], Lk: [66, 86], Lf: [72, 107], Rk: [56, 86], Rf: [48, 107] }), b: p(side, { Re: [66, 48], Rh: [72, 58], Le: [54, 48], Lh: [50, 60], Lk: [56, 86], Lf: [48, 107], Rk: [66, 86], Rf: [72, 107] }) },
  sprints: { label: 'Run fast, walk back', a: p(side, { Re: [54, 48], Rh: [50, 60], Le: [66, 48], Lh: [72, 58], Lk: [66, 86], Lf: [72, 107], Rk: [56, 86], Rf: [48, 107] }), b: p(side, { Re: [66, 48], Rh: [72, 58], Le: [54, 48], Lh: [50, 60], Lk: [56, 86], Lf: [48, 107], Rk: [66, 86], Rf: [72, 107] }) },
  intervals: { label: 'Hard run or bike, then easy', a: p(side, { Re: [54, 48], Rh: [50, 60], Le: [66, 48], Lh: [72, 58], Lk: [66, 86], Lf: [72, 107], Rk: [56, 86], Rf: [48, 107] }), b: p(side, { Re: [66, 48], Rh: [72, 58], Le: [54, 48], Lh: [50, 60], Lk: [56, 86], Lf: [48, 107], Rk: [66, 86], Rf: [72, 107] }) },
  foamRoll: { label: 'Roll slowly over the muscle, never the joint', props: ['roller'], a: { ...sideLying, Pv: [66, 92], Lk: [82, 84], Rk: [82, 82] }, b: { ...sideLying, H: [28, 88], N: [39, 90], Ls: [40, 90], Rs: [40, 89], Le: [50, 93], Lh: [62, 94], Re: [50, 86], Rh: [62, 88], Pv: [74, 92], Lk: [88, 84], Rk: [88, 82] } },
  // Recovery day mat flow
  rollDown: { label: 'Roll down one bone at a time, then roll back up', dur: 3.2,
    a: side,
    b: p(side, { H: [70, 70], N: [68, 60], Ls: [67, 58], Rs: [67, 58], Le: [70, 74], Lh: [72, 88], Re: [71, 74], Rh: [73, 88], Pv: [60, 64], Lk: [62, 85], Rk: [63, 85] }) },
  deadBug: { label: 'Low back flat, lower the opposite arm and leg', dur: 2.8,
    a: { H: [24, 96], N: [34, 99], Ls: [35, 99], Rs: [35, 98], Le: [36, 86], Lh: [37, 74], Re: [37, 86], Rh: [38, 74], Pv: [66, 100], Lk: [66, 80], Lf: [84, 80], Rk: [67, 80], Rf: [85, 80] },
    b: { H: [24, 96], N: [34, 99], Ls: [35, 99], Rs: [35, 98], Le: [36, 86], Lh: [37, 74], Re: [24, 88], Rh: [12, 90], Pv: [66, 100], Lk: [84, 96], Lf: [104, 98], Rk: [67, 80], Rf: [85, 80] } },
  singleLegBridge: { label: 'One foot down, drive through the heel, lift the hips', dur: 2.6,
    a: { H: [20, 100], N: [30, 100], Ls: [31, 100], Rs: [31, 99], Le: [44, 104], Lh: [56, 104], Re: [44, 103], Rh: [56, 103], Pv: [60, 102], Lk: [78, 84], Lf: [88, 106], Rk: [62, 78], Rf: [72, 70] },
    b: { H: [20, 100], N: [30, 98], Ls: [31, 98], Rs: [31, 97], Le: [44, 104], Lh: [56, 104], Re: [44, 103], Rh: [56, 103], Pv: [60, 84], Lk: [78, 80], Lf: [88, 106], Rk: [66, 64], Rf: [76, 58] } },
  sideLyingLegLift: { label: 'On your side, lift the top leg, heel leading', dur: 2.4,
    a: { ...sideLying, Lk: [86, 92], Lf: [104, 96], Rk: [86, 90], Rf: [104, 94] },
    b: { ...sideLying, Lk: [86, 92], Lf: [104, 96], Rk: [86, 80], Rf: [102, 70] } },
  sidePlank: { label: 'On one elbow, straight line from head to feet', dur: 3,
    a: { H: [24, 70], N: [32, 78], Ls: [32, 80], Rs: [33, 79], Le: [30, 96], Lh: [42, 104], Re: [40, 70], Rh: [48, 62], Pv: [64, 98], Lk: [84, 102], Lf: [104, 106], Rk: [84, 101], Rf: [104, 105] },
    b: { H: [24, 68], N: [32, 76], Ls: [32, 78], Rs: [33, 77], Le: [30, 96], Lh: [42, 104], Re: [40, 68], Rh: [48, 60], Pv: [64, 88], Lk: [84, 97], Lf: [104, 106], Rk: [84, 96], Rf: [104, 105] } },
  birdDog: { label: 'Hands and knees, reach the opposite arm and leg long', dur: 3,
    a: { H: [92, 62], N: [82, 66], Ls: [80, 68], Rs: [80, 67], Le: [80, 82], Lh: [80, 96], Re: [81, 82], Rh: [81, 96], Pv: [44, 70], Lk: [44, 96], Lf: [24, 98], Rk: [45, 96], Rf: [25, 98] },
    b: { H: [92, 62], N: [82, 66], Ls: [80, 68], Rs: [80, 67], Le: [80, 82], Lh: [80, 96], Re: [96, 66], Rh: [112, 64], Pv: [44, 70], Lk: [26, 72], Lf: [8, 74], Rk: [45, 96], Rf: [25, 98] } },
  threadNeedle: { label: 'Reach under your body, then open the arm to the ceiling', dur: 3,
    a: { H: [88, 74], N: [80, 72], Ls: [80, 72], Rs: [80, 72], Le: [80, 86], Lh: [80, 98], Re: [74, 90], Rh: [64, 98], Pv: [44, 70], Lk: [44, 96], Lf: [24, 98], Rk: [45, 96], Rf: [25, 98] },
    b: { H: [90, 60], N: [82, 66], Ls: [80, 68], Rs: [82, 64], Le: [80, 82], Lh: [80, 96], Re: [86, 46], Rh: [90, 28], Pv: [44, 70], Lk: [44, 96], Lf: [24, 98], Rk: [45, 96], Rf: [25, 98] } },
  // Test day
  medballRotation: { label: 'Side-on to the wall, swing the ball from the back hip into the wall', props: ['medball', 'wall'], dur: 1.6,
    a: p(front, { H: [62, 22], N: [61, 33], Ls: [52, 35], Rs: [70, 35], Le: [66, 52], Lh: [80, 66], Re: [78, 50], Rh: [82, 66], Pv: [60, 66], Lk: [50, 86], Lf: [44, 107], Rk: [70, 84], Rf: [76, 107] }),
    b: p(front, { H: [54, 22], N: [55, 33], Ls: [46, 35], Rs: [64, 35], Le: [36, 44], Lh: [22, 48], Re: [40, 46], Rh: [22, 48], Pv: [58, 66], Lk: [48, 86], Lf: [44, 107], Rk: [66, 88], Rf: [76, 105] }) },
  broadJump: { label: 'Swing the arms, jump forward off two feet, stick the landing', dur: 1.8,
    a: { H: [34, 50], N: [36, 60], Ls: [36, 62], Rs: [36, 62], Le: [28, 76], Lh: [18, 84], Re: [29, 76], Rh: [19, 84], Pv: [28, 84], Lk: [42, 94], Lf: [30, 107], Rk: [43, 94], Rf: [31, 107] },
    b: { H: [96, 44], N: [94, 55], Ls: [94, 57], Rs: [94, 57], Le: [104, 66], Lh: [112, 60], Re: [105, 66], Rh: [113, 60], Pv: [84, 80], Lk: [98, 92], Lf: [88, 107], Rk: [99, 92], Rf: [89, 107] } },
  stridePush: { label: 'Stride like your delivery and push the ball with both hands, flat ground', props: ['medball'], dur: 1.8,
    a: p(side, { H: [54, 22], N: [55, 33], Ls: [56, 35], Rs: [55, 35], Le: [44, 50], Lh: [40, 62], Re: [45, 50], Rh: [41, 62], Pv: [58, 64], Lk: [66, 80], Lf: [62, 96], Rk: [56, 86], Rf: [54, 107] }),
    b: p(side, { H: [74, 30], N: [70, 39], Ls: [70, 41], Rs: [70, 41], Le: [84, 40], Lh: [98, 36], Re: [85, 40], Rh: [99, 36], Pv: [62, 68], Lk: [80, 88], Lf: [88, 107], Rk: [52, 86], Rf: [42, 104] }) },
  lowerCore: { label: 'Lower body and core', a: p(side, { Re: [68, 42], Rh: [80, 40], Le: [66, 42], Lh: [78, 40] }), b: p(side, { H: [66, 40], N: [64, 50], Ls: [64, 52], Rs: [64, 52], Pv: [48, 80], Lk: [70, 84], Lf: [62, 107], Rk: [71, 84], Rf: [63, 107], Re: [76, 56], Rh: [90, 54], Le: [75, 56], Lh: [89, 54] }) },
};
FIGURES.lifts = { ...FIGURES.lowerCore, label: 'Strength lifts' };
for (const [id, label] of [['trapBar', 'Trap bar deadlift'], ['hexBar', 'Hex bar deadlift'], ['squat', 'Squat'], ['splitSquat', 'Split squat']]) FIGURES[id] = { ...FIGURES.lowerCore, label };
FIGURES.chinUps = { label: 'Chin-up', props: ['bar'], dur: 2.8,
  a: { H: [60, 30], N: [60, 40], Ls: [52, 42], Rs: [68, 42], Le: [49, 24], Lh: [50, 7], Re: [71, 24], Rh: [70, 7], Pv: [60, 70], Lk: [57, 86], Lf: [57, 102], Rk: [63, 86], Rf: [63, 102] },
  b: { H: [60, 10], N: [60, 20], Ls: [52, 22], Rs: [68, 22], Le: [43, 18], Lh: [50, 7], Re: [77, 18], Rh: [70, 7], Pv: [60, 50], Lk: [57, 66], Lf: [57, 82], Rk: [63, 66], Rf: [63, 82] } };
FIGURES.bench = { label: 'On your back, lower to the chest and press', props: ['bench', 'dbBoth'],
  a: { H: [28, 66], N: [40, 68], Ls: [44, 68], Rs: [45, 68], Le: [40, 74], Lh: [46, 60], Re: [41, 74], Rh: [47, 60], Pv: [76, 68], Lk: [94, 76], Lf: [94, 107], Rk: [95, 76], Rf: [95, 107] },
  b: { H: [28, 66], N: [40, 68], Ls: [44, 68], Rs: [45, 68], Le: [45, 52], Lh: [46, 34], Re: [46, 52], Rh: [47, 34], Pv: [76, 68], Lk: [94, 76], Lf: [94, 107], Rk: [95, 76], Rf: [95, 107] } };
FIGURES.core = { ...FIGURES.sidePlank, label: 'Side plank' };
for (const [id, from, label] of [
  ['bodySplitSquat', 'splitSquat', 'Body-weight split squat'], 
  ['oneEye', 'easyCatch', 'One eye closed, easy throw'], ['mixedGrips', 'easyCatch', 'A new pitch every throw'], ['landStrong', 'walkingWindup', 'Land on a firm front leg'],
  ['maxLongToss', 'walkingWindup', 'Crow hop and throw it far'], ['pen', 'catchPlay', 'Bullpen'], ['penArm', 'catchPlay', 'Bullpen'],
]) FIGURES[id] = { ...FIGURES[from], label };
Object.assign(FIGURES, {
  singleLegRdl: { label: 'Stand on one leg, push the hips back, stand tall', props: ['dbR'], a: side, b: p(side, { H: [88, 50], N: [78, 53], Ls: [77, 54], Rs: [77, 54], Le: [77, 70], Lh: [76, 84], Re: [78, 70], Rh: [78, 86], Pv: [52, 60], Lk: [60, 84], Lf: [60, 107], Rk: [32, 62], Rf: [12, 64] }) },
  oneArmRow: { label: 'Flat back, pull the weight to your hip', props: ['dbR', 'bench'], a: { H: [98, 42], N: [88, 46], Ls: [86, 48], Rs: [86, 48], Le: [87, 60], Lh: [88, 72], Re: [82, 66], Rh: [80, 84], Pv: [46, 50], Lk: [44, 72], Lf: [26, 72], Rk: [42, 80], Rf: [40, 107] }, b: { H: [98, 42], N: [88, 46], Ls: [86, 48], Rs: [86, 48], Le: [87, 60], Lh: [88, 72], Re: [62, 42], Rh: [62, 60], Pv: [46, 50], Lk: [44, 72], Lf: [26, 72], Rk: [42, 80], Rf: [40, 107] } },
  cableChop: { label: 'One knee down, pull from high to low across your body', band: [112, 6], bandBoth: true, a: { H: [60, 34], N: [60, 45], Ls: [51, 48], Rs: [69, 48], Le: [72, 38], Lh: [88, 28], Re: [82, 40], Rh: [90, 28], Pv: [60, 76], Lk: [44, 80], Lf: [44, 107], Rk: [68, 104], Rf: [88, 106] }, b: { H: [58, 34], N: [59, 45], Ls: [51, 48], Rs: [68, 48], Le: [40, 58], Lh: [32, 74], Re: [54, 62], Rh: [34, 74], Pv: [60, 76], Lk: [44, 80], Lf: [44, 107], Rk: [68, 104], Rf: [88, 106] } },
} satisfies Record<string, Fig>);
Object.assign(FIGURES, {
  bandITY: { label: 'Arms straight, raise into an I, a T and a Y', a: p(front, { Le: [42, 50], Lh: [38, 64], Re: [78, 50], Rh: [82, 64] }), b: p(front, { Le: [44, 26], Lh: [34, 8], Re: [76, 26], Rh: [86, 8] }), band: [60, 60], bandBoth: true },
  reverseThrow: { label: 'From your follow-through, back up to your throwing position', band: [116, 70], a: p(side, { ...lunge, H: [68, 28], N: [65, 38], Ls: [65, 40], Rs: [65, 40], Re: [78, 52], Rh: [84, 68] }), b: p(side, { Re: [48, 34], Rh: [44, 17] }) },
  forwardThrow: { label: 'Slow throwing motion to your follow-through', band: [4, 34], a: p(side, { Re: [48, 34], Rh: [44, 17] }), b: p(side, { ...lunge, H: [68, 28], N: [65, 38], Ls: [65, 40], Rs: [65, 40], Re: [78, 48], Rh: [86, 62] }) },
  pivotPickoff: { label: 'Back to your partner, turn and throw', props: ['ball'], dur: 1.8, a: p(front, { Re: [84, 34], Rh: [84, 18], Le: [40, 40], Lh: [30, 34], Lk: [48, 86], Lf: [42, 107], Rk: [72, 86], Rf: [78, 107] }), b: p(throwB, { Lk: [70, 88], Lf: [80, 107], Rk: [50, 88], Rf: [42, 107] }) },
  hammerTurns: { label: 'Turn the bat palm down, then palm up', props: ['hammer', 'table'], a: p(side, { Re: [66, 62], Rh: [86, 62] }), b: p(side, { Re: [66, 62], Rh: [86, 62] }) },
  turnOverCurls: { label: 'Curl up palms up, turn them down, lower slowly', props: ['dbR'], dur: 3, a: p(side, { Re: [62, 54], Rh: [66, 72] }), b: p(side, { Re: [62, 54], Rh: [76, 38] }) },
  wristCurls: { label: 'Roll the weight to your fingertips, close your hand, curl up', props: ['dbR', 'table'], a: p(side, { Re: [66, 62], Rh: [86, 66] }), b: p(side, { Re: [66, 62], Rh: [85, 54] }) },
  elbowBands: { label: 'Arm out in front at shoulder height, straighten your elbow against the band, then back slowly', band: [116, 34], a: p(side, { Re: [76, 38], Rh: [72, 26] }), b: p(side, { Re: [76, 34], Rh: [92, 34] }) },
  fingertipHold: { label: 'Arm straight at your side, hang the weight from your fingertips', props: ['dbR'], a: p(side, { Re: [61, 50], Rh: [62, 66] }), b: p(side, { Re: [61, 50], Rh: [62, 67] }) },
  barHang: { label: 'Fingertips over the bar, feet on a box, bend your knees to load your fingers', props: ['bar'], a: p(front, { Le: [48, 20], Lh: [48, 6], Re: [72, 20], Rh: [72, 6] }), b: p(front, { Le: [48, 22], Lh: [48, 6], Re: [72, 22], Rh: [72, 6] }) },
  sleeperStretch: { label: 'Lie on your throwing side, ease the forearm toward the floor', a: p(sideLying, { Re: [40, 74], Rh: [52, 66], Le: [44, 82], Lh: [52, 68] }), b: p(sideLying, { Re: [40, 74], Rh: [56, 82], Le: [46, 74], Lh: [56, 80] }) },
} satisfies Record<string, Fig>);
FIGURES.firmFrontLeg = { ...FIGURES.stridePush, label: 'Side-on, stride, firm up the front leg and turn the ball into the wall with both hands' };
FIGURES.bandChestFly = { ...FIGURES.bandFlies, label: 'Bring both hands together in front, then back slowly' };
FIGURES.reverseThrowBall = { ...FIGURES.reverseThrow, band: undefined, props: ['ball'], label: 'Toss the ball behind you, thumb up' };
if (FIGURES.pushUpPlus) FIGURES.pushUps = { ...FIGURES.pushUpPlus, label: 'Push-ups' };

const SEGS: Array<[keyof Pose, keyof Pose, boolean]> = [
  ['N', 'Pv', false], ['N', 'Ls', false], ['N', 'Rs', false],
  ['Ls', 'Le', false], ['Le', 'Lh', false], ['Pv', 'Lk', false], ['Lk', 'Lf', false], ['Pv', 'Rk', false], ['Rk', 'Rf', false],
  ['Rs', 'Re', true], ['Re', 'Rh', true],
];

function Anim({ attr, a, b, dur }: { attr: string; a: number; b: number; dur: number }) {
  if (a === b) return null;
  return <animate attributeName={attr} values={`${a};${b};${a}`} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" keyTimes="0;0.5;1" />;
}

function Line({ a1, a2, b1, b2, dur, cls }: { a1: P; a2: P; b1: P; b2: P; dur: number; cls: string }) {
  return (
    <line x1={a1[0]} y1={a1[1]} x2={a2[0]} y2={a2[1]} className={cls}>
      <Anim attr="x1" a={a1[0]} b={b1[0]} dur={dur} /><Anim attr="y1" a={a1[1]} b={b1[1]} dur={dur} />
      <Anim attr="x2" a={a2[0]} b={b2[0]} dur={dur} /><Anim attr="y2" a={a2[1]} b={b2[1]} dur={dur} />
    </line>
  );
}

function Dot({ a, b, r, dur, cls }: { a: P; b: P; r: number; dur: number; cls: string }) {
  return (
    <circle cx={a[0]} cy={a[1]} r={r} className={cls}>
      <Anim attr="cx" a={a[0]} b={b[0]} dur={dur} /><Anim attr="cy" a={a[1]} b={b[1]} dur={dur} />
    </circle>
  );
}

/** The moving picture for one exercise, or its coach-filmed clip when there is one. Nothing for an unknown id. */
export function ExerciseFigure({ id, size = 96 }: { id: string; size?: number }) {
  if (CLIPS.includes(id)) {
    return <video className="ex-clip" src={`./clips/${id}.mp4`} width={size * 1.4} autoPlay loop muted playsInline aria-label="How to do it" />;
  }
  const f = FIGURES[id];
  if (!f) return null;
  const dur = f.dur ?? 2.4;
  const { a, b } = f;
  const props = f.props ?? [];
  return (
    <svg className="ex-fig" viewBox="0 0 120 112" width={size} height={size * 112 / 120} role="img" aria-label={f.label}>
      <line x1="2" y1="109" x2="118" y2="109" className="fig-ground" />
      {props.includes('bench') && <rect x="20" y="72" width="80" height="6" rx="2" className="fig-prop" />}
      {props.includes('bar') && <line x1="30" y1="6" x2="90" y2="6" className="fig-prop-line" />}
      {props.includes('wall') && <rect x="2" y="8" width="5" height="101" className="fig-prop" />}
      {props.includes('roller') && <circle cx="38" cy="100" r="6" className="fig-prop" />}
      {props.includes('table') && <rect x="50" y="64" width="50" height="5" rx="2" className="fig-prop" />}
      {f.band && <Line a1={f.band} a2={a.Rh} b1={f.band} b2={b.Rh} dur={dur} cls="fig-band" />}
      {f.band && f.bandBoth && <Line a1={f.band} a2={a.Lh} b1={f.band} b2={b.Lh} dur={dur} cls="fig-band" />}
      {f.band && <circle cx={f.band[0]} cy={f.band[1]} r="2.5" className="fig-anchor" />}
      {SEGS.map(([s, e, arm]) => <Line key={s + e} a1={a[s]} a2={a[e]} b1={b[s]} b2={b[e]} dur={dur} cls={arm ? 'fig-arm' : 'fig-body'} />)}
      <Dot a={a.H} b={b.H} r={7.5} dur={dur} cls="fig-head" />
      {props.includes('ball') && <Dot a={a.Rh} b={b.Rh} r={3.5} dur={dur} cls="fig-ball" />}
      {(props.includes('dbR') || props.includes('dbBoth')) && <Dot a={a.Rh} b={b.Rh} r={4.5} dur={dur} cls="fig-db" />}
      {props.includes('dbBoth') && <Dot a={a.Lh} b={b.Lh} r={4.5} dur={dur} cls="fig-db" />}
      {props.includes('medball') && <Dot a={a.Rh} b={b.Rh} r={7} dur={dur} cls="fig-medball" />}
      {props.includes('hammer') && (
        <line x1={a.Rh[0]} y1={a.Rh[1] - 14} x2={a.Rh[0]} y2={a.Rh[1] + 4} className="fig-hammer">
          <animateTransform attributeName="transform" type="rotate" values={`0 ${a.Rh[0]} ${a.Rh[1]};90 ${a.Rh[0]} ${a.Rh[1]};0 ${a.Rh[0]} ${a.Rh[1]}`} dur={`${dur}s`} repeatCount="indefinite" />
        </line>
      )}
    </svg>
  );
}
