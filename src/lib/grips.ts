// The 3D grip for each pitch: what each step says, the other ways to hold it, who holds it that way, and how it should spin.
// Hand angles are Tom House's. Spin is MLB 2026 from Baseball Savant. Nothing here is measured from a player.
import { PITCHES } from './pitches';

export interface GripStep { title: string; text: string }
export interface Way { key: string; name: string; text: string }
export interface Pro { name: string; text: string; url: string }
export interface Spin {
  /** Which way the spin pushes the ball, seen from the mound by a right-hander, in clock hours. */
  clock: number;
  /** How much of the spin is like a football, 0 to 1. */
  side: number;
  /** What to call it from the mound: [right-hander, left-hander]. Blank when there is no good number. */
  at?: [string, string];
  /** Share of the spin that moves the ball, MLB middle pitcher. */
  clean?: number;
  /** Turns per minute for each mph: the middle half of MLB pitchers. Blank when no good number was found. */
  perMph?: [number, number];
  /** Where the speed slider starts. */
  mph?: number;
  text: string; note?: string;
  /** How fast to show it. 0 stands still. */
  show?: number;
}
export interface Grip {
  /** Goes up when the picture or its words change, so an old approval never covers a new picture. */
  rev: number;
  key: string; yaw: number; gap: string;
  /** Seams, fingers, thumb, palm, hand angle. Spin is added after them. */
  steps: [GripStep, GripStep, GripStep, GripStep, GripStep];
  /** Step 3 shows the ball held with only the middle finger and thumb. */
  half: boolean;
  /** Where to look from on step 4, when the side by the thumb isn't the best view. */
  palmAz?: number;
  ways?: Way[]; pros: Pro[]; spin: Spin;
}

const THT = 'https://tht.fangraphs.com/a-digital-salute-to-pitch-grips';
const FG = 'https://blogs.fangraphs.com/';
const S = (title: string, text: string): GripStep => ({ title, text });
const WIDE = S('Find the wide seam', 'Turn the ball so the seams run side to side. Yellow spots are where you touch it.');
const NARROW = S('Find the two narrow seams', 'Turn the ball so they run the same way as your fingers. Yellow spots are where you touch it.');
const LONG = S('Find the long seam', 'Turn the ball so one seam runs the same way as your fingers. Yellow spots are where you touch it.');
const HALF = S('Cut the ball in half', 'Hold it with only your middle finger and thumb, straight across from each other. It should feel strong without squeezing.');
const CURVE_HALF = S('Cut the ball in half', 'Middle finger on top, thumb underneath, both on the line that splits the ball. Hold it with only those two. They push the ball back into your hand.');
const SMALL = S('Small gap at your palm', 'Hold it in your fingers, not back in your hand.');
const BURY = S('No gap at your palm', 'Push the ball all the way back until it fills the webbing by your thumb and touches your palm. Grip it firm so your wrist stays steady.');
const UNDER = S('Thumb under the gap', 'Right under the middle of the space between your fingers.');
const KEEP = 'Set it in your glove and keep it there. Your wrist stays straight until the ball is gone.';
const WALL = S('Palm faces the plate', 'The yellow sheet is the flat of your hand. Keep it square to the plate like a wall.');
const OUT = (n: string) => S(`Palm ${n} out`, `Turn your palm away from you ${n}, thumb side leading. ${KEEP}`);
const CHOP = (n: string, title: string) => S(title, `The yellow sheet is a blade. Turn it ${n}, pinky edge toward the plate. ${KEEP}`);
const FULL = CHOP('all the way', 'Full karate chop');

const FF: Spin = { clock: 1.1, side: 0, at: ['1 o\u2019clock', '11 o\u2019clock'], clean: 91, perMph: [23.5, 25.4], mph: 80, text: 'Straight back. The top of the ball spins toward you, tilted to match your arm slot.', note: 'More spin stays up better, so use it up in the zone. Less drops more, so use it down.' };
const SI: Spin = { clock: 1.5, side: 0.5, at: ['1:30', '10:30'], clean: 86, perMph: [22.2, 24.4], mph: 80, text: 'Backspin tilted toward your arm side. That is what makes it run.', note: 'Tilt matters more than the number here.' };
const CH: Spin = { clock: 2.1, side: 0.4, at: ['2 o\u2019clock', '10 o\u2019clock'], clean: 92, perMph: [18.8, 23.1], mph: 71, text: 'Backspin tipped over toward your arm side.', note: 'Less spin than your fastball is good. It helps the ball drop.' };
const CU: Spin = { clock: 7.4, side: 0.6, at: ['7:30', '4:40'], clean: 79, perMph: [30, 34.5], mph: 67, text: 'Over the top. The top of the ball spins toward the plate, and that pulls it down.', note: 'More spin breaks more, as long as it goes over the top.' };
const SL: Spin = { clock: 10.2, side: 0.95, at: ['10:15', '2:10'], clean: 31, perMph: [26, 29.6], mph: 72, text: 'Mostly like a football. That is why it breaks short and late.', note: 'Most of this spin doesn\u2019t move the ball, and that is normal for a slider.' };
const FS: Spin = { clock: 1.7, side: 0.57, at: ['1:40', '10:20'], clean: 82, perMph: [15.6, 18.7], mph: 72, text: 'Backspin, but a lot less of it. The ball drops because little is holding it up.', note: 'Low spin is the point.' };

const PRIOR: Pro = { name: 'Mark Prior', text: 'Split the ball with his middle finger and thumb, and kept his wrist straight.', url: `${FG}nick-kingham-mark-prior-and-adam-wainwright-on-crafting-their-curveballs/` };
const BARLOW: Pro = { name: 'Scott Barlow', text: 'The normal grip, and he clamps down on it.', url: `${FG}scott-barlow-aaron-nola-and-nick-sandlin-on-crafting-their-curves-and-sliders/` };
const NOLA: Pro = { name: 'Aaron Nola', text: 'Index finger spiked. He feels it in the tip of his middle finger and the tip of his thumb.', url: BARLOW.url };
const VERLANDER: Pro = { name: 'Justin Verlander', text: 'Left the spiked grip for the normal one in 2006.', url: `${FG}ryan-pressly-trent-thornton-and-justin-verlander-discuss-their-curveballs/` };
const HOLMES: Pro = { name: 'Clay Holmes', text: 'Middle finger on top of a narrow seam, thumb right under it. \u201cSo I\u2019m cutting the ball in half.\u201d', url: 'https://www.mlb.com/news/yankees-magazine-clay-holmes' };
const ALONG = S('Middle finger along the seam', 'Index finger right next to it, on the leather.');

export const GRIPS: Record<string, Grip> = {
  fourSeam: { rev: 1, key: 'fourSeam', yaw: 0, gap: 'Small gap here', half: true, spin: FF,
    steps: [WIDE, S('Middle and index on top', 'Fingertips across the seam, a small gap between them.'), HALF, SMALL, WALL],
    ways: [{ key: 'fourSeam', name: 'Normal', text: 'Flat thumb. Start here. Your thumb ends up closer to under your index finger than your middle.' },
      { key: 'fourSeam-side', name: 'Thumb on its side', text: 'Try it if a flat thumb feels jammed. In one small test of 10 pitchers it was the slowest of three grips.' },
      { key: 'fourSeam-close', name: 'Fingers together', text: 'Same spin as normal in a small test. Coaches say it gives up a little control.' },
      { key: 'fourSeam-wide', name: 'Fingers wide', text: 'Less spin for every pitcher in that test. Coaches say it is easier to control.' }],
    pros: [{ name: 'Felix Hernandez', text: 'In his fingers, pad of the thumb on the ball, pinky off.', url: THT }, { name: 'Gerrit Cole', text: '\u201cI just try to keep my fingers on top of the ball.\u201d', url: `${FG}gerrit-cole-dallas-keuchel-and-charlie-morton-on-developing-their-fastballs` }] },
  twoSeam: { rev: 1, key: 'twoSeam', yaw: -22.5, gap: 'Small gap here', half: true, spin: SI,
    steps: [NARROW, S('One finger on each seam', 'Middle finger on one narrow seam, index finger on the other.'), HALF, SMALL, OUT('a quarter')], pros: [HOLMES] },
  sinker: { rev: 1, key: 'sinker', yaw: -45, gap: 'Small gap here', half: true, spin: SI,
    steps: [NARROW, S('Middle finger on one seam', 'Index finger close beside it, just inside the other seam.'), HALF, SMALL, OUT('halfway')],
    ways: [{ key: 'sinker', name: 'Fingers close', text: 'Start here. Press with the finger that gives you the most sink.' }, { key: 'twoSeam', name: 'On both seams', text: 'The wider two-seam hold. Try it if you lose the strike zone with your fingers close.' }],
    pros: [HOLMES, { name: 'Derek Lowe', text: 'Two-seam hold, pads of both fingers and the thumb on the ball, pinky off.', url: THT }] },
  oneSeam: { rev: 1, key: 'oneSeam', yaw: -45, gap: 'Small gap here', half: true, spin: SI,
    steps: [LONG, S('Index finger on the seam', 'Middle finger right next to it, on the leather.'), HALF, SMALL, OUT('halfway')], pros: [] },
  cutter: { rev: 1, key: 'cutter', yaw: 22.5, gap: 'Small gap here', half: true, spin: { clock: 12.1, side: 0.88, at: ['12 o\u2019clock', '11:40'], clean: 48, perMph: [25, 27.6], mph: 75, text: 'Half backspin, half like a football. That gives it the short, late cut.' },
    steps: [WIDE, S('Four-seam fingers', 'Middle and index fingertips across the seam.'), HALF, SMALL, CHOP('a quarter of the way', 'A quarter karate chop')],
    ways: [{ key: 'cutter', name: 'Thumb on its side', text: 'How Mariano Rivera held it.' }, { key: 'cutter-flat', name: 'Flat thumb', text: 'The same thumb as your four-seam.' }],
    pros: [{ name: 'Mariano Rivera', text: 'Side of his thumb on the ball, pads of two fingers on top, pinky off.', url: THT }] },

  circle: { rev: 1, key: 'circle', yaw: -67.5, gap: 'Make a circle here', half: false, spin: CH,
    steps: [NARROW, S('Middle and ring on top', 'One near each narrow seam. Your pinky rests on the side.'), S('Thumb on the side', 'It comes up the side to meet your index finger, not under the ball.'), S('Make the circle', 'Index finger and thumb touch on the side of the ball. Hold it deeper than your fastball.'), S('Palm three quarters out', `Turn your palm away from you, circle side leading. ${KEEP} Same arm speed as your fastball.`)],
    pros: [{ name: 'Johan Santana', text: 'A version of the circle. Ball back against his palm, side of the index finger on it.', url: THT }] },
  threeFinger: { rev: 1, key: 'threeFinger', yaw: -22.5, gap: 'Very small gap', half: true, spin: CH,
    steps: [WIDE, S('Three fingers on top', 'Index, middle and ring across the seam.'), HALF, S('Deeper in your hand', 'Closer to your palm than your fastball. That slows it down.'), S('Palm a little out', `Just a small turn. ${KEEP} Same arm speed as your fastball.`)], pros: [] },
  kick: { rev: 1, key: 'kick', yaw: 0, gap: 'Small gap here', half: true, spin: { ...CH, clock: 3, text: 'Your middle finger kicks it over, so it spins more sideways than a normal changeup.' , at: ['About 3 o\u2019clock', 'About 9 o\u2019clock'], clean: undefined },
    steps: [NARROW, S('Spike your middle finger', 'Tip up on the seam, knuckle raised. Index and ring fingers lie on each side.'), S('Cut the ball in half', 'Middle fingertip on top, thumb straight under it.'), SMALL, S('Close to your fastball hand', `Palm faces the plate. ${KEEP} Same arm speed as your fastball.`)],
    pros: [{ name: 'Clay Holmes', text: 'Spikes his middle finger on it.', url: 'https://www.masnsports.com/blog/breaking-down-a-kick-changeup' }] },
  vulcan: { rev: 1, key: 'vulcan', yaw: -45, gap: 'Small gap here', half: false, palmAz: 86, spin: CH,
    steps: [NARROW, S('Wedge it between two fingers', 'Ball between your middle and ring fingers, both on the outside of the seams.'), UNDER, S('Tucked in, off your palm', 'Hold it light. Don\u2019t jam it.'), OUT('halfway')],
    pros: [{ name: 'John Gant', text: 'Fingers on the outside of the seams, tucked in but not in his palm, held loose.', url: `${FG}tyler-beede-john-gant-and-david-hale-on-cultivating-their-changeups` }, { name: 'David Hale', text: 'Between his ring and middle fingers, held light.', url: `${FG}tyler-beede-john-gant-and-david-hale-on-cultivating-their-changeups` }] },
  palmball: { rev: 1, key: 'palmball', yaw: 0, gap: 'No gap here', half: false, spin: { clock: 12.5, side: 0, text: 'Very little spin. Slow backspin at most.', show: 0.7 },
    steps: [WIDE, S('Spread all four fingers', 'Across the top, light fingertips.'), S('Thumb underneath', 'Just enough to hold it there.'), S('Deep against your palm', 'The ball sits back until it touches your palm.'), S('Palm faces the plate', 'Push it through like a wall. Same arm speed as your fastball.')], pros: [] },
  splitter: { rev: 1, key: 'splitter', yaw: 0, gap: 'Small gap here', half: false, spin: FS,
    steps: [NARROW, S('Split your fingers wide', 'Index and middle on the outside of the two seams.'), UNDER, S('Not jammed', 'Deeper than your fastball, but still a small gap.'), S('Palm faces the plate', 'Throw it like your fastball. The grip does the work.')],
    ways: [{ key: 'splitter', name: 'Thumb under', text: 'Kevin Gausman says this makes it straighter, so it mostly drops.' }, { key: 'splitter-side', name: 'Thumb on the side', text: 'Kevin Gausman says this adds fade.' }],
    pros: [{ name: 'Kevin Gausman', text: 'Moves his thumb to change how it breaks.', url: `${FG}kevin-gausman-bob-scanlan-and-matt-shoemaker-reflect-on-their-splitters` }, { name: 'Matt Shoemaker', text: 'Off the seams, as far back in his hand as he can get it.', url: `${FG}kevin-gausman-bob-scanlan-and-matt-shoemaker-reflect-on-their-splitters` }] },
  forkball: { rev: 1, key: 'forkball', yaw: 0, gap: 'Very small gap', half: false, spin: { ...FS, at: undefined, clean: undefined, perMph: undefined, text: 'Very little spin. Roki Sasaki\u2019s is around 500 to 600 turns a minute, about a quarter of a fastball.', note: undefined, show: 0.9 },
    steps: [WIDE, S('Fork your fingers very wide', 'Index and middle down the sides of the ball.'), UNDER, S('Jammed deep', 'Ball all the way back between your two fingers.'), S('Palm faces the plate', 'Throw it like your fastball.')],
    pros: [{ name: 'Roki Sasaki', text: 'Fingers extremely wide, which takes the spin off. He holds it the four-seam way.', url: 'https://www.mlb.com/news/roki-sasaki-s-forkball-and-splitter-explained' }] },

  curve: { rev: 1, key: 'curve', yaw: 90, gap: 'No gap here', half: true, spin: CU,
    steps: [LONG, ALONG, CURVE_HALF, BURY, FULL],
    ways: [{ key: 'curve', name: 'Normal', text: 'Flat thumb, index finger resting next to your middle finger. Start here.' }, { key: 'curve-spike', name: 'Index finger spiked', text: 'This is a knuckle curve. Usually harder, with more drop.' }, { key: 'curve-side', name: 'Thumb on its side', text: 'Try it if a flat thumb feels jammed.' }],
    pros: [PRIOR, BARLOW, NOLA, VERLANDER] },
  curve126: { rev: 1, key: 'curve126', yaw: 90, gap: 'No gap here', half: true, spin: { ...CU, clock: 6, side: 0.3, at: ['6 o\u2019clock', '6 o\u2019clock'], clean: undefined, text: 'Straight over the top, top to bottom. It takes a high arm slot.' },
    steps: [LONG, ALONG, CURVE_HALF, BURY, FULL], pros: [] },
  knuckleCurve: { rev: 1, key: 'knuckleCurve', yaw: 90, gap: 'No gap here', half: true, spin: CU,
    steps: [LONG, S('Spike your index finger', 'Tip dug into the leather. Your middle finger lies along the seam and does the work.'), CURVE_HALF, BURY, FULL], pros: [NOLA] },
  slurve: { rev: 1, key: 'slurve', yaw: 67.5, gap: 'No gap here', half: true, spin: { ...CU, clock: 8.2, side: 0.8, at: undefined, clean: undefined, perMph: undefined, note: undefined, text: 'Between a curveball and a slider: part over the top, part like a football.' },
    steps: [LONG, ALONG, CURVE_HALF, BURY, CHOP('three quarters of the way', 'Three quarters of a karate chop')], pros: [] },
  slider: { rev: 1, key: 'slider', yaw: 45, gap: 'Small gap here', half: true, spin: SL,
    steps: [LONG, ALONG, HALF, SMALL, CHOP('halfway', 'Half a karate chop')],
    ways: [{ key: 'slider', name: 'In your fingers', text: 'Start here.' }, { key: 'slider-back', name: 'Back in your hand', text: 'Try it if your wrist flops. Tom House says you can set any pitch back against your palm to steady your wrist.' }],
    pros: [{ name: 'Ervin Santana', text: 'The normal slider grip. Pads of two fingers and the thumb on the ball, pinky off.', url: THT }] },
  gyro: { rev: 1, key: 'gyro', yaw: 45, gap: 'Small gap here', half: true, spin: { ...SL, side: 0.99, at: undefined, clean: undefined, text: 'Like a football, with the nose pointed at the plate. Gravity does the rest.', note: undefined },
    steps: [LONG, S('Fingers close together', 'Middle finger along the seam, index finger touching it.'), HALF, SMALL, CHOP('halfway', 'Half a karate chop')], pros: [] },
  sweeper: { rev: 1, key: 'sweeper', yaw: 45, gap: 'Small gap here', half: true, spin: { clock: 8.1, side: 0.85, at: ['8 o\u2019clock', '3:45'], clean: 52, perMph: [30, 33.9], mph: 69, text: 'Sideways, around the ball. That is what carries it across.', note: 'More spin sweeps more.' },
    steps: [NARROW, S('Fingers together', 'Side by side between the two narrow seams.'), HALF, SMALL, CHOP('about halfway', 'Half a karate chop')],
    pros: [{ name: 'Shohei Ohtani', text: 'Fingers lined up with the seams like a two-seam, on the side of the ball.', url: `${FG}adam-wainwright-explains-the-sweeper-a-close-reading` }] },
  deathBall: { rev: 1, key: 'deathBall', yaw: 67.5, gap: 'No gap here', half: true, spin: { clock: 6.2, side: 0.85, text: 'Part over the top, part like a football. It goes almost straight down.' },
    steps: [LONG, ALONG, CURVE_HALF, BURY, CHOP('three quarters of the way', 'Three quarters of a karate chop')], pros: [] },

  splinker: { rev: 1, key: 'splinker', yaw: -45, gap: 'Small gap here', half: false, spin: { ...SI, perMph: undefined, at: undefined, clean: undefined, note: undefined, text: 'Like a sinker with less spin.', show: 1.6 },
    steps: [NARROW, S('A narrow split', 'Index and middle on the outside edge of each seam.'), UNDER, SMALL, S('Palm halfway out', `Same as your sinker. Throw it hard. ${KEEP}`)],
    pros: [{ name: 'Jhoan Duran', text: 'A split-finger grip, thrown as hard as he can.', url: 'https://www.mlb.com/twins/news/jhoan-duran-on-his-unique-splinker-pitch' }] },
  knuckleball: { rev: 1, key: 'knuckleball', yaw: 0, gap: 'Close to your palm', half: false, spin: { clock: 12, side: 0, show: 0, text: 'None, or close to it. If it spins, it\u2019s a slow fastball.' },
    steps: [WIDE, S('Dig in two fingertips', 'Index and middle tips just behind the seam, knuckles up.'), S('Thumb and ring finger hold it', 'Thumb underneath, side of your ring finger on the side.'), S('Close to your palm', 'Your knuckles stay up off the ball.'), S('Palm faces the plate', 'Stiff wrist. Push it.')],
    pros: [{ name: 'Tim Wakefield', text: 'Tips of two fingers, pad of the thumb, side of the ring finger, pinky off.', url: THT }] },
  screwball: { rev: 1, key: 'screwball', yaw: -90, gap: 'Small gap here', half: true, spin: { clock: 4.6, side: 0.6, text: 'Over the top and toward your arm side. The mirror of a curveball.' },
    steps: [WIDE, S('Middle and index on top', 'Fingertips across the seam.'), HALF, SMALL, S('Palm all the way out', `Thumb side leads. ${KEEP}`)], pros: [] },
  eephus: { rev: 1, key: 'eephus', yaw: 0, gap: 'Small gap here', half: true, spin: { clock: 1, side: 0, text: 'Soft backspin. It is all about the high, slow arc.', show: 1 },
    steps: [WIDE, S('Middle and index on top', 'Four-seam grip, held loose.'), HALF, SMALL, S('Palm faces the plate', 'Lob it.')], pros: [] },
};

/** Spin goal for a speed, to the nearest 50. The middle half of MLB pitchers, scaled to how hard he throws it. */
export const spinGoal = (s: Spin, mph: number): [number, number] | null => (s.perMph ? [Math.round(s.perMph[0] * mph / 50) * 50, Math.round(s.perMph[1] * mph / 50) * 50] : null);

// ---- RJ checks each picture before a player can see it ----
export interface Review { pitch_id: string; rev: number; status: 'ok' | 'fix'; note: string }
export type Reviews = Record<string, Review>;
/** A picture shows to players only when this exact version of it was approved. */
export const approved = (r: Reviews, id: string): boolean => !!GRIPS[id] && r[id]?.status === 'ok' && r[id].rev === GRIPS[id].rev;
/** What the coach still has to do for a pitch. */
export const standing = (r: Reviews, id: string): 'ok' | 'fix' | 'check' => (r[id]?.rev === GRIPS[id]?.rev ? r[id].status : 'check');
export const toCheck = (r: Reviews): number => PITCHES.filter((p) => standing(r, p.id) === 'check').length;
