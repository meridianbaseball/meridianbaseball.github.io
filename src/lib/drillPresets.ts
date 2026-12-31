// The coach-approved drill list (RJ, Dec 29 2026). A coach picks one for a pitcher's day (working.ts); nothing is assigned on its own.
// No drill here has a study showing it raises high school velocity: they are low-risk coaching tools.
// "Throws" drills use a regular baseball at catch-play effort, and every rep counts in his daily throwing total.
// Left out on purpose: towel or dry drills, separate stride drills, held separation stretches, one-arm 2 lb med ball,
// weighted and underload balls and heavy plyo drills. Max long toss is on two Saturdays (track.ts), not here.

export interface DrillPreset {
  id: string;
  name: string;
  purpose: string;
  /** Each rep is a throw with a regular baseball and counts in his daily total. */
  throws: boolean;
  dose: string;
  how: string;
  group: 'Every plan' | 'Delivery drills' | 'Power' | 'Mobility';
  optional?: boolean;
}

export const DRILL_PRESETS: DrillPreset[] = [
  { id: 'catchLongToss', group: 'Every plan', name: 'Catch play out to long toss on a line', purpose: 'Builds the arm.', throws: true, dose: 'As in your daily plan',
    how: 'Start close and easy. Back up as the arm loosens, keep every throw on a line, then work back in. Never throw for max distance.' },
  { id: 'rocker', group: 'Every plan', name: 'Rocker throws', purpose: 'Rhythm and weight shift.', throws: true, dose: '3 to 5 throws',
    how: 'Feet set at stride width, sideways to the target. Rock back onto the back leg, rock forward, and throw.' },
  { id: 'walkingWindup', group: 'Every plan', name: 'Walking windups', purpose: 'Carries momentum into the delivery.', throws: true, dose: '3 to 5 throws',
    how: 'Take two walking steps toward the target, flow into the delivery, and throw.' },
  { id: 'pecSequence', group: 'Delivery drills', name: 'Pec sequence', purpose: 'Arm path and timing.', throws: true, dose: '3 to 5 throws',
    how: 'Your coach shows the setup. Catch-play effort, regular baseball.' },
  { id: 'static45Skier', group: 'Delivery drills', name: 'Static 45 skier', purpose: 'Hip and trunk position.', throws: true, dose: '3 to 5 throws',
    how: 'Your coach shows the setup. Catch-play effort, regular baseball.' },
  { id: 'postureSquat', group: 'Delivery drills', name: 'Posture squat', purpose: 'Holding posture through the throw.', throws: true, dose: '3 to 5 throws',
    how: 'Your coach shows the setup. Catch-play effort, regular baseball.' },
  { id: 'pivotPickoff', group: 'Delivery drills', name: 'Pivot pickoffs', purpose: 'Hip turn into the throw.', throws: true, dose: '3 to 5 throws',
    how: 'Start facing away from the target, pivot on the back foot, turn the hips, and throw. Regular baseball.' },
  { id: 'reverseThrow', group: 'Delivery drills', name: 'Reverse throws into a net', purpose: 'Arm path and slowing the arm down.', throws: true, dose: '3 to 5 throws', optional: true,
    how: 'Back to a net, throw the ball behind you into it, and let the arm slow down on its own. Regular baseball only.' },
  { id: 'landStrong', group: 'Delivery drills', name: 'Front leg land strong', purpose: 'A firm front leg at release.', throws: true, dose: '3 to 5 throws',
    how: 'Stride and land with the front leg firm, then throw over it. Hold the finish for a second.' },
  { id: 'kingOfHill', group: 'Delivery drills', name: 'Drive drill (King of the Hill)', purpose: 'Push off the back leg.', throws: true, dose: '3 to 5 throws',
    how: 'Balance on the back leg, sink into it, push toward the target, and throw.' },
  { id: 'mbRotational', group: 'Power', name: 'Two-hand rotational med ball throws', purpose: 'Power. Already in the strength plan.', throws: false, dose: 'As your strength coach sets',
    how: 'Side-on to a wall, ball at the back hip, turn the hips and throw it into the wall with both hands. Both sides.' },
  { id: 'mbSlam', group: 'Power', name: 'Two-hand overhead med ball slams', purpose: 'Power, on lift days.', throws: false, dose: 'As your strength coach sets',
    how: 'Reach the ball overhead with both hands and slam it into the ground in front of you.' },
  { id: 'threadNeedle', group: 'Mobility', name: 'Thread the needle', purpose: 'For a stiff upper back.', throws: false, dose: '8 each side',
    how: 'Hands and knees. Reach one arm under your body, then open it up to the ceiling, eyes following the hand.' },
  { id: 'hip9090', group: 'Mobility', name: '90/90 hip switches, extra', purpose: 'For tight hip rotation.', throws: false, dose: '10 switches, twice a day',
    how: 'Sit with both knees bent at 90 degrees and rotate side to side, slow and tall.' },
];
