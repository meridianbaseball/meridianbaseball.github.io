import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NUMBERS, atFive, fullEffort, latestResults, standing } from '../src/lib/levels';
import { StandBoard } from '../src/components/StandBoard';
import { LevelsPage } from '../src/pages/Levels';
import { TestDayPage } from '../src/pages/TestDay';
import { testSummary } from '../src/lib/playerApp';
import { blankTest } from '../src/lib/testDay';
import { boiseDate } from '../src/lib/bullpen';
import { db } from '../src/db';
import type { Athlete } from '../src/types';
import type { LiftLog } from '../src/lib/lifts';

const lift = (o: Partial<LiftLog>): LiftLog => ({ id: 'l', player_id: 'p', day: '2027-01-10', lift: 'squat', weight_lb: 225, reps: 5, created_at: '', ...o });
const athlete = (id: string, first: string): Athlete => ({ id, firstName: first, lastName: 'Test', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: 'R', positions: ['P'], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '' });
const push = NUMBERS.find((n) => n.id === 'pushFt')!;
const fb = NUMBERS.find((n) => n.id === 'fastball')!;

describe('levels math', () => {
  it('keeps every level in order and on the bar', () => {
    for (const d of NUMBERS) for (const l of Object.values(d.levels)) {
      expect(l.p20 < l.p50 && l.p50 < l.p80 && l.mark >= l.p50).toBe(true);
      expect(l.p20 > d.lo && Math.max(l.p80, l.mark) < d.hi).toBe(true);
    }
  });
  it('places him by group, at the edges too', () => {
    expect(standing(push, 'hs', 39.5)).toEqual({ place: 'Building', next: '8.5 ft to the middle.' });
    expect(standing(push, 'hs', 40).place).toBe('Under the middle');
    expect(standing(push, 'hs', 48)).toEqual({ place: 'Past the middle', next: '2 ft to the mark.' });
    expect(standing(push, 'hs', 55)).toEqual({ place: 'Top fifth', next: 'At the mark.' });
    expect(standing(push, 'college', 48).place).toBe('Under the middle');
  });
  it('never tells a pitcher how many mph to go', () => { expect(standing(fb, 'hs', 75).next).toBe(''); });
  it('turns a set of 3 or 4 into its 5-rep weight and leaves a set of 5 alone', () => {
    expect(atFive(225, 5)).toBe(225);
    expect(atFive(225, 3)).toBe(212);
    expect(latestResults([], [lift({ reps: 3 })], []).squat).toMatchObject({ value: 212, how: 'calculated' });
  });
  it('uses his latest day, leaves bench out, and counts only full effort bullpens', () => {
    const r = latestResults([], [lift({ weight_lb: 245, day: '2027-01-03' }), lift({}), lift({ weight_lb: 205 }), lift({ lift: 'bench' })],
      [{ date: '2027-02-10', effort: '95%', highMph: 78 }, { date: '2027-02-12', effort: '80%', highMph: 82 }, { date: '2027-02-13', effort: '', highMph: 83 }]);
    expect(r.squat).toEqual({ value: 225, day: '2027-01-10', how: 'entered' });
    expect(r.fastball?.value).toBe(78);
    expect(Object.keys(r)).toHaveLength(2);
    expect(fullEffort('80%, 100%')).toBe(false);
  });
  it('sends the new tests to his phone only when he has them', () => {
    expect(testSummary({ ...blankTest('a', '2027-01-10', 8), pushFt: [44, 47.5, null], chinUps: [7] })).toMatchObject({ pushFt: 47.5, chinUps: 7 });
    expect(testSummary(blankTest('a', '2027-01-10', 8))).not.toHaveProperty('pushFt');
  });
});

describe('levels on screen', () => {
  beforeEach(async () => { await db.delete(); await db.open(); localStorage.clear(); });
  afterEach(cleanup);

  it('switches level and says what has no number yet', () => {
    render(<StandBoard you results={{ pushFt: { value: 49, day: '2027-01-10', how: 'measured' } }} />);
    expect(screen.getByText('Past the middle')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'College' }));
    expect(screen.getByText('Under the middle')).toBeTruthy();
    expect(screen.getByText(/No number yet: squat/)).toBeTruthy();
  });

  it('a coach enters a push on Test day and it shows on Where they stand', async () => {
    await db.athletes.bulkAdd([athlete('a1', 'Avery'), athlete('a2', 'Blake')]);
    render(<TestDayPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Avery Test/ }));
    const box = screen.getByLabelText('Pushes, attempt 1');
    fireEvent.change(box, { target: { value: '49' } }); fireEvent.blur(box);
    await waitFor(async () => expect((await db.tests.get(`a1:${boiseDate()}`))?.pushFt?.[0]).toBe(49));
    cleanup();
    render(<LevelsPage />);
    fireEvent.change(await screen.findByLabelText('Number'), { target: { value: 'pushFt' } });
    expect(await screen.findByText('49 ft')).toBeTruthy();
    expect(screen.getByText('No number yet')).toBeTruthy();
  });
});
