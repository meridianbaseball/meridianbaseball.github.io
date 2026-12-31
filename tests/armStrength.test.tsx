import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { db } from '../src/db';
import { blankArmTest, jerky, soreDays, theory, topFastball, theoryRow, vsUsual, weightOn } from '../src/lib/armStrength';
import { blankTest } from '../src/lib/testDay';
import { exportAll, importAll, deleteAthlete } from '../src/lib/backup';
import { ArmStrengthHistory, ArmStrengthPage } from '../src/pages/ArmStrength';
import { boiseDate } from '../src/lib/bullpen';
import type { Athlete, CheckIn, PitchRecord, PitchSession } from '../src/types';

const athlete = (id: string, first: string): Athlete => ({
  id, firstName: first, lastName: 'Test', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: 'R', positions: ['P'],
  photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '',
});
const test = (date: string, back: number) => ({ ...blankArmTest('x', date), back: [back, null, null] });
const check = (date: string, armScale: number, extra: Partial<CheckIn> = {}): CheckIn => ({ athleteId: 'x', date, at: date, armScale, note: '', ...extra });
const session = (id: string, effort: string) => ({ id, athleteId: 'x', date: '2027-02-01', setup: { effort } }) as PitchSession;
const pitch = (sessionId: string, mph: number, pitchType = 'Fastball') => ({ id: `${sessionId}:${mph}`, sessionId, athleteId: 'x', mph, pitchType }) as PitchRecord;

describe('arm strength math', () => {
  it('usual is the average of the last three earlier tests, and small changes are not called changes', () => {
    const all = [test('2027-01-02', 50), test('2027-01-20', 20), test('2027-02-05', 22), test('2027-02-20', 24), test('2027-03-06', 25)];
    expect(vsUsual(all, all[4], 'back')).toMatchObject({ now: 25, usual: 22, tests: 3, pct: 14, word: 'same' });
    expect(vsUsual(all, test('2027-03-06', 18), 'back')).toMatchObject({ pct: -18, word: 'down' });
    expect(vsUsual(all, all[0], 'back')).toMatchObject({ word: 'first', usual: null });
    expect(vsUsual(all, all[0], 'grip')).toBeNull();
  });
  it('flags a jerked pull', () => { expect(jerky([20, 26, null])).toBe(true); expect(jerky([20, 22, 21])).toBe(false); expect(jerky([30, null, null])).toBe(false); });
  it('uses the latest body weight on or before the test', () => {
    const ws = [{ ...blankTest('x', '2027-01-01', null), weightLb: 150 }, { ...blankTest('x', '2027-02-01', null), weightLb: 156 }];
    expect(weightOn(ws, 'x', '2027-01-15')).toEqual({ lb: 150, date: '2027-01-01' });
    expect(weightOn(ws, 'x', '2026-12-31')).toBeNull();
  });
  it('sore days count once per day and leave out after-throwing check-ins', () => {
    const c = [check('2027-01-01', 9), check('2027-01-10', 6), check('2027-01-10', 0), check('2027-01-11', 4), check('2027-01-12', 9, { timing: 'after' }), check('2027-01-13', 0, { flag: 'pain' })];
    expect(soreDays(c, 'x', '2027-01-05')).toEqual({ sore: 2, days: 3 });
  });
  it('only near-full-effort fastballs feed the comparison', () => {
    const s = [session('a', '80%'), session('b', '90%')];
    const p = [pitch('a', 84), pitch('b', 80), pitch('b', 88, 'Slider')];
    expect(topFastball('x', p, s)).toEqual({ mph: 84, effort: '80%' });
    expect(topFastball('x', p, s, 90)).toEqual({ mph: 80, effort: '90%' });
    const d = { armTests: [test('2027-01-02', 24), test('2027-02-02', 40)], tests: [{ ...blankTest('x', '2027-01-01', null), weightLb: 160 }], pitches: p, sessions: s, checkins: Array.from({ length: 10 }, (_, i) => check(`2027-01-${10 + i}`, i ? 0 : 6)) };
    expect(theoryRow('x', d)).toMatchObject({ sore: 1, days: 10, strength: 24 / 160 / 80 });
    expect(theoryRow('x', { ...d, checkins: d.checkins.slice(1) })).toBeNull();
  });
  it('waits for 8 pitchers, then each counts once', () => {
    const r = (i: number, sore: number, days: number) => ({ id: String(i), strength: i, sore, days });
    const rows = [r(1, 5, 10), r(2, 5, 10), r(3, 5, 10), r(4, 5, 10), r(6, 0, 100), r(7, 0, 10), r(8, 0, 10), r(9, 4, 10)];
    expect(theory(rows.slice(1))).toBeNull();
    expect(theory(rows)).toEqual({ stronger: { pitchers: 4, days: 130, sorePct: 10 }, other: { pitchers: 4, days: 40, sorePct: 50 } });
  });
});

describe('arm strength screen', () => {
  beforeEach(async () => { await db.delete(); await db.open(); localStorage.clear(); });
  afterEach(cleanup);
  const type = (label: string, v: string) => { const el = screen.getByLabelText(label); fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };

  it('saves pulls, shares body weight with Test day, shows his page, survives backup and is removed with him', async () => {
    await db.athletes.add(athlete('a1', 'Avery'));
    render(<ArmStrengthPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Avery Test/ }));
    type('Rotate back, throwing arm, pull 1', '24.5'); type('Rotate back, throwing arm, pull 2', '26'); type('Rotate forward, throwing arm, pull 1', '32.5');
    type('Rotate back, other arm, pull 1', '26'); type('Grip, throwing arm, pull 1', '900'); type('Body weight, pounds', '160');
    await waitFor(async () => {
      expect(await db.armTests.get(`a1:${boiseDate()}`)).toMatchObject({ back: [24.5, 26, null], forward: [32.5, null, null], otherBack: [26, null, null], grip: [null, null, null] });
      expect((await db.tests.get(`a1:${boiseDate()}`))?.weightLb).toBe(160);
    });
    expect((await screen.findAllByText(/16% of body weight/)).length).toBeGreaterThan(0);
    expect(screen.getByText('Rotate back is 80% of rotate forward.')).toBeTruthy();
    expect(screen.getByText('Throwing arm is 100% of this arm.')).toBeTruthy();
    cleanup();
    render(<ArmStrengthHistory athleteId="a1" />);
    expect(await screen.findByText(/First test/)).toBeTruthy();
    const json = await exportAll(db);
    await deleteAthlete(db, 'a1');
    expect(await db.armTests.count()).toBe(0);
    await importAll(db, json);
    expect(await db.armTests.count()).toBe(1);
  });

  it('adds two-finger grip to an older test, has no raise boxes, and keeps the raise already saved', async () => {
    await db.athletes.add(athlete('a1', 'Avery'));
    const { twoFinger: _t, otherTwoFinger: _o, ...old } = blankArmTest('a1', boiseDate());
    await db.armTests.add({ ...old, raise: [18, null, null], otherRaise: [17, null, null] });
    render(<ArmStrengthPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Avery Test/ }));
    expect(screen.getByText('Not tested yet')).toBeTruthy();
    expect(screen.queryByLabelText(/^Raise/)).toBeNull();
    type('Two-finger grip, throwing arm, pull 2', '41'); type('Two-finger grip, other arm, pull 1', '39');
    await waitFor(async () => expect(await db.armTests.get(`a1:${boiseDate()}`)).toMatchObject({ raise: [18, null, null], otherRaise: [17, null, null], twoFinger: [null, 41, null], otherTwoFinger: [39, null, null] }));
    expect(await screen.findByText('two-finger grip 41 lb')).toBeTruthy();
    const json = await exportAll(db);
    await importAll(db, json);
    expect((await db.armTests.get(`a1:${boiseDate()}`))?.raise).toEqual([18, null, null]);
    cleanup();
    render(<ArmStrengthHistory athleteId="a1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Raise' }));
    expect(await screen.findByText('18 lb')).toBeTruthy();
  });

  it('pain during the test puts him on hold and closes the test', async () => {
    await db.athletes.add(athlete('a1', 'Avery'));
    render(<ArmStrengthPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Avery Test/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Arm hurts' }));
    fireEvent.click(screen.getByRole('button', { name: /Stop & report/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Open hold/);
    expect((await db.concerns.toArray())[0]).toMatchObject({ kind: 'pain', blocking: true });
    expect(screen.queryByLabelText('Rotate back, throwing arm, pull 1')).toBeNull();
  });
});
