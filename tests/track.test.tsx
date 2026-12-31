import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { boiseDate } from '../src/lib/bullpen';
import { pitcherProgress, saveStandards } from '../src/lib/progress';
import { ramp, repeats } from '../src/lib/ramp';
import { seedFictional } from '../src/lib/seed';
import { EX } from '../src/plan/plans';
import { SOURCES, WEEK_SOURCES } from '../src/plan/sources';
import { WEEK, dayWord, extrasOn, gaugesFor, regularDay, staffTarget, weekCounts } from '../src/lib/track';
import { planForRole, type Role } from '../src/plan/cycle';
import type { CheckIn, PitchRecord, PitchSession } from '../src/types';

const T = '2027-02-10';
const ck = (date: string, armScale: number | null, flag: '' | 'pain' = ''): CheckIn => ({ athleteId: 'x', date, at: `${date}T15:00:00Z`, armScale, flag, note: '' });
function prog(id: string, o: { mph?: number; effort?: string; targets?: number; n?: number }) {
  const s = { id: `s-${id}`, athleteId: id, date: T, startedAt: `${T}T15:00:00Z`, setup: { effort: o.effort ?? '100%' } } as unknown as PitchSession;
  const rows = Array.from({ length: o.n ?? 20 }, (_, i) => ({ sessionId: s.id, athleteId: id, date: T, pitchType: 'Fastball', call: i < (o.targets ?? 8) ? 'T' : 'O', mph: o.mph ?? null }) as unknown as PitchRecord);
  return pitcherProgress(id, [s], rows, []);
}

describe('the staff middle', () => {
  it('needs 6 pitchers for a staff middle', () => {
    const five = [1, 2, 3, 4, 5].map((i) => prog(`p${i}`, { targets: i * 2 }));
    expect(staffTarget(five)).toBeNull();
    expect(staffTarget([...five, prog('p6', { targets: 12 })])).toBe(35);
  });
});

describe('the road and a sore arm', () => {
  it('a 3 on a hard day or a 4 or 5 any day repeats the week', () => {
    expect([repeats('2027-01-13', 3), repeats('2027-01-16', 4), repeats('2027-01-12', 3), repeats('2027-01-12', 5), repeats('2027-01-13', 2), repeats('2027-01-13', null)]).toEqual([true, true, false, true, false, false]);
  });
  it('a pitcher who falls behind is never rushed: he opens with a shorter count', () => {
    const pens = ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23'];
    const r = ramp({ today: '2027-01-25', penDays: pens, painDays: [], heldDays: ['2027-01-13'], stopped: false });
    expect(r.behind).toBe(1);
    expect(r.why).toMatch(/opens the season at about 45 pitches, not 55/);
  });
});

describe('what a day looks like', () => {
  const roles: Role[] = ['bullpen', 'strength', 'recover', 'prep', 'off'];
  const D = '2027-02-08';
  it('only a good arm gets the regular day; a tired, sore or painful one keeps its own', () => {
    for (const x of [true, false]) for (const r of roles) for (const feel of ['tired', 'sore', 'pain'] as const) {
      expect(regularDay(planForRole(feel, r), x, r, feel, { pct: 100, week: 8 }, D)).toEqual({ plan: planForRole(feel, r), focus: null });
    }
  });
  it('everyone has the same week: six throwing days, full arm strength twice', () => {
    for (const x of [true, false]) expect(weekCounts(x)).toEqual({ throwing: 6, armCare: 6, strength: 2 });
  });
  it('velocity extras add only pivot pickoffs on easy days and pulldowns on a Saturday', () => {
    const ids = (x: boolean) => WEEK.map(([d, r]) => regularDay(planForRole('good', r), x, r, 'good', { pct: 95, week: 7 }, d).plan.blocks.flatMap((b) => b.items.map((i) => i.id)));
    const [on, off] = [ids(true), ids(false)];
    expect(on.map((d, i) => d.filter((x) => !off[i].includes(x)))).toEqual([['pivotPickoff'], ['pivotPickoff'], [], [], ['pivotPickoff'], ['catchPlay', 'pulldowns'], []]);
  });
  it('an old velocity pick keeps the extras; every other old focus is the regular plan', () => {
    expect((['velo', 'arm', 'command', 'arsenal'] as const).map((main) => extrasOn({ main }))).toEqual([true, false, false, false]);
    expect(extrasOn(null)).toBe(false);
  });
  it('every item in the plan has a source, and links are https', () => {
    for (const id of Object.keys(EX)) expect(SOURCES[id], id).toBeTruthy();
    for (const x of [...Object.values(SOURCES), ...WEEK_SOURCES.map(([, y]) => y)]) { expect(x.text.length).toBeGreaterThan(20); if (x.url) expect(x.url).toMatch(/^https:/); if (x.kind === 'study' || x.kind === 'muscle') expect(x.url).toBeTruthy(); }
  });
  it('throws six days a week from the first step', () => {
    for (const week of [0, 2, 4]) expect(weekCounts(true, { pct: 85, week }).throwing).toBe(6);
  });
  it('the strip names the kind of throwing', () => {
    expect(dayWord('bullpen', '2027-01-09', { pct: 80, week: 1 })).toBe('Bullpen');
    expect(dayWord('bullpen', '2027-02-13', { pct: 90, week: 6 })).toBe('Hard');
    expect(dayWord('bullpen', '2027-02-20', { pct: 95, week: 7 })).toBe('Hard');
    expect(dayWord('bullpen', '2027-02-24', { pct: 100, week: 8 })).toBe('Hard');
    expect(dayWord('strength', D, null)).toBe('Catch');
  });
});

describe('screens', () => {
  beforeEach(async () => { await clearAll(db); await seedFictional(db); saveStandards({ varsity: 76, starter: null }); });
  afterEach(() => { cleanup(); window.location.hash = ''; saveStandards({ varsity: null, starter: null }); });

  it('his page names the plan he is on, and one switch turns on velocity extras', async () => {
    const today = boiseDate();
    const a = (await db.athletes.toArray())[0];
    window.location.hash = `#/athlete/${encodeURIComponent(a.id)}`;
    render(<App />);
    const panel = within(await screen.findByRole('region', { name: 'His plan' }));
    expect(panel.getByText('Regular plan')).toBeTruthy();
    panel.getByRole('switch', { name: 'Velocity extras' }).click();
    await waitFor(async () => expect((await db.athletes.get(a.id))?.track).toMatchObject({ main: 'velo' }));
    await db.checkins.bulkAdd([{ ...ck(today, 3), athleteId: a.id }]);
    expect(await panel.findByText('Sore arm plan')).toBeTruthy();
    await db.checkins.bulkAdd([ck(today, null, 'pain')].map((c) => ({ ...c, at: `${today}T16:00:00Z`, athleteId: a.id })));
    expect(await panel.findByText(/Pain today/)).toBeTruthy();
    cleanup();
    window.location.hash = '#/focus';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'The plan' })).toBeTruthy();
    expect(await screen.findByText(/^On for/)).toBeTruthy();
    const g = await gaugesFor(db, a.id, today);
    expect(g.map((x) => [x.id, x.value, x.note])).toEqual([['velo', null, 'No radar yet'], ['command', null, 'No called pitches yet'], ['arm', null, 'Pain or restriction'], ['weight', null, 'Needs Test day']]);
  });
});
