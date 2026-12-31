import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { boiseDate } from '../src/lib/bullpen';
import { pitcherProgress, saveStandards } from '../src/lib/progress';
import { ramp } from '../src/lib/ramp';
import { seedFictional } from '../src/lib/seed';
import { EX } from '../src/plan/plans';
import { SOURCES, WEEK_SOURCES } from '../src/plan/sources';
import { FOCUS_CHANGES, STEPS, TRACKS, WEEK, armFirstDays, armReason, dayLine, dayWord, gaugesFor, leadFor, pickTrack, secondAllowed, staffTarget, suggestTrack, weekCounts, withTrack } from '../src/lib/track';
import { planForRole, type Role } from '../src/plan/cycle';
import type { CheckIn, PitchRecord, PitchSession } from '../src/types';

const T = '2027-02-10';
const ck = (date: string, armScale: number | null, flag: '' | 'pain' = ''): CheckIn => ({ athleteId: 'x', date, at: `${date}T15:00:00Z`, armScale, flag, note: '' });
function prog(id: string, o: { mph?: number; effort?: string; targets?: number; n?: number }) {
  const s = { id: `s-${id}`, athleteId: id, date: T, startedAt: `${T}T15:00:00Z`, setup: { effort: o.effort ?? '100%' } } as unknown as PitchSession;
  const rows = Array.from({ length: o.n ?? 20 }, (_, i) => ({ sessionId: s.id, athleteId: id, date: T, pitchType: 'Fastball', call: i < (o.targets ?? 8) ? 'T' : 'O', mph: o.mph ?? null }) as unknown as PitchRecord);
  return pitcherProgress(id, [s], rows, []);
}
const std = { varsity: 76, starter: 80 };

describe('suggested focus', () => {
  it('goes arm health, velocity, command, arsenal, and says why', () => {
    expect(suggestTrack({ arm: 'Sore.', progress: prog('a', { mph: 85 }), standards: std, staffTarget: 40 }).main).toBe('arm');
    const v = suggestTrack({ arm: null, progress: prog('a', { mph: 70, effort: '80%', targets: 4 }), standards: std, staffTarget: 40 });
    expect(v).toMatchObject({ main: 'velo', second: 'command', early: true });
    expect(v.why).toMatch(/70 at 80%.*76.*not at full effort/);
    expect(suggestTrack({ arm: null, progress: prog('a', { mph: 78, targets: 4 }), standards: std, staffTarget: 40 })).toMatchObject({ main: 'command', second: 'arsenal' });
    expect(suggestTrack({ arm: null, progress: prog('a', { mph: 78, targets: 10 }), standards: std, staffTarget: 40 }).main).toBe('arsenal');
  });
  it('suggests nothing without the data, and names what is missing', () => {
    expect(suggestTrack({ arm: null, progress: undefined, standards: std, staffTarget: 40 })).toMatchObject({ main: null, why: expect.stringMatching(/radar/) });
    expect(suggestTrack({ arm: null, progress: prog('a', { mph: 70 }), standards: { varsity: null, starter: null }, staffTarget: 40 })).toMatchObject({ main: null, needsStandard: true });
    expect(suggestTrack({ arm: null, progress: prog('a', { mph: 78, n: 10 }), standards: std, staffTarget: 40 })).toMatchObject({ main: null, why: expect.stringMatching(/10 for him, 20 each from 6/) });
  });
  it('needs 6 pitchers for a staff middle', () => {
    const five = [1, 2, 3, 4, 5].map((i) => prog(`p${i}`, { targets: i * 2 }));
    expect(staffTarget(five)).toBeNull();
    expect(staffTarget([...five, prog('p6', { targets: 12 })])).toBe(35);
  });
  it('arm first: pain in 2 weeks, two sore days, not one', () => {
    expect(armReason([ck('2027-02-01', null, 'pain'), ck('2027-02-09', 0)], [], T)).toMatch(/trainer first/);
    expect(armReason([ck('2027-01-20', null, 'pain')], [], T)).toBeNull();
    expect(armReason([ck('2027-02-08', 6)], [], T)).toBeNull();
    expect(armReason([ck('2027-02-02', 5), ck('2027-02-04', 1), ck('2027-02-08', 6), ck('2027-02-09', 1)], [], T)).toMatch(/on 2 days/);
  });
});

describe('the pick', () => {
  it('never puts velocity beside arm health, and keeps one entry a day', () => {
    expect(secondAllowed('arm', 'velo')).toBe(false);
    const a = pickTrack(null, 'velo', 'command', '2027-01-10');
    const b = pickTrack(a, 'arm', 'velo', '2027-01-20');
    expect(b).toEqual({ main: 'arm', second: null, log: [{ main: 'velo', from: '2027-01-10' }, { main: 'arm', from: '2027-01-20' }] });
    expect(pickTrack(b, 'velo', null, '2027-01-20').log).toEqual(a.log);
    expect(armFirstDays(pickTrack(b, 'velo', null, '2027-02-03'))).toEqual([{ from: '2027-01-20', to: '2027-02-03' }]);
  });
});

describe('the road while arm health comes first', () => {
  const pens = Array.from({ length: 9 }, (_, i) => new Date(Date.UTC(2027, 0, 2 + i * 7)).toISOString().slice(0, 10));
  it('holds at 85% or less, and does not jump back up when the focus ends', () => {
    const input = { today: '2027-03-01', penDays: pens, painDays: [], stopped: false };
    expect(ramp(input).row.pct).toBe(100);
    const held = ramp({ ...input, armFirst: [{ from: '2027-02-15', to: null }] });
    expect(held.state).toBe('holding');
    expect(held.row.pct).toBeLessThanOrEqual(85);
    const after = ramp({ ...input, armFirst: [{ from: '2027-02-15', to: '2027-02-28' }] });
    expect(after.state).not.toBe('holding');
    expect(after.row.pct).toBeLessThanOrEqual(85);
  });
  it('pain still stops it', () => {
    expect(ramp({ today: '2027-02-10', penDays: pens, painDays: [], stopped: true, armFirst: [{ from: '2027-02-01', to: null }] }).state).toBe('stopped');
  });
});

describe('what a day looks like', () => {
  const roles: Role[] = ['bullpen', 'strength', 'recover', 'prep', 'off'];
  it('gives full effort only once the road is at 100%', () => {
    expect(dayLine('velo', 'bullpen', { pct: 85, week: 5 }, '2027-02-03')).not.toMatch(/radar on/);
    expect(dayLine('velo', 'bullpen', { pct: 95, week: 7 }, '2027-02-20')).not.toMatch(/radar on/);
    expect(dayLine('velo', 'bullpen', null)).not.toMatch(/radar on/);
    expect(dayLine('velo', 'bullpen', { pct: 100, week: 8 })).toMatch(/radar on/);
    expect(dayLine('arsenal', 'bullpen', { pct: 80, week: 1 })).not.toMatch(/three/);
  });
  const D = '2027-02-08';
  it('only a good arm gets focus work; a tired, sore or painful one keeps the plain plan', () => {
    for (const t of TRACKS) for (const r of roles) for (const feel of ['tired', 'sore', 'pain'] as const) {
      expect(withTrack(planForRole(feel, r), { main: t.id, second: null }, r, feel, { pct: 100, week: 8 }, D).plan).toEqual(planForRole(feel, r));
    }
    expect(withTrack(planForRole('pain', 'bullpen'), { main: 'velo', second: null }, 'bullpen', 'pain', null, D).focus).toBeNull();
  });
  it('everyone has the same week: six throwing days, full arm strength twice', () => {
    for (const x of TRACKS) expect(weekCounts({ main: x.id, second: null })).toEqual({ throwing: 6, armCare: 6, strength: 2 });
  });
  it('a focus says it changes something only when the plan really changes', () => {
    const week = (main: 'velo' | 'arsenal' | 'command' | 'arm' | null) => JSON.stringify(WEEK.map(([d, r]) => withTrack(planForRole('good', r), main && { main, second: null }, r, 'good', { pct: 95, week: 7 }, d).plan));
    for (const x of TRACKS) expect(week(x.id) !== week(null)).toBe(FOCUS_CHANGES[x.id].real);
  });
  it('every item in the plan has a source, and links are https', () => {
    for (const id of Object.keys(EX)) expect(SOURCES[id], id).toBeTruthy();
    for (const x of [...Object.values(SOURCES), ...WEEK_SOURCES.map(([, y]) => y)]) { expect(x.text.length).toBeGreaterThan(20); if (x.url) expect(x.url).toMatch(/^https:/); if (x.kind === 'study' || x.kind === 'muscle') expect(x.url).toBeTruthy(); }
  });
  it('throws six days a week from the first step', () => {
    for (const week of [0, 2, 4]) expect(weekCounts({ main: 'velo', second: null }, { pct: 85, week }).throwing).toBe(6);
  });
  it('the strip names the kind of throwing', () => {
    expect(dayWord({ main: 'velo' }, 'bullpen', '2027-01-09', { pct: 80, week: 1 })).toBe('Bullpen');
    expect(dayWord({ main: 'velo' }, 'bullpen', '2027-02-13', { pct: 90, week: 6 })).toBe('Hard');
    expect(dayWord({ main: 'velo' }, 'bullpen', '2027-02-20', { pct: 95, week: 7 })).toBe('Hard');
    expect(dayWord(null, 'bullpen', '2027-02-24', { pct: 100, week: 8 })).toBe('Hard');
    expect(dayWord({ main: 'arm' }, 'bullpen', '2027-02-27', { pct: 100, week: 8 })).toBe('Bullpen');
    expect(dayWord(null, 'strength', D, null)).toBe('Catch');
  });
  it('a second focus gets its own day', () => {
    expect(leadFor({ main: 'velo', second: 'command' }, 'prep')).toBe('command');
    expect(leadFor({ main: 'command', second: 'velo' }, 'strength')).toBe('velo');
    expect(leadFor({ main: 'velo', second: 'command' }, 'bullpen')).toBe('velo');
  });
  it('leaves out weighted balls and mph promises', () => {
    const all = TRACKS.flatMap((t) => roles.map((r) => dayLine(t.id, r, { pct: 100, week: 9 }) ?? '')).join(' ') + JSON.stringify(STEPS);
    expect(all).not.toMatch(/weighted|plyo|maximum/i);
  });
});

describe('screens', () => {
  beforeEach(async () => { await clearAll(db); await seedFictional(db); saveStandards({ varsity: 76, starter: null }); });
  afterEach(() => { cleanup(); window.location.hash = ''; saveStandards({ varsity: null, starter: null }); });

  it('one tap uses the suggestion, on the list and on his page', async () => {
    const today = boiseDate();
    const a = (await db.athletes.toArray())[0];
    await db.checkins.bulkAdd([ck(today, null, 'pain')].map((c) => ({ ...c, athleteId: a.id })));
    window.location.hash = '#/focus';
    render(<App />);
    (await screen.findByRole('button', { name: /Use arm health for/ })).click();
    await waitFor(async () => expect((await db.athletes.get(a.id))?.track?.main).toBe('arm'));
    cleanup();
    window.location.hash = `#/athlete/${encodeURIComponent(a.id)}`;
    render(<App />);
    (await screen.findByRole('button', { name: 'Change' })).click();
    within(await screen.findByRole('group', { name: 'Pick his main focus' })).getByRole('button', { name: 'Command' }).click();
    await waitFor(async () => expect((await db.athletes.get(a.id))?.track).toMatchObject({ main: 'command' }));
    expect(await screen.findByText(/His records now point to/)).toBeTruthy();
    expect(screen.getByText('His plan')).toBeTruthy();
    const g = await gaugesFor(db, a.id, today);
    expect(g.map((x) => [x.id, x.value, x.note])).toEqual([['velo', null, 'No radar yet'], ['command', null, 'No called pitches yet'], ['arm', null, 'Pain or restriction'], ['weight', null, 'Needs Test day']]);
  });
});
