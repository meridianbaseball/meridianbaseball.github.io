// Where each exercise and each part of the week comes from. Kept for us, not shown in the app (RJ, Dec 31).
// Rules: a study is named only if its record or a published review of it was opened (last checked Dec 31, 2026), and it says what was
// measured and in whom. The sets, reps and throw counts are a draft unless the line says otherwise.
export type SourceKind = 'study' | 'muscle' | 'trusted' | 'draft';
export interface Source { kind: SourceKind; text: string; url?: string }
export const KIND: Record<SourceKind, { label: string; means: string }> = {
  study: { label: 'Study', means: 'Tested or measured in real people for speed, performance or injuries.' },
  muscle: { label: 'Muscle study', means: 'Shows the exercise works the right muscles or supports the elbow in a lab. It does not show fewer injuries.' },
  trusted: { label: 'Trusted source', means: 'Used by Trevor Bauer or PRO Athlete PT.' },
  draft: { label: 'Draft', means: 'General coaching practice or your own pick. No study or trusted source found for this exact item.' },
};

const pmc = (id: string) => `https://pmc.ncbi.nlm.nih.gov/articles/${id}`;
const WARMING = 'https://www.bisp-surf.de/Record/PU201102000946';
const TUBING = 'https://scholars.duke.edu/publication/1134751';
const DISTANCE = pmc('PMC10547089');
const BAUER_FOX = 'https://www.foxsports.com/stories/mlb/d-backs-pitcher-dazzles-with-his-pitches-workouts';
const BAUER_GEAR = 'https://www.whatproswear.com/baseball/news/gear-behind-gas-trevor-bauer-driveline-baseball-pitching-training-reimagined/';
const JBANDS = 'https://cdn1.sportngin.com/attachments/document/0782-2144359/JBandExercises.pdf';
const warm = (why: string): Source => ({ kind: 'draft', text: `${why} Warming up in general is well supported: it helped 79% of the performance measures in a review of 32 studies (2010). No study picks this move over another.`, url: WARMING });
const LIFT = 'The goal is the 4app baseline you chose. Strength programs beat no program for throwing speed in most, not all, of the studies in a 2023 review of 16. No study ties this exact number to pitching.';

export const SOURCES: Record<string, Source> = {
  jog: warm('Your warm-up list.'),
  swoops: warm('Your warm-up list.'),
  karaoke: warm('Your warm-up list.'),
  skaters: warm('Your warm-up list.'),
  hipTurns: warm('Your warm-up list, with an upper back turn you asked for.'),
  buildUps: warm('Your warm-up list. The 80% and 90% limits are a draft.'),
  bandITY: { kind: 'draft', text: 'Your pick. The T is the reverse fly in the J-Bands program. The I and Y are not on that list. The Y copies a face-down raise that worked the lower shoulder blade muscle hardest in 30 people (2003), but it was not tested with bands.', url: pmc('PMC2953285') },
  bandChestFly: { kind: 'trusted', text: 'Forward flies in the J-Bands program, the bands Trevor Bauer uses. The program calls for 25; our 10 is a draft to keep it short.', url: JBANDS },
  forwardThrow: { kind: 'muscle', text: 'One of the 7 best of 12 tubing exercises for working the whole shoulder, in 15 active men, not pitchers (Myers 2005). Also in the J-Bands program.', url: TUBING },
  reverseThrow: { kind: 'muscle', text: 'One of the 7 best of 12 tubing exercises for working the whole shoulder, in 15 active men, not pitchers (Myers 2005). Also in the J-Bands program.', url: TUBING },
  reverseThrowBall: { kind: 'trusted', text: 'Trevor Bauer does reverse throws with soft weighted balls for arm care. The 2 lb limit and the count are a draft.', url: BAUER_GEAR },
  squeezeCarry: { kind: 'muscle', text: 'In 89 high school pitchers, squeezing hard closed the inside of the elbow from 3.7 to 2.8 mm while it was being pulled open (Tajika 2019). That was a grip test, not a carry. The carry is your pick.', url: pmc('PMC7075757') },
  firmFrontLeg: { kind: 'study', text: 'In 52 youth pitchers, a straighter front knee near release went with more speed, about 1 mph for 18 to 20 degrees (van Trigt 2018). That is a link, not proof this drill adds speed. The one med ball study in a 2023 review showed no clear gain.', url: pmc('PMC6026789') },
  medballRotation: { kind: 'trusted', text: 'Trevor Bauer throws medicine balls in his training. The one med ball study in a 2023 review showed no clear gain in throwing speed.', url: BAUER_FOX },
  catchPlay: { kind: 'draft', text: 'Standard practice before a bullpen. Bauer also starts close and moves back, but goes much farther. The changeup finish is your pick.', url: BAUER_FOX },
  easyCatch: { kind: 'draft', text: 'Easy catch six days a week is your pick. Lighter throws do load the elbow less, but not by as much as they feel: 75 to 80% effort was still 80 to 95% of full load (2023 review of 13 studies). Throw counts are a draft.', url: DISTANCE },
  pen: { kind: 'draft', text: 'The count comes from Road to the season, a draft from normal coaching practice. Holding effort down early is supported: easier throws loaded the elbow less in every study in a 2023 review.', url: DISTANCE },
  penArm: { kind: 'study', text: 'Easier pitching loaded the elbow less than full effort in every study in a 2023 review of 13. It was still 80 to 95% of full load at 75 to 80% effort, so easy has to mean easy. The count is a draft.', url: DISTANCE },
  maxLongToss: { kind: 'trusted', text: 'Trevor Bauer moves back to 300 feet and more. Studies are mixed on the arm: some found throws from 180 feet load the elbow as much as pitching or more (2023 review). That is why it is one day a week and never extra.', url: BAUER_FOX },
  rocker: { kind: 'draft', text: 'A common coaching drill. No study found that it changes speed, command or arm stress.' },
  pivotPickoff: { kind: 'trusted', text: 'Trevor Bauer does pivot pickoffs for arm care with soft weighted balls. Ours use a regular baseball, inside the throws he already makes. The 5 throws are a draft.', url: BAUER_GEAR },
  walkingWindup: { kind: 'draft', text: 'A common coaching drill. No study found that it changes speed, command or arm stress.' },
  sideLyingEr: { kind: 'muscle', text: 'Ranked first for both small muscles that slow the arm (Reinold 2004). It is also in PRO Athlete PT\u2019s guide and the Thrower\u2019s Ten.', url: pmc('PMC2953337/table/T1') },
  proneYT: { kind: 'muscle', text: 'The face-down Y worked the lower shoulder blade muscle hardest of 10 exercises, in 30 healthy people (Ekstrom 2003). The T is in the Thrower\u2019s Ten.', url: pmc('PMC2953285') },
  turnOverCurls: { kind: 'draft', text: 'The reason is sound: the biceps brakes the elbow after release (Werner 1993, 7 pitchers). This exact curl has not been tested in pitchers.', url: 'https://pubmed.ncbi.nlm.nih.gov/8343786/' },
  hammerTurns: { kind: 'muscle', text: 'In 89 high school pitchers, turning the palm down closed the inside of the elbow from 3.7 to 2.7 mm while it was being pulled open (Tajika 2019). But 8 weeks of forearm training did not change that gap in 14 college pitchers (2025).', url: pmc('PMC7075757') },
  wristCurls: { kind: 'muscle', text: 'Tightening the index and middle finger muscles closed the inside of the elbow more than the ring finger did, in 17 men who were not pitchers. PRO Athlete PT\u2019s guide also trains this muscle group, with a hold.', url: pmc('PMC7110663') },
  elbowBands: { kind: 'trusted', text: 'Trevor Bauer\u2019s band routine for the elbow, from his own video. No study has tested this set in pitchers, and bands are not shown to fix elbow pain.', url: 'https://www.youtube.com/shorts/oHNQtbozomY' },
  fingertipHold: { kind: 'muscle', text: 'Your swap for the hang block in Trevor Bauer\u2019s video. Tightening the index and middle finger muscles closed the inside of the elbow more than the ring finger did, in 17 men who were not pitchers. This hold has not been tested in pitchers. The weight and time are a draft.', url: pmc('PMC7110663') },
  pushUpPlus: { kind: 'muscle', text: 'One of the two best of 7 exercises for the front of the rotator cuff, in 15 healthy people (Decker 2003). That muscle and the one that drives your shoulder blade forward both peak as the arm comes forward (pitching review). Not tested for arm health in pitchers.', url: 'https://utsouthwestern.elsevierpure.com/en/publications/subscapularis-muscle-activity-during-selected-rehabilitation-exer' },
  barHang: { kind: 'draft', text: 'Your pick, in place of the hang block. Feet stay on a box because growth plate injuries in the fingers are the most common climbing injury in teenage competitors (2019 survey). No study has tested this in pitchers.', url: pmc('PMC6446347') },
  sleeperStretch: { kind: 'study', text: 'The best evidence in the plan. 92 high school pitchers: 25% of those who did 5 x 1 minute a day got hurt, against 57% who did nothing (Shitara 2017). They picked their own group and only 14 did nothing, so it is promising, not proof. The dose is the study\u2019s.', url: pmc('PMC5366891') },
  highKnees: warm('Claude\u2019s pick for when there is no room to run.'),
  quickFeet: warm('Claude\u2019s pick for when there is no room to sprint. The time and the 90% limit are a draft.'),
  bentITY: { kind: 'draft', text: 'Claude\u2019s pick for no bands. Same arm paths as the face-down raises, standing. Not tested as a pitching warm-up.' },
  wallPushReach: { kind: 'draft', text: 'Claude\u2019s pick for no bands. An easy push-up plus, the move that works the muscle under the shoulder blade. Not tested as a pitching warm-up.' },
  armCircles: { kind: 'draft', text: 'Claude\u2019s pick for no bands. Common warm-up. No study picks it over another.' },
  ballSqueeze: { kind: 'muscle', text: 'Claude\u2019s pick for no weights. Tightening the index and middle finger muscles closed the inside of the elbow more than the ring finger did, in 17 men who were not pitchers. A lab test, not training. The count is a draft.', url: pmc('PMC7110663') },
  bandEr: { kind: 'draft', text: 'Claude\u2019s pick for when he can not lie down. Same movement against a band. The side-lying version ranked first in the muscle study, so that one stays the main move.', url: pmc('PMC2953337/table/T1') },
  bentYT: { kind: 'draft', text: 'Claude\u2019s pick for when he can not lie down. The face-down version is the one that was studied.' },
  dumbbellTurns: { kind: 'draft', text: 'Claude\u2019s pick for no bat. Same turn with the weight on one side of the hand.' },
  kneePushUpPlus: { kind: 'draft', text: 'The easier version already written in the push-up plus steps.' },
  twoLegBridge: { kind: 'draft', text: 'Claude\u2019s pick, the standard easier version. The count is a draft.' },
  shoulderStretch: { kind: 'trusted', text: 'PRO Athlete PT\u2019s guide uses this cross-body stretch every day. Our shorter dose is a draft.' },
  openBooks: { kind: 'draft', text: 'Common mobility work. No pitching study found.' },
  hip9090: { kind: 'draft', text: 'Common mobility work. No pitching study found.' },
  balanceReach: { kind: 'draft', text: 'Common balance work. No pitching study found.' },
  singleLegBridge: { kind: 'draft', text: 'Common leg work that keeps the arm out of it. No pitching study found.' },
  bodySplitSquat: { kind: 'draft', text: 'Common leg work that keeps the arm out of it. No pitching study found.' },
  easyCardio: { kind: 'draft', text: 'Common recovery work. No pitching study found for this dose.' },
  squat: { kind: 'trusted', text: LIFT, url: pmc('PMC10731065') },
  hexBar: { kind: 'trusted', text: LIFT, url: pmc('PMC10731065') },
  bench: { kind: 'trusted', text: LIFT, url: pmc('PMC10731065') },
};

/** The shape of the week, for the coach. */
export const WEEK_SOURCES: Array<[string, Source]> = [
  ['Warm up, throw, then arm work', { kind: 'trusted', text: 'The same daily order as PRO Athlete PT\u2019s weekly routine.' }],
  ['Catch six days a week', { kind: 'draft', text: 'Your pick. Bauer was reported to long toss 3 to 5 times a week in season (2015). No study found that six days is better.', url: 'https://www.si.com/edge/2015/04/15/training-with-trevor-bauer-cleveland-indians-long-toss' }],
  ['Hard throwing Wednesday and Saturday', { kind: 'draft', text: 'Your practice days. PRO Athlete PT also keeps hard work on a few days with easy ones between.' }],
  ['Pitch counts that build to March 10', { kind: 'draft', text: 'Normal coaching practice, not tested numbers. Holding effort down early does lower elbow load (2023 review of 13 studies).', url: DISTANCE }],
  ['Late starters: catch first, then the same steps', { kind: 'draft', text: 'Normal coaching practice: build days and distance, then the mound. No study tested these exact weeks or throw counts, so have the athletic trainer look at them.' }],
  ['Sore at 3: easy catch, and arm care in place of a bullpen', { kind: 'draft', text: 'Your pick. No study tested it. Regularly pitching with a tired arm went with far higher odds of elbow or shoulder surgery (Olsen 2006, 140 pitchers aged 14 to 20, looking back), which is why the bullpen goes and only easy throws stay.' }],
  ['Arm work after every throw', { kind: 'draft', text: 'Your pick. PRO Athlete PT does it differently: heavier sets on hard days and none on recovery days. That is why four of our six days are one light set.' }],
];
