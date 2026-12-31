import { askStart } from '../src/lib/program';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { seedFictional } from '../src/lib/seed';
import { boiseDate } from '../src/lib/bullpen';
import { OFFSEASON_BASE, addDays, calendarCap, daysBetween, legalMax, readiness, roadmap, stepUp, weekPlan, type ReadinessInput } from '../src/lib/readiness';
import type { OtherThrows, PitchRecord, PitchSession } from '../src/types';

const A = 'fic-1';

function outing(date: string, n: number, stopped = false): { s: PitchSession; p: PitchRecord[] } {
  const id = `${A}-${date}`;
  const s = { id, athleteId: A, date, groupId: null, lane: 1, radar: false, setup: { rubber: '', start: '', surface: 'Mound', distance: '', effort: '' }, planned: [], status: 'finished', stopped, source: 'live', note: '', startedAt: date, finishedAt: date } as PitchSession;
  const p = Array.from({ length: n }, (_, i) => ({ id: `${id}:${i + 1}`, sessionId: id, athleteId: A, date, seq: i + 1, pitchType: 'FB', call: 'Z', mph: null, source: 'live', at: date }) as PitchRecord);
  return { s, p };
}
function catchDay(date: string): OtherThrows { return { athleteId: A, date, kind: 'catch', count: 0, note: '', at: date }; }

function input(today: string, outs: Array<[string, number, boolean?]>, catches: string[] = [], extra: Partial<ReadinessInput> = {}): ReadinessInput {
  const built = outs.map(([d, n, st]) => outing(d, n, st));
  return { today, team: 'Varsity', sessions: built.map((b) => b.s), pitches: built.flatMap((b) => b.p), other: catches.map(catchDay), checkins: [], concerns: [], intakes: [], ...extra };
}

describe('readiness rules', () => {
  it('uses the IDHSAA 2027 game limits by date', () => {
    expect(legalMax('Varsity', '2027-03-10')).toBe(88);
    expect(legalMax('Varsity', '2027-04-02')).toBe(110);
    expect(legalMax('Sub-varsity', '2027-04-01')).toBe(70);
    expect(legalMax('Sub-varsity', '2027-05-01')).toBe(85);
  });

  it('steps up slowly while short and the calendar caps January', () => {
    expect(stepUp(0)).toBe(20);
    expect(stepUp(20)).toBe(25);
    expect(stepUp(40)).toBe(50);
    expect(calendarCap('2027-01-05')).toBe(20);
    expect(calendarCap('2027-03-08')).toBe(55);
    expect(daysBetween(55)).toBe(4);
  });

  it('builds from what he actually threw in the last 14 days', () => {
    const r = readiness(input('2027-01-20', [['2027-01-12', 25], ['2027-01-16', 25]], ['2027-01-14', '2027-01-15', '2027-01-18']));
    expect(r.built).toBe(25);
    expect(r.state).toBe('building');
    expect(r.next).toEqual({ date: '2027-01-20', pitches: 30 });
    expect(r.roadmap.at(-1)!.pitches).toBe(110);
    // Never past 88 before April 2.
    expect(r.roadmap.filter((m) => m.date < '2027-04-02').every((m) => m.pitches <= 88)).toBe(true);
    expect(r.fullBy! >= '2027-04-02').toBe(true);
  });

  it('pain at check-in stops the build instead of lowering a number', () => {
    const r = readiness(input('2027-01-20', [['2027-01-16', 25]], [], { checkins: [{ athleteId: A, date: '2027-01-20', at: '2027-01-20T15:00', armScale: 6, flag: 'pain', note: '' }] }));
    expect(r.state).toBe('stopped');
    expect(r.next).toBeNull();
    expect(r.week.every((d) => d.kind === 'stop')).toBe(true);
  });

  it('an open concern stops it too', () => {
    const r = readiness(input('2027-01-20', [['2027-01-16', 25]], [], { concerns: [{ athleteId: A, date: '2027-01-18', at: '', kind: 'pain', blocking: true, note: '', sessionId: null, followUpDate: '', followUpDoneAt: null, followUpNote: '', resolvedAt: null, resolvedNote: '' }] }));
    expect(r.state).toBe('stopped');
  });

  it('holds instead of stepping up after missed time or too few throwing days', () => {
    const missed = readiness(input('2027-02-02', [['2027-01-20', 30]], ['2027-01-31', '2027-02-01', '2027-02-02']));
    expect(missed.state).toBe('holding');
    expect(missed.next!.pitches).toBe(25); // repeats 30, capped by that week's lighter calendar row
    const thin = readiness(input('2027-01-20', [['2027-01-16', 25]]));
    expect(thin.state).toBe('holding');
    expect(thin.next!.pitches).toBe(25);
  });

  it('stopped cards do not count toward the build', () => {
    const r = readiness(input('2027-01-20', [['2027-01-16', 20, true]]));
    expect(r.built).toBe(0);
    expect(r.state).toBe('catch-play');
  });

  it('logged outings count, and full length is reached at the level limit', () => {
    const base = input('2027-04-20', [], ['2027-04-16', '2027-04-18', '2027-04-19']);
    base.other.push({ athleteId: A, date: '2027-04-15', kind: 'outing', count: 112, note: 'Game', at: '' });
    const r = readiness(base);
    expect(r.state).toBe('full');
  });

  it('a week plan puts recovery after the outing and light catch the day before', () => {
    const w = weekPlan('2027-01-18', '2027-01-20', '2027-01-16', 30);
    expect(w.find((d) => d.date === '2027-01-20')!.text).toContain('30 pitches');
    expect(w.find((d) => d.date === '2027-01-19')!.kind).toBe('light');
    expect(w.find((d) => d.date === '2027-01-21')!.kind).toBe('recovery');
  });

  it('roadmap dates move forward and sizes only go up', () => {
    const road = roadmap('2027-01-04', 0, 'Sub-varsity', 85);
    for (let i = 1; i < road.length; i++) {
      expect(road[i].date > road[i - 1].date).toBe(true);
      expect(road[i].pitches > road[i - 1].pitches).toBe(true);
    }
    expect(road.at(-1)!.pitches).toBe(85);
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  });
});

describe('the staff\u2019s offseason starting point', () => {
  it('starts a pitcher with nothing recorded at two 20-pitch bullpens a week, and real records replace it', () => {
    const r = readiness(input('2027-01-07', [], [], { assume: OFFSEASON_BASE }));
    expect(r.assumed).toBe(true);
    expect(r.built).toBe(20);
    expect(r.builtDate).toBe('2027-01-06');
    expect(r.state).not.toBe('catch-play');
    expect(r.reasons[0]).toMatch(/two 20-pitch bullpens/);
    const real = readiness(input('2027-01-07', [['2027-01-06', 30]], [], { assume: OFFSEASON_BASE }));
    expect(real.assumed).toBe(false);
    expect(real.built).toBe(30);
    const hurt = readiness(input('2027-01-07', [], [], { assume: OFFSEASON_BASE, checkins: [{ athleteId: A, date: '2027-01-07', at: '2027-01-07T15:00:00Z', flag: 'pain', note: '' }] }));
    expect(hurt.state).toBe('stopped');
  });
});

describe('throwing program page', () => {
  beforeEach(async () => { await clearAll(db); await seedFictional(db); });
  afterEach(() => { cleanup(); window.location.hash = ''; });

  it('asks once when he is new, not when he has bullpens, and again after more than 2 weeks with nothing recorded', () => {
    const T = '2027-01-20';
    expect(askStart(null, [], 0, T, false)).toEqual({ why: 'new' });
    expect(askStart(null, ['2027-01-19'], 0, T, false)).toEqual({ why: 'new' });
    expect(askStart(null, ['2027-01-06'], 1, T, false)).toBeNull();
    expect(askStart(null, ['2027-01-05'], 1, T, false)).toEqual({ why: 'gap', since: '2027-01-05' });
    const t = { main: 'command' as const, second: null, log: [] };
    expect(askStart({ ...t, okOn: '2027-01-10' }, ['2026-12-10'], 3, T, false)).toBeNull();
    expect(askStart({ ...t, start: { level: 'some', from: '2027-01-12' } }, [], 0, T, false)).toBeNull();
    expect(askStart(null, [], 0, T, true)).toBeNull();
  });

  it('lists every pitcher, and one tap starts a late one with catch first, keeping his other settings', async () => {
    const first = (await db.athletes.filter((a) => !a.staff).toArray())[0];
    await db.athletes.update(first.id, { track: { main: 'velo', second: null, log: [] } });
    for (const t of [db.pitches, db.sessions, db.otherThrows]) await t.clear();
    window.location.hash = '#/program';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Throwing program' })).toBeTruthy();
    const row = await waitFor(() => { const x = [...document.querySelectorAll<HTMLElement>('details.prog')].find((d) => d.querySelector(`a[href="#/athlete/${encodeURIComponent(first.id)}"]`)); expect(x).toBeTruthy(); return within(x!); });
    row.getByRole('button', { name: /barely thrown for a month/ }).click();
    await waitFor(async () => expect((await db.athletes.get(first.id))!.track).toMatchObject({ main: 'velo', second: null, log: [], start: { level: 'none', from: boiseDate() }, okOn: boiseDate() }));
    expect(await screen.findByText(/catch 3 days, 25 throws out to 60 feet/)).toBeTruthy();
    // Answered once, so it stops asking; the others still do.
    expect(row.queryByText('Where does he start?')).toBeNull();
    expect(screen.getAllByText('Where does he start?').length).toBeGreaterThan(0);
    // Bullpens ask one more thing before anything is saved.
    row.getByRole('button', { name: /thrown bullpens off a mound/ }).click();
    const more = within(await screen.findByRole('group', { name: 'Most pitches in one bullpen' }));
    expect((await db.athletes.get(first.id))!.track!.start!.level).toBe('none');
    more.getByRole('button', { name: 'About 25' }).click();
    await waitFor(async () => expect((await db.athletes.get(first.id))!.track!.start).toEqual({ level: 'pens', from: boiseDate(), pitches: 25 }));
    row.getByRole('button', { name: 'Put him on the team schedule instead' }).click();
    await waitFor(async () => expect((await db.athletes.get(first.id))!.track!.start).toBeNull());
  });

  it('his page links to the program, which opens him and saves throwing that was not charted', async () => {
    const first = (await db.athletes.filter((a) => !a.staff).toArray())[0];
    window.location.hash = `#/program?p=${encodeURIComponent(first.id)}`;
    render(<App />);
    const { default: userEvent } = await import('@testing-library/user-event');
    const u = userEvent.setup();
    const row = within(await waitFor(() => { const x = document.querySelector<HTMLElement>('details.prog[open]'); expect(x).toBeTruthy(); return x!; }));
    await u.type(row.getByLabelText('Pitches'), '22');
    await u.click(row.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await db.otherThrows.where('athleteId').equals(first.id).toArray()).some((o) => o.kind === 'outing' && o.count === 22 && o.date === boiseDate())).toBe(true));
  });
});

describe('roadmap after a bigger outing than the calendar allows', () => {
  it('never lists a step below what he has already thrown', () => {
    const r = readiness(input('2026-12-19', [['2026-12-15', 30]], ['2026-12-16', '2026-12-17', '2026-12-18']));
    expect(r.next!.pitches).toBe(20); // December calendar row
    expect(r.roadmap.slice(1).every((m) => m.pitches > 30)).toBe(true);
  });
});
