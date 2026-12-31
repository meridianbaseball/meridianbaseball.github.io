// Who plays where. An empty list is a pitcher: everyone entered before position players were added is one.
import type { Athlete } from '../types';

export const POSITIONS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'] as const;
export type Position = (typeof POSITIONS)[number];
type HasPositions = Pick<Athlete, 'positions'>;
/** Pitches, whatever else he plays. */
export const isPitcher = (a: HasPositions): boolean => !a.positions?.length || a.positions.includes('P');
/** Plays somewhere besides the mound. */
export const playsField = (a: HasPositions): boolean => !!a.positions?.some((p) => p !== 'P');
