import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { mergeParts, savePart, tabsFor } from '../src/lib/parts';
import { isPitcher, playsField, togglePosition } from '../src/lib/positions';
import { planList, readLine, saveList } from '../src/lib/rosterList';
import { withoutPitching, type SharedSchedule } from '../src/lib/schedule';
import { shortRoster } from '../src/lib/sync';
import type { Athlete, Working } from '../src/types';

const go = (path: string) => act(async () => { window.location.hash = path; window.dispatchEvent(new HashChangeEvent('hashchange')); });
const mk = (id: string, firstName: string, positions: string[], more: Partial<Athlete> = {}): Athlete => ({
  id, firstName, lastName: 'Sample', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: '', positions, photo: null,
  pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '', ...more,
});
const w = (what: string, at: string): Working => ({ what, cue: '', drill: null, from: '2027-01-01', at, log: [] });

beforeEach(async () => { await clearAll(db); localStorage.clear(); window.location.hash = '#/roster'; });
afterEach(() => cleanup());

describe('who is a pitcher', () => {
  it('nothing on file is a pitcher, and a two-way player is both', () => {
    expect([[], ['P'], ['SS'], ['P', 'SS'], ['TBD']].map((positions) => [isPitcher({ positions }), playsField({ positions })])).toEqual([[true, false], [true, false], [false, true], [true, true], [false, true]]);
    expect(isPitcher({})).toBe(true);
    expect(tabsFor({ positions: ['SS'] }).map(([, l]) => l)).toEqual(['Hitting', 'Fielding', 'Mental']);
    expect(tabsFor({ positions: ['P'] }).map(([, l]) => l)).toEqual(['Pitching', 'Fielding', 'Mental']);
    expect(togglePosition(['TBD'], 'SS')).toEqual(['SS']);
    expect(togglePosition(['TBD'], 'P')).toEqual(['P', 'TBD']);
  });
  it('position players stay out of every pitching page', async () => {
    await db.athletes.bulkAdd([mk('a', 'Pitch', ['P']), mk('b', 'Short', ['SS']), mk('c', 'Twoway', ['P', 'CF'])]);
    expect(shortRoster(await db.athletes.toArray()).map(([, n]) => n)).toEqual(['Pitch S.', 'Twoway S.']);
    render(<App />);
    for (const p of ['/chart', '/progress', '/depth', '/program', '/tests', '/lifts', '/arm-strength', '/practice/paper']) {
      await go(p);
      // Stats names nobody until bullpens are charted.
      if (p !== '/progress') await waitFor(() => expect(document.body.textContent, p).toMatch(/Pitch S/));
      await waitFor(() => expect(document.querySelector('main')!.textContent!.length, p).toBeGreaterThan(40));
      expect(document.body.textContent, p).not.toMatch(/Short/);
    }
  });
});

describe('roster and card', () => {
  it('lists pitchers and position players apart, with the two-way player in both', async () => {
    await db.athletes.bulkAdd([mk('a', 'Pitch', ['P']), mk('b', 'Short', ['SS']), mk('c', 'Twoway', ['P', 'CF'])]);
    render(<App />);
    const user = userEvent.setup();
    expect(await screen.findByText('2 of 2')).toBeTruthy();
    expect(screen.queryByText('Short')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Position players 2' }));
    expect(await screen.findByText('Short')).toBeTruthy();
    expect(screen.getByText('Twoway')).toBeTruthy();
    expect(screen.queryByText('Pitch')).toBeNull();
  });
  it('adds a position player, and saves one thing and a cue under Hitting', async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Position players/ }));
    await user.click(screen.getByRole('button', { name: 'Add player' }));
    await user.type(await screen.findByLabelText('First name'), 'Riley');
    await user.type(screen.getByLabelText('Last name'), 'Stone');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/position/);
    expect(screen.queryByText('Pitches he throws')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'SS' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(await screen.findByText('Riley'));
    expect((await screen.findAllByRole('tab')).map((t) => t.textContent)).toEqual(['Hitting', 'Fielding', 'Mental']);
    await user.click(screen.getByRole('button', { name: 'Add one thing and a cue' }));
    expect(screen.queryByLabelText('Drill in his day')).toBeNull();
    await user.type(screen.getByLabelText('Working on, one thing'), 'Test thing');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Test thing')).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Mental' }));
    expect(screen.queryByText('Test thing')).toBeNull();
    expect((await db.athletes.toArray())[0].parts!.hit!.what).toBe('Test thing');
  });
  it('a pitcher opens on his pitching page as before', async () => {
    await db.athletes.add(mk('a', 'Pitch', ['P']));
    render(<App />);
    await go('/athlete/a');
    expect(await screen.findByRole('button', { name: 'What he sees' })).toBeTruthy();
    expect(within(screen.getByRole('tablist', { name: 'Parts of his card' })).getByRole('tab', { name: 'Pitching' }).getAttribute('aria-selected')).toBe('true');
  });
  it('keeps the newest of each part, and a save to one leaves the others', async () => {
    expect(mergeParts({ hit: w('old', '1'), mind: w('m', '1') }, { hit: w('new', '2'), field: w('f', '1') })).toEqual({ hit: w('new', '2'), field: w('f', '1'), mind: w('m', '1') });
    await db.athletes.add(mk('a', 'Short', ['SS'], { parts: { hit: w('h', '1') } }));
    await savePart(db, 'a', 'field', w('f', '2'));
    expect(Object.keys((await db.athletes.get('a'))!.parts!)).toEqual(['hit', 'field']);
  });
});

describe('add a list', () => {
  it('reads the usual ways a roster is written', () => {
    expect(readLine('12 Avery Stone SS/2B Jr. R/R')).toMatchObject({ firstName: 'Avery', lastName: 'Stone', jersey: '12', grade: 11, positions: ['SS', '2B'], bats: 'R', throws: 'R' });
    expect(readLine('Stone, Avery, 12, CF, Senior')).toMatchObject({ firstName: 'Avery', lastName: 'Stone', jersey: '12', grade: 12, positions: ['CF'] });
    expect(readLine('Avery\tStone\t#7\tC\t9th')).toMatchObject({ firstName: 'Avery', lastName: 'Stone', jersey: '7', grade: 9, positions: ['C'] });
    expect(readLine('Avery Van Stone, 3B')).toMatchObject({ firstName: 'Avery', lastName: 'Van Stone', positions: ['3B'] });
    expect(readLine('  ')).toBeNull();
  });
  it('adds new players once and gives a pitcher his second position instead of a second card', async () => {
    await db.athletes.add(mk('a', 'Avery', ['P'], { jersey: '9' }));
    const rows = planList('Avery Sample SS 12\nRiley Stone\nRiley Stone C\nJordan', await db.athletes.toArray());
    expect(rows.map((r) => r.status)).toEqual(['match', 'new', 'twice', 'name']);
    await saveList(db, rows);
    const all = await db.athletes.toArray();
    expect(all.length).toBe(2);
    expect(all.find((a) => a.id === 'a')).toMatchObject({ positions: ['P', 'SS'], jersey: '9' });
    const riley = all.find((a) => a.firstName === 'Riley')!;
    expect([isPitcher(riley), playsField(riley)]).toEqual([false, true]);
  });
});

it('a position player does not get pitchers-only practices or the pitchers\u2019 plan', () => {
  const e = { date: '2027-03-01', start: '', end: '', place: '', level: 'All' as const, title: '' };
  const s: SharedSchedule = { away: [], events: [
    { ...e, id: '1', kind: 'practice', who: 'pitchers', plan: 'x' }, { ...e, id: '2', kind: 'practice', who: 'team', plan: 'x', blocks: [{ min: 10, title: 'Bullpens', detail: '' }] }, { ...e, id: '3', kind: 'game', plan: 'keep' },
  ] };
  expect(withoutPitching(s)!.events.map((x) => [x.id, x.plan, x.blocks?.length ?? 0])).toEqual([['2', '', 0], ['3', 'keep', 0]]);
});
