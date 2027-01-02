import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll, deleteAthlete } from '../src/lib/backup';
import { boiseDate, getOrStartCard, recordPitch } from '../src/lib/bullpen';
import { angles, clipDb, shotFor, shotPitches } from '../src/lib/clips';
import { seedFictional } from '../src/lib/seed';
import type { PitchRecord } from '../src/types';

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ seq: i + 1 }) as PitchRecord);
const seqs = (r: PitchRecord[]) => r.map((x) => x.seq);

describe('which pitch is which shot', () => {
  it('is the last three the card has room for, one angle each', () => {
    expect([4, 3, 2, 1, 0].map((left) => shotFor(21 - left, left, null))).toEqual([null, 0, 1, 2, null]);
    expect(seqs(shotPitches(rows(17), 3, null))).toEqual([]);
    expect(seqs(shotPitches(rows(19), 1, null))).toEqual([18, 19]);
    expect(seqs(shotPitches(rows(20), 0, null))).toEqual([18, 19, 20]);
    expect(seqs(shotPitches(rows(13), 0, null))).toEqual([11, 12, 13]);
  });
  it('follows an early start', () => {
    expect([9, 10, 12, 13].map((next) => shotFor(next, 21 - next, 10))).toEqual([null, 0, 2, null]);
    expect(seqs(shotPitches(rows(15), 5, 10))).toEqual([10, 11, 12]);
  });
  it('stands on the side his chest faces', () => {
    expect(angles('R')[0].stand).toMatch(/Third-base/);
    expect(angles('L')[0].stand).toMatch(/First-base/);
    expect(angles('')[0].stand).toMatch(/chest faces/);
  });
});

const file = (n: string, at: number): File => {
  const b = new Uint8Array(readFileSync(`tests/clips/${n}`));
  const f = new File([b], n, { type: 'video/mp4', lastModified: at });
  // jsdom's Blob has no arrayBuffer().
  const part = (x: Uint8Array): Blob => ({ size: x.length, arrayBuffer: async () => x.slice().buffer }) as unknown as Blob;
  Object.defineProperty(f, 'slice', { value: (a: number, z: number) => part(b.slice(a, z)) });
  return f;
};

describe('filming while charting', () => {
  beforeEach(async () => { await clearAll(db); await clipDb.clips.clear(); await clipDb.files.clear(); localStorage.clear(); await seedFictional(db); });
  afterEach(() => { cleanup(); window.location.hash = ''; });

  it('guides the last three, ties each clip to its pitch and speed, and turns away a clip that is not slow-mo', async () => {
    const user = userEvent.setup();
    const a = (await db.athletes.toArray()).find((x) => !x.staff && !x.archived)!;
    await db.checkins.clear(); await db.concerns.clear();
    await db.checkins.add({ athleteId: a.id, date: boiseDate(), armScale: 0, at: new Date().toISOString(), timing: 'before' } as never);
    localStorage.setItem('chart.active', a.id);
    const s = await getOrStartCard(db, a.id, boiseDate(), { ceiling: 20, effort: '' });
    for (let i = 0; i < 17; i++) await recordPitch(db, s, { pitchType: 'Fastball', call: 'T', mph: 60 + i });
    window.location.hash = '#/chart';
    render(<App />);
    expect(await screen.findByText(/Slow-mo 1 of 3 . pitch 18/)).toBeTruthy();
    await recordPitch(db, s, { pitchType: 'Fastball', call: 'T', mph: 78 });
    expect(await screen.findByText(/Slow-mo 2 of 3 . pitch 19/)).toBeTruthy();
    await recordPitch(db, s, { pitchType: 'Changeup', call: 'T', mph: 79 });
    await recordPitch(db, s, { pitchType: 'Fastball', call: 'T', mph: 80 });
    const box = await screen.findByRole('region', { name: 'Slow-mo clips' });
    const all = await within(box).findByLabelText('Add all 3 at once');

    fireEvent.change(all, { target: { files: [file('slow240.mov', 1), file('slow30.mp4', 2), file('slow240.mov', 3)] } });
    expect(await within(box).findByText(/30 frames a second, not slow-mo/)).toBeTruthy();
    expect(await clipDb.clips.count()).toBe(0);

    fireEvent.change(all, { target: { files: [file('slow240.mov', 3), file('slow240.mov', 1), file('slow240.mov', 2)] } });
    await waitFor(async () => expect(await clipDb.clips.count()).toBe(3));
    expect((await clipDb.clips.toArray()).sort((x, y) => x.seq - y.seq).map((c) => [c.seq, c.angle, c.fps])).toEqual([[18, 'side', 240], [19, 'front', 240], [20, 'behind', 240]]);
    expect(await within(box).findByText('Pitch 19 \u00b7 Changeup \u00b7 79 mph')).toBeTruthy();
    expect((await within(box).findAllByRole('button', { name: 'Watch' })).length).toBe(3);
    await user.click(within(box).getAllByRole('button', { name: 'Watch' })[0]);
    await user.click(await within(box).findByRole('button', { name: 'Delete clip' }));
    await user.click(within(box).getByRole('button', { name: 'Delete' }));
    await waitFor(async () => expect(await clipDb.clips.count()).toBe(2));

    await deleteAthlete(db, a.id);
    expect(await clipDb.clips.count()).toBe(0);
    expect(await clipDb.files.count()).toBe(0);
  }, 20000);

  it('can be skipped for the day', async () => {
    const user = userEvent.setup();
    const a = (await db.athletes.toArray()).find((x) => !x.staff && !x.archived)!;
    await db.checkins.clear(); await db.concerns.clear();
    await db.checkins.add({ athleteId: a.id, date: boiseDate(), armScale: 0, at: new Date().toISOString(), timing: 'before' } as never);
    localStorage.setItem('chart.active', a.id);
    window.location.hash = '#/chart';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Film the next 3/ }));
    expect(await screen.findByText(/Slow-mo 1 of 3 . pitch 1$/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /film his last 3 instead/ }));
    expect(await screen.findByText(/his last 3 pitches/)).toBeTruthy();
  });
});
