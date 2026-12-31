import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { PITCH_TYPES } from '../src/lib/bullpen';
import { BLANK_ARSENAL, HALF_VIDEO, PITCHES, RULES, chartNames, nextArsenal, pairings, pitchById, saveArsenal, videoId } from '../src/lib/pitches';
import { DEFAULT_VIDEOS, youtubeId } from '../src/plan/videos';
import type { Arsenal, Athlete } from '../src/types';

const go = (path: string) => act(async () => { window.location.hash = path; window.dispatchEvent(new HashChangeEvent('hashchange')); });
const mk = (id: string): Athlete => ({ id, firstName: 'Pitch', lastName: 'Sample', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: 'L', positions: ['P'], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '' });
const a = (x: Partial<Arsenal>): Arsenal => ({ ...BLANK_ARSENAL, ...x });
beforeEach(async () => { await clearAll(db); localStorage.clear(); window.location.hash = '#/roster'; });
afterEach(() => cleanup());

describe('the library', () => {
  it('every pitch has a playable video, a chart button and its own id', () => {
    expect(new Set(PITCHES.map((p) => p.id)).size).toBe(PITCHES.length);
    for (const id of [HALF_VIDEO, ...PITCHES.map((p) => videoId(p.id))]) expect(youtubeId(DEFAULT_VIDEOS[id] ?? ''), id).toMatch(/^[\w-]{11}$/);
    for (const p of PITCHES) expect(PITCH_TYPES, p.id).toContain(p.chart);
    for (const p of PITCHES.filter((x) => x.half)) expect(p.tips.some((t) => t.x === 0), p.id).toBe(true);
    for (const r of RULES) for (const id of r.picks) expect(pitchById(id), id).toBeTruthy();
  });
  it('keeps Fastball on the chart, because top velocity is read from it', () => {
    expect(chartNames(a({ throws: ['sweeper', 'slider'], learn: 'circle' }))).toEqual(['Fastball', 'Changeup', 'Slider']);
    expect(chartNames(a({}))).toEqual([]);
  });
});

describe('what pairs', () => {
  const top = (x: Partial<Arsenal>) => Object.fromEntries(pairings(a(x)).map((p) => [p.role, p.pitch.id]));
  it('follows his arm slot and fastball, and works back from a breaking ball or a changeup', () => {
    expect(top({ slot: 'high', fb: 'ride' })).toEqual({ ch: 'threeFinger', bb: 'curve126', fb2: 'twoSeam' });
    expect(top({ slot: 'low', fb: 'sink' })).toMatchObject({ ch: 'circle', bb: 'slider' });
    expect(top({ fb: 'cut' })).toEqual({ ch: 'circle', bb: 'curve', fb2: 'twoSeam' });
    expect(top({ bb: 'side' })).toEqual({ ch: 'circle', fb2: 'sinker' });
    expect(top({ ch: 'fade' })).toEqual({ bb: 'slider' });
    expect(top({})).toEqual({});
  });
  it('never leads with a pitch that needs a coach first, for any answers', () => {
    for (const slot of ['', 'high', 'mid', 'low'] as const) for (const fb of ['', 'ride', 'run', 'sink', 'cut', 'straight'] as const) for (const bb of ['', 'down', 'both', 'side', 'tight', 'none'] as const) for (const ch of ['', 'drop', 'fade', 'slow', 'none'] as const)
      for (const p of pairings(a({ slot, fb, bb, ch }))) { expect(p.pitch.ask).toBeUndefined(); expect(p.why.length).toBeGreaterThan(0); }
  });
  it('the coach OK belongs to one pitch', () => {
    const ok = nextArsenal(nextArsenal(null, { learn: 'circle' }), { learnOk: true });
    expect(ok.learnOk).toBe(true);
    expect(nextArsenal(ok, { fb: 'run' }).learnOk).toBe(true);
    expect(nextArsenal(ok, { learn: 'splitter' }).learnOk).toBe(false);
    expect(nextArsenal(ok, { throws: ['circle'] })).toMatchObject({ learn: '', learnOk: false });
  });
});

describe('coach app', () => {
  it('opens Pitches from More, with Tom House first', async () => {
    render(<App />);
    await go('/more');
    await userEvent.click(await screen.findByRole('button', { name: /^Pitches/ }));
    expect(await screen.findByRole('button', { name: /Watch Tom House/ })).toBeTruthy();
    for (const p of PITCHES) expect(screen.getAllByText(p.name).length, p.name).toBeGreaterThan(0);
    // Not signed in: no button that can't work.
    expect(screen.queryByRole('button', { name: /Switch video/ })).toBeNull();
  });
  it('picks his pitches, OKs the one he wants, and his chart follows', async () => {
    await db.athletes.add(mk('a'));
    await saveArsenal(db, 'a', nextArsenal(null, { learn: 'circle' }));
    render(<App />);
    await go('/athlete/a');
    const user = userEvent.setup();
    const box = await screen.findByRole('region', { name: 'Pitches he throws' });
    await user.click(within(box).getByRole('button', { name: 'OK to start' }));
    await waitFor(async () => expect((await db.athletes.get('a'))!.arsenal!.learnOk).toBe(true));
    await waitFor(() => expect(within(box).getByRole('button', { name: 'Sweeper' })).toHaveProperty('disabled', false));
    await user.click(within(box).getByRole('button', { name: 'Sweeper' }));
    await waitFor(async () => expect((await db.athletes.get('a'))!.pitches).toEqual(['Fastball', 'Changeup', 'Slider']));
    const pairs = screen.getByRole('region', { name: 'What pairs well' });
    await user.click(within(pairs).getByRole('button', { name: 'Sinks' }));
    expect(await within(pairs).findByText('Circle changeup')).toBeTruthy();
  });
});
