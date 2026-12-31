import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FirstGame, keepFirstGame, keptFirstGame } from '../src/components/FirstGame';
import { DEFAULTS, buildSchedule, daysUntil, firstGame } from '../src/lib/schedule';

beforeEach(() => localStorage.clear());
afterEach(cleanup);
const show = (today: string) => { cleanup(); const { container } = render(<FirstGame game={firstGame([])} today={today} />); return container.textContent; };

it('counts calendar days, across the clock change too', () => {
  expect(daysUntil('2026-12-31', '2027-03-10')).toBe(69);
  expect(daysUntil('2027-03-13', '2027-03-15')).toBe(2);
});
it('reads right far out, the day before, on the day, and is gone after', () => {
  expect(show('2026-12-31')).toBe('69days until first game Wed, Mar 10, vs Borah');
  expect(show('2027-03-09')).toContain('1day until');
  expect(show('2027-03-10')).toBe('First game today Wed, Mar 10, vs Borah');
  expect(show('2027-03-11')).toBe('');
});
it('follows the shared schedule when a coach moves the opener', () => {
  const built = buildSchedule(DEFAULTS, []);
  expect(firstGame(built)).toEqual(firstGame([]));
  expect(keptFirstGame().date).toBe('2027-03-10');
  keepFirstGame(built.map((e) => (e.date === '2027-03-10' && e.kind === 'game' ? { ...e, date: '2027-03-09' } : e)));
  expect(keptFirstGame()).toEqual({ date: '2027-03-09', title: 'vs Borah' });
});
