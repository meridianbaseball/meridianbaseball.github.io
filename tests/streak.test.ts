import { describe, expect, it } from 'vitest';
import { dayStreak } from '../src/lib/streak';

// Fri Jan 15 to Tue Jan 19 2027; Jan 17 is a Sunday.
const d = (...n: number[]) => new Set(n.map((x) => `2027-01-${x}`));
describe('day streak', () => {
  it('counts days in a row, and today only once he checks in', () => {
    expect(dayStreak(d(12, 13, 14), '2027-01-14')).toBe(3);
    expect(dayStreak(d(12, 13), '2027-01-14')).toBe(2);
    expect(dayStreak(d(11, 13), '2027-01-14')).toBe(1);
    expect(dayStreak(new Set(), '2027-01-14')).toBe(0);
  });
  it('a missed Sunday never breaks it, and one he checks in on counts', () => {
    expect(dayStreak(d(15, 16, 18), '2027-01-18')).toBe(3);
    expect(dayStreak(d(15, 16, 17, 18), '2027-01-18')).toBe(4);
    expect(dayStreak(d(15, 16), '2027-01-18')).toBe(2);
    expect(dayStreak(d(15, 16), '2027-01-19')).toBe(0);
  });
});
