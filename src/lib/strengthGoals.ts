// Strength goals from his own body weight: the draft levels in "Strength lifts and goals for Meridian pitchers".
// Plain arithmetic: body weight (measured on Test day) times each level's ratio, rounded down to the nearest 5 lb.
// The levels are a starting draft for the strength coach to change. A pitcher moves up only when he meets the numbers
// and the strength coach signs off on form. Never a weight goal, never a velocity promise, never in rankings.

export interface Level { n: number; name: string; trainingAge: string; squat: [number, number] | null; trapBar: number | null; chinUps: number; pushUps: number }

export const LEVELS: Level[] = [
  { n: 1, name: 'Learn', trainingAge: 'Under 6 months', squat: null, trapBar: null, chinUps: 1, pushUps: 10 },
  { n: 2, name: 'Build', trainingAge: '6 months to 1 year', squat: [1.0, 1.0], trapBar: 1.25, chinUps: 3, pushUps: 15 },
  { n: 3, name: 'Strong', trainingAge: '1 to 2 years', squat: [1.25, 1.25], trapBar: 1.5, chinUps: 6, pushUps: 25 },
  { n: 4, name: 'Advanced', trainingAge: '2 to 3 years', squat: [1.5, 1.5], trapBar: 1.75, chinUps: 10, pushUps: 35 },
  { n: 5, name: 'Elite', trainingAge: '3 years or more', squat: [1.75, 2.0], trapBar: 2.0, chinUps: 12, pushUps: 40 },
];

const down5 = (x: number) => Math.floor(x / 5) * 5;

export interface GoalRow { level: Level; squat: string; trapBar: string; chinUps: string; pushUps: string }

/** His goal at each level, in pounds, from his body weight. Level 1 is technique only. */
export function goalsFor(weightLb: number): GoalRow[] {
  return LEVELS.map((l) => ({
    level: l,
    squat: l.squat ? (l.squat[0] === l.squat[1] ? `${down5(weightLb * l.squat[0])} lb` : `${down5(weightLb * l.squat[0])} to ${down5(weightLb * l.squat[1])} lb`) : 'Goblet squat, 10 clean reps',
    trapBar: l.trapBar ? `${down5(weightLb * l.trapBar)} lb${l.n === 5 ? ' or more' : ''}` : 'Form OK from the strength coach',
    chinUps: `${l.chinUps}${l.n === 5 ? ' or more' : ''}`,
    pushUps: `${l.pushUps}${l.n === 5 ? ' or more' : ''}`,
  }));
}
