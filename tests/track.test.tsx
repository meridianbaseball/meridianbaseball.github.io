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
import { WEEK, dayWord, gaugesFor, regularDay, staffTarget, weekCounts } from '../src/lib/track';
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
    for (const r of roles) for (const feel of ['tired', 'sore', 'pain'] as const) {
      expect(regularDay(planForRole(feel, r), r, feel, { pct: 100, week: 8 }, D)).toEqual({ plan: planForRole(feel, r), focus: null });
    }
  });
  it('everyone has the same week: six throwing days, full arm strength twice', () => {
    expect(weekCounts()).toEqual({ throwing: 6, armCare: 6, strength: 2 });
  });
  it('a pitcher saved with the old velocity extras gets the same plan as everyone, with no pulldowns or pickoffs', () => {
    expect(JSON.stringify(WEEK.map(([d, r]) => regularDay(planForRole('good', r), r, 'good', { pct: 95, week: 7 }, d).plan))).not.toMatch(/pulldown|pickoff/i);
  });
  it('every item in the plan has a source, and links are https', () => {
    for (const id of Object.keys(EX)) expect(SOURCES[id], id).toBeTruthy();
    for (const x of [...Object.values(SOURCES), ...WEEK_SOURCES.map(([, y]) => y)]) { expect(x.text.length).toBeGreaterThan(20); if (x.url) expect(x.url).toMatch(/^https:/); if (x.kind === 'study' || x.kind === 'muscle') expect(x.url).toBeTruthy(); }
  });
  it('throws six days a week from the first step', () => {
    for (const week of [0, 2, 4]) expect(weekCounts({ pct: 85, week }).throwing).toBe(6);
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

  it('his page names the sore arm plan only when he is on it, and has no switches', async () => {
    const today = boiseDate();
    const a = (await db.athletes.toArray())[0];
    window.location.hash = `#/athlete/${encodeURIComponent(a.id)}`;
    render(<App />);
    await screen.findByRole('tablist', { name: 'His week' });
    expect(screen.queryByRole('region', { name: 'His plan' })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    await db.checkins.bulkAdd([{ ...ck(today, 3), athleteId: a.id }]);
    expect(await screen.findByText('Sore arm plan')).toBeTruthy();
    await db.checkins.bulkAdd([ck(today, null, 'pain')].map((c) => ({ ...c, at: `${today}T16:00:00Z`, athleteId: a.id })));
    expect(await screen.findByText(/Pain today/)).toBeTruthy();
    cleanup();
    window.location.hash = '#/focus';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'The plan' })).toBeTruthy();
    expect(screen.queryByText('Velocity extras')).toBeNull();
    const g = await gaugesFor(db, a.id, today);
    expect(g.map((x) => [x.id, x.value, x.note])).toEqual([['velo', null, 'No radar yet'], ['command', null, 'No called pitches yet'], ['arm', null, 'Pain or restriction'], ['weight', null, 'Needs Test day']]);
  });
});
