import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { seedFictional } from '../src/lib/seed';
import { boiseDate } from '../src/lib/bullpen';
import { blankTest } from '../src/lib/testDay';
import { goalsFor } from '../src/lib/strengthGoals';
import { snapRoad, snapToThrowDay } from '../src/plan/cycle';
import { armHealth } from '../src/lib/armHealth';
import type { CheckIn } from '../src/types';

const ck = (date: string, armScale: number | null, flag: '' | 'pain' = ''): CheckIn => ({ athleteId: 'x', date, at: `${date}T15:00:00Z`, armScale, flag, note: '' });

describe('arm health', () => {
  const t = '2027-01-10';
  it('says what to do from his own check-ins, pain and holds first', () => {
    expect(armHealth([], [], t).status).toBe('unknown');
    expect(armHealth([ck('2027-01-05', 1)], [], t).todo).toMatch(/No check-in for 5 days/);
    expect(armHealth([ck(t, 1)], [], t).status).toBe('full');
    expect(armHealth([ck(t, 3)], [], t).status).toBe('light');
    expect(armHealth([ck(t, 6)], [], t).status).toBe('easy');
    expect(armHealth([ck('2027-01-09', 5), ck(t, 6)], [], t).status).toBe('trainer');
    expect(armHealth([ck(t, null, 'pain')], [], t).status).toBe('stop');
    expect(armHealth([ck('2027-01-01', 0), ck('2027-01-03', 0), ck('2027-01-06', 0), ck(t, 3)], [], t).todo).toMatch(/Above his usual 0/);
    expect(armHealth([ck('2027-01-01', 0), ck('2027-01-03', 0), ck('2027-01-06', 0), ck(t, 2)], [], t).status).toBe('full');
    expect(armHealth([ck(t, 0)], [{ athleteId: 'x', date: t, at: t, kind: 'pain', blocking: true, note: '', sessionId: null, followUpDate: t, followUpDoneAt: null, resolvedAt: null } as never], t).status).toBe('stop');
  });
});

describe('strength goals', () => {
  it('multiplies his body weight by each level, rounded down to 5 lb', () => {
    const g = goalsFor(163);
    expect(g[0].squat).toMatch(/Goblet/);
    expect(g[1].squat).toBe('160 lb');
    expect(g[1].trapBar).toBe('200 lb');
    expect(g[4].squat).toBe('285 to 325 lb');
    expect(g[4].trapBar).toBe('325 lb or more');
  });
});

describe('outings land on team throwing days', () => {
  it('moves a Tuesday to Wednesday and never puts two outings on one day', () => {
    expect(snapToThrowDay('2027-01-12')).toBe('2027-01-13');
    expect(snapToThrowDay('2027-01-10')).toBe('2027-01-13');
    const road = snapRoad([{ date: '2027-01-14', pitches: 20 }, { date: '2027-01-16', pitches: 25 }]);
    expect(road.map((m) => m.date)).toEqual(['2027-01-16', '2027-01-20']);
    const shared = new Set(['2027-01-12', '2027-01-15']);
    expect(snapToThrowDay('2027-01-11', undefined, shared)).toBe('2027-01-12');
  });
});

describe('pitcher page', () => {
  beforeEach(async () => { await clearAll(db); await seedFictional(db); });
  afterEach(() => { cleanup(); window.location.hash = ''; });

  it('opens on his week with arm care, then shows strength goals once Test day has his weight', async () => {
    const first = (await db.athletes.toArray()).find((a) => !a.staff)!;
    window.location.hash = `#/athlete/${encodeURIComponent(first.id)}`;
    render(<App />);
    expect(await screen.findByRole('tablist', { name: 'His week' })).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(7);
    expect(screen.getByText(/No check-in yet today/)).toBeTruthy();
    expect(screen.getByText('Needs body weight')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Next 7 days' })).toBeNull();
    // Everything past the week is a one-line row, closed until tapped.
    const folds = document.querySelectorAll('details.fold');
    expect(folds.length).toBeGreaterThanOrEqual(6);
    expect([...folds].every((d) => !(d as HTMLDetailsElement).open)).toBe(true);
    await db.tests.put({ ...blankTest(first.id, boiseDate(), 6), weightLb: 163 });
    expect(await screen.findByText('From 163 lb')).toBeTruthy();
    expect(screen.getAllByText('200 lb').length).toBe(2);
    expect(screen.getByText('Game readiness')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.getByText('Arm health')).toBeTruthy();
    expect(screen.getByText('No check-ins')).toBeTruthy();
    expect(screen.getByText('0 of 40 records')).toBeTruthy();
    expect(screen.getByText(/assumed: two 20-pitch bullpens a week/)).toBeTruthy();
    expect(screen.getByText('Road to the season')).toBeTruthy();
    screen.getByRole('button', { name: 'What he sees' }).click();
    await waitFor(() => expect(screen.queryByText('Arm health')).toBeNull());
    expect(screen.queryByText('Strength goals')).toBeNull();
    expect(screen.getByRole('tablist', { name: 'His week' })).toBeTruthy();
    expect(screen.getByText('Bullpen history')).toBeTruthy();
  });

  it('Edit opens his details and Save brings him back to his page', async () => {
    const first = (await db.athletes.toArray()).find((a) => !a.staff)!;
    window.location.hash = `#/athlete/${encodeURIComponent(first.id)}/edit`;
    render(<App />);
    expect(await screen.findByLabelText('First name')).toBeTruthy();
    screen.getByRole('button', { name: 'Save' }).click();
    await waitFor(() => expect(window.location.hash).toBe(`#/athlete/${encodeURIComponent(first.id)}`));
  });

  it('Stats no longer opens with Game readiness; it lives under More', async () => {
    window.location.hash = '#/progress';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Staff stats' })).toBeTruthy();
    expect(screen.queryByText(/Game readiness/)).toBeNull();
    cleanup();
    window.location.hash = '#/more';
    render(<App />);
    expect(await screen.findByText('Game readiness')).toBeTruthy();
    expect(screen.getByText('Exercise videos')).toBeTruthy();
  });
});
