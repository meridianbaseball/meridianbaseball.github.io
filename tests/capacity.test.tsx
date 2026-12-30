import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll, exportAll, importAll } from '../src/lib/backup';
import {
  bandReading,
  bestFit,
  fastballNear,
  fitRecords,
  jumpPower,
  latestFull,
  ols,
  percentiles,
  placeRows,
  staffBall,
  segmentRows,
  type CapacityTest,
} from '../src/lib/capacity';
import type { Athlete, PitchRecord, PitchSession } from '../src/types';

function test(athleteId: string, date: string, over: { weightLb?: number | null; heightIn?: number; ballLb?: number; medBallMph?: number; broadJumpIn?: number; teeEv?: number } = {}): CapacityTest {
  const { medBallMph = 30, broadJumpIn = 96, teeEv, ...rest } = over;
  return {
    id: `${athleteId}:${date}`, athleteId, date, weightLb: 170, heightIn: 72, ballLb: 6,
    jumpIn: [broadJumpIn - 2, broadJumpIn, null], mbThrowSide: [medBallMph - 1, medBallMph, null], mbGloveSide: [null, null, null], strideMph: [null, null, null],
    teeEvMph: teeEv ? [teeEv, null, null] : undefined, note: '', updatedAt: '', ...rest,
  };
}

function pen(athleteId: string, date: string, mph: number[], effort = '100%'): { s: PitchSession; ps: PitchRecord[] } {
  const id = `${athleteId}-${date}`;
  const s = {
    id, athleteId, date, groupId: null, lane: 1, radar: true, setup: { rubber: '', start: '', surface: 'mound', distance: '', effort },
    planned: [], status: 'finished', stopped: false, source: 'live', note: '', startedAt: date + 'T10:00:00Z', finishedAt: null,
  } as PitchSession;
  const ps = mph.map((m, i) => ({ id: `${id}:${i + 1}`, sessionId: id, athleteId, date, seq: i + 1, pitchType: 'Fastball', call: 'Z', mph: m, source: 'live', at: date }) as PitchRecord);
  return { s, ps };
}

describe('capacity math', () => {
  it('jump power is weight times jump in feet', () => {
    expect(jumpPower({ weightLb: 180, jumpIn: [90, 96, null] })).toBe(1440);
    expect(jumpPower({ weightLb: null, jumpIn: [96] })).toBeNull();
  });

  it('percentiles run 0 to 1 and share ties', () => {
    expect(percentiles([1, 2, 3])).toEqual([0, 0.5, 1]);
    expect(percentiles([5, 5, 9])).toEqual([0.25, 0.25, 1]);
  });

  it('staff ball is the most used weight', () => {
    expect(staffBall([test('a', '2027-01-10'), test('b', '2027-01-10'), test('c', '2027-01-10', { ballLb: 8 })])).toBe(6);
  });

  it('ols recovers an exact line', () => {
    const b = ols([[1], [2], [3], [4]], [5, 7, 9, 11])!;
    expect(b[0]).toBeCloseTo(3);
    expect(b[1]).toBeCloseTo(2);
  });

  it('fastball counts only full effort bullpens inside the window', () => {
    const a = pen('a', '2027-02-10', [78, 80]);
    const easy = pen('a', '2027-02-12', [85], '80%');
    const far = pen('a', '2027-06-01', [88]);
    const fb = fastballNear('a', '2027-02-01', [a.s, easy.s, far.s], [...a.ps, ...easy.ps, ...far.ps]);
    expect(fb?.mph).toBe(80);
    expect(fastballNear('a', '2026-10-01', [a.s], a.ps)).toBeNull();
  });

  it('needs 8 full records before places, and calls out a fastball far below the engine', () => {
    const ids = 'abcdefghij'.split('');
    const tests: CapacityTest[] = [];
    const sessions: PitchSession[] = [];
    const pitches: PitchRecord[] = [];
    ids.forEach((id, i) => {
      tests.push(test(id, '2027-02-01', { medBallMph: 25 + i, weightLb: 150 + i * 5, broadJumpIn: 85 + i }));
      // Fastball follows engine, except "j" (strongest) throws slowest.
      const p = pen(id, '2027-02-05', [id === 'j' ? 66 : 70 + i]);
      sessions.push(p.s); pitches.push(...p.ps);
    });
    const seven = latestFull(ids.slice(0, 7), tests, sessions, pitches);
    expect(placeRows(seven)).toEqual([]);
    const rows = placeRows(latestFull(ids, tests, sessions, pitches));
    expect(rows).toHaveLength(10);
    const j = rows.find((r) => r.athleteId === 'j')!;
    expect(j.enginePlace).toBe(1);
    expect(j.reading).toBe('below');
    expect(rows.find((r) => r.athleteId === 'e')!.reading).toBe('inline');
  });

  it('a different ball is never compared', () => {
    const tests = [test('a', '2027-02-01'), test('b', '2027-02-01'), test('c', '2027-02-01', { ballLb: 10 })];
    const ps = ['a', 'b', 'c'].map((id) => pen(id, '2027-02-02', [75]));
    const full = latestFull(['a', 'b', 'c'], tests, ps.map((p) => p.s), ps.flatMap((p) => p.ps));
    expect([...full.keys()].sort()).toEqual(['a', 'b']);
  });

  it('fits only at 40 records and reads against the band', () => {
    const tests: CapacityTest[] = [];
    const sessions: PitchSession[] = [];
    const pitches: PitchRecord[] = [];
    for (let i = 0; i < 40; i++) {
      const id = `p${i}`;
      const mb = 20 + (i % 20);
      tests.push(test(id, '2027-02-01', { medBallMph: mb, weightLb: 140 + ((i * 7) % 60), heightIn: 66 + ((i * 3) % 10) }));
      const p = pen(id, '2027-02-05', [50 + mb + ((i % 3) - 1)]);
      sessions.push(p.s); pitches.push(...p.ps);
    }
    expect(bestFit(fitRecords(tests.slice(0, 39), sessions, pitches))).toBeNull();
    const rows = fitRecords(tests, sessions, pitches);
    const fit = bestFit(rows)!;
    expect(fit.n).toBe(40);
    expect(fit.measures).toContain('medBall');
    expect(fit.looMiss).toBeLessThan(1.5);
    const slow = { test: test('x', '2027-02-01', { medBallMph: 35 }), fb: { mph: 70, date: '2027-02-05', effort: '100%', readings: 1 } };
    expect(bandReading(fit, slow)).toBe('below');
  });
});

describe('body segments', () => {
  it('places each segment among pitchers who did the tests and names the lowest as priority', () => {
    const ids = 'abcdefgh'.split('');
    const tests = ids.map((id, i) => ({
      ...test(id, '2027-01-06', { medBallMph: 25 + i, broadJumpIn: 85 + i }),
      // "a" has the best chin-ups and push-ups but the weakest legs and torso.
      chinUps: [id === 'a' ? 20 : i], pushUps: [id === 'a' ? 50 : 10 + i], singleL: [60 + i], singleR: [58 + i],
    }));
    tests.push({ ...test('a', '2026-11-01', { broadJumpIn: 80 }) });
    const rows = segmentRows(ids, tests);
    const a = rows.find((r) => r.athleteId === 'a')!;
    expect(a.segments.arms?.place).toBe(1);
    expect(a.segments.legs?.place).toBe(8);
    expect(a.priority).toBe('legs');
    expect(a.legGap).toBe(2);
    expect(a.results.find((x) => x.test.key === 'jump')).toMatchObject({ value: 85, before: 80, place: 8, of: 8 });
  });

  it('gives no places until 8 pitchers did a test', () => {
    const rows = segmentRows(['a', 'b'], [test('a', '2027-01-06'), test('b', '2027-01-06')]);
    expect(rows).toHaveLength(2);
    expect(rows[0].segments).toEqual({});
    expect(rows[0].priority).toBeNull();
  });
});

describe('capacity page', () => {
  beforeEach(async () => { await clearAll(db); });
  afterEach(() => cleanup());

  const athlete = (id: string, first: string, staff = false): Athlete => ({
    id, firstName: first, lastName: 'Test', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '',
    throws: 'R', positions: [], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, staff, archived: false, createdAt: '', updatedAt: '',
  });

  it('shows places from Test day results and keeps a coach profile out of them', async () => {
    const ids = 'abcdefgh'.split('');
    await db.athletes.bulkAdd([...ids.map((id) => athlete(id, `P${id}`)), athlete('coach', 'Coach', true)]);
    for (const [i, id] of ids.entries()) {
      await db.tests.add(test(id, '2027-02-01', { medBallMph: 25 + i, weightLb: 150 + i * 5, broadJumpIn: 85 + i }));
      const p = pen(id, '2027-02-05', [70 + i]);
      await db.sessions.add(p.s); await db.pitches.bulkAdd(p.ps);
    }
    await db.tests.add(test('coach', '2027-02-01', { medBallMph: 40, weightLb: 245, broadJumpIn: 75 }));
    window.location.hash = '#/capacity';
    render(<App />);
    await screen.findByRole('heading', { name: 'Velocity capacity' });
    expect(await screen.findByText(/Places among the 8 pitchers/)).toBeTruthy();
    const fbTable = screen.getByText(/Places among the 8 pitchers/).parentElement!.querySelector('table')!;
    expect(within(fbTable).getAllByRole('row')).toHaveLength(9);
    expect(screen.getByRole('heading', { name: 'Body segments' })).toBeTruthy();
    expect(screen.getByText('Coach profiles (dry run)')).toBeTruthy();
    expect(screen.getByText(/Med ball 40 mph with a 6 lb ball \(would be 1st of 9\)/)).toBeTruthy();
  });

  it('says how many full records are still needed', async () => {
    await db.athletes.add(athlete('a1', 'Solo'));
    window.location.hash = '#/capacity';
    render(<App />);
    expect(await screen.findByText(/0 of the 8 pitchers needed/)).toBeTruthy();
  });

  it('Test day takes an optional tee exit speed', async () => {
    await db.athletes.add(athlete('a1', 'Solo'));
    window.location.hash = '#/tests?p=a1';
    render(<App />);
    const user = userEvent.setup();
    const box = await screen.findByLabelText('Swings, attempt 1');
    await user.type(box, '78');
    await user.tab();
    await waitFor(async () => expect((await db.tests.toArray())[0]?.teeEvMph?.[0]).toBe(78));
    const json = await exportAll(db);
    await clearAll(db);
    await importAll(db, json);
    expect((await db.tests.toArray())[0].teeEvMph?.[0]).toBe(78);
  });

  it('Test day takes the segment tests and the shoulder screen mark', async () => {
    await db.athletes.add(athlete('a1', 'Solo'));
    window.location.hash = '#/tests?p=a1';
    render(<App />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Left leg, attempt 1'), '62');
    await user.type(screen.getByLabelText('Chin-ups'), '9');
    await user.type(screen.getByLabelText('Left side down'), '75');
    await user.click(screen.getByLabelText('Done'));
    await user.tab();
    await waitFor(async () => {
      const t = (await db.tests.toArray())[0];
      expect(t?.singleL?.[0]).toBe(62);
      expect(t?.chinUps?.[0]).toBe(9);
      expect(t?.plankL?.[0]).toBe(75);
      expect(t?.shoulderScreen).toBe(true);
    });
  });
});
