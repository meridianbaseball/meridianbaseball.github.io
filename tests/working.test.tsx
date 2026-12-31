import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { boiseDate, playerCode } from '../src/lib/bullpen';
import { seedFictional } from '../src/lib/seed';
import { stateFromFeel } from '../src/lib/soreness';
import { helperLink, helperList } from '../src/lib/sync';
import { DRILL_STEP, nextWorking, withDrill } from '../src/lib/working';
import { catchPlan } from '../src/lib/track';
import { planForRole } from '../src/plan/cycle';
import type { DayDrill } from '../src/types';

const ball: DayDrill = { id: 'rocker', name: 'Rocker throws', how: 'x', dose: '3 to 5 throws', throws: true };
const noBall: DayDrill = { ...ball, id: '', name: 'Wall holds', throws: false };
const titles = (p: { blocks: Array<{ title: string }> }) => p.blocks.map((b) => b.title);
const good = stateFromFeel('good');

describe('what he is working on', () => {
  it('keeps one thing at a time and moves the last one to his history', () => {
    const a = nextWorking(null, { what: ' Tempo ', cue: 'Slow, then go', drill: ball }, '2027-01-04');
    expect(a).toMatchObject({ what: 'Tempo', from: '2027-01-04', log: [] });
    const cue = nextWorking(a, { what: 'Tempo', cue: 'Breathe', drill: null }, '2027-01-10');
    expect(cue).toMatchObject({ cue: 'Breathe', from: '2027-01-04', log: [] });
    const off = nextWorking(cue, { what: '', cue: '', drill: null }, '2027-01-20');
    expect(off).toMatchObject({ what: '', cue: '', drill: null, log: [{ what: 'Tempo', from: '2027-01-04', to: '2027-01-20' }] });
    // A typo fixed the same day is not history.
    expect(nextWorking(a, { what: 'Tempo out front', cue: '', drill: null }, '2027-01-04').log).toEqual([]);
  });

  it('the drill is one step before he throws, and only on the regular plan', () => {
    const day = planForRole('good', 'prep');
    expect(titles(withDrill(day, good, 'prep', ball))).toEqual(['Warm up', DRILL_STEP, 'Throw', 'After you throw']);
    expect(withDrill(day, good, 'prep', ball).blocks[1].note).toMatch(/not extra/);
    for (const feel of ['tired', 'sore', 'pain'] as const) expect(titles(withDrill(planForRole(feel, 'prep'), stateFromFeel(feel), 'prep', ball))).not.toContain(DRILL_STEP);
    expect(titles(withDrill(day, { ...good, stage: 'back' }, 'prep', noBall))).not.toContain(DRILL_STEP);
    expect(withDrill(planForRole('good', 'off'), good, 'off', noBall).blocks).toEqual([]);
    expect(withDrill(day, good, 'prep', null)).toBe(day);
  });

  it('a throwing drill never shows on a day without throwing', () => {
    const rest = catchPlan('prep', { on: false } as never);
    expect(titles(withDrill(rest, good, 'prep', ball))).toEqual(['Arm work']);
    expect(titles(withDrill(rest, good, 'prep', noBall))).toEqual([DRILL_STEP, 'Arm work']);
  });
});

describe('on the charting screen', () => {
  beforeEach(async () => { await clearAll(db); localStorage.clear(); await seedFictional(db); });
  afterEach(() => { cleanup(); window.location.hash = ''; });

  it('a coach sets it while charting, and it is there on his page and for helpers', async () => {
    const user = userEvent.setup();
    const a = (await db.athletes.toArray()).find((x) => !x.staff && !x.archived)!;
    localStorage.setItem('chart.active', a.id);
    window.location.hash = '#/chart';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Add what he.s working on/ }));
    await user.type(screen.getByLabelText('Working on, one thing'), 'Direction to the plate');
    await user.type(screen.getByLabelText('Cue to give him'), 'Belt buckle to the glove');
    await user.click(within(screen.getByRole('region', { name: 'Working on' })).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Belt buckle to the glove')).toBeTruthy();
    await waitFor(async () => expect((await db.athletes.get(a.id))!.working?.what).toBe('Direction to the plate'));

    const all = await db.athletes.toArray();
    expect(helperList(all).find(([c]) => c === playerCode(a.id))?.slice(2)).toEqual(['Direction to the plate', 'Belt buckle to the glove']);
    // Never inside the link itself.
    const r = helperLink('https://example.test/', 'k', all).split('&r=')[1].replace(/-/g, '+').replace(/_/g, '/');
    expect(atob(r)).not.toMatch(/Direction/);

    cleanup();
    window.location.hash = `#/athlete/${encodeURIComponent(a.id)}`;
    render(<App />);
    expect(await screen.findByText('Direction to the plate')).toBeTruthy();
    expect(boiseDate()).toBe((await db.athletes.get(a.id))!.working!.from);
    await user.click(screen.getByRole('button', { name: /He.s got it/ }));
    expect(await screen.findByText('Add one thing and a cue')).toBeTruthy();
    expect((await db.athletes.get(a.id))!.working?.what).toBe('');
  });
});
