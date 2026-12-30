// The soreness question is 1 to 5 (RJ, Dec 30): 1 no soreness, 5 the worst. Earlier check-ins were 0 to 10.
// Records keep one scale underneath, the original 0 to 10, so old and new answers line up in the same history and an
// older copy of the app still reads new ones. Every screen shows 1 to 5. The bands are the same days as before:
//   1 = 0, 2 = 1 to 2 (full plan), 3 = 3 to 4 (lighter day), 4 = 5 to 6, 5 = 7 to 10 (no throwing).
export const SCALE = [1, 2, 3, 4, 5] as const;
const STORED = [0, 2, 4, 6, 9];
/** His 1 to 5 answer, as it is saved. */
export const toStored = (n: number): number => STORED[n - 1];
/** A saved number, as people see it. */
export function shown(stored: number): number {
  return stored <= 0 ? 1 : stored <= 2 ? 2 : stored < 5 ? 3 : stored < 7 ? 4 : 5;
}
export const shownOr = (stored: number | null | undefined, none = '\u2013'): string => (typeof stored === 'number' ? String(shown(stored)) : none);

/** What each number feels like. Shown when he taps it, so everyone means the same thing by a 3. No consequences here, so nobody rounds down. */
export const SCALE_WORDS: Record<number, string> = {
  1: 'No soreness.',
  2: 'A little sore. Gone once you warm up.',
  3: 'Sore. It eases as you warm up.',
  4: 'Sore all day, or still there after you warm up.',
  5: 'Very sore. You feel it doing normal things.',
};
