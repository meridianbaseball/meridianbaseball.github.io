import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PlanBoard } from '../src/components/PlanEditor';
import { OwnPlan } from '../src/components/OwnPlan';
import { choices, problem, saveLevel, saysThrowing, toBlocks, type LevelKey, type SavedLevel } from '../src/lib/planLevels';
import { armState, builtIn, sorePlan, stateFromFeel } from '../src/lib/soreness';
import { applyEdits } from '../src/plan/moves';
import { dayPlan } from '../src/plan/PlanPage';

const KEYS: LevelKey[] = ['3', '3pen', '4', '5'];
const D = '2027-01-13';
const at = (scale: number) => armState([{ date: D, scale, flag: '' }], null, D);
const own = (name: string, more = {}): SavedLevel => ({ say: 'Read me', steps: [{ title: 'Easy', note: '', items: [{ name, ...more }] }] });

describe('a changed number', () => {
  it('left alone, every number is the built-in plan, and it passes its own rules', () => {
    for (const k of KEYS) {
      expect(problem(k, builtIn(k))).toBeNull();
      expect(sorePlan({ ...stateFromFeel(k < '4' ? 'tired' : 'sore'), five: k === '5' }, k === '3pen' ? 'bullpen' : 'prep', { [k]: builtIn(k) })!.blocks).toEqual(sorePlan({ ...stateFromFeel(k < '4' ? 'tired' : 'sore'), five: k === '5' }, k === '3pen' ? 'bullpen' : 'prep')!.blocks);
    }
  });
  it('a 4 and a 5 are separate, and each 3 kind of day is too', () => {
    const levels = { '4': own('Swim'), '3pen': own('Yoga') };
    expect(JSON.stringify(sorePlan(at(6), 'prep', levels))).toContain('Swim');
    expect(JSON.stringify(sorePlan(at(9), 'prep', levels))).not.toContain('Swim');
    expect(JSON.stringify(sorePlan(at(4), 'bullpen', levels))).toContain('Yoga');
    expect(JSON.stringify(sorePlan(at(4), 'prep', levels))).not.toContain('Yoga');
  });
  it('throwing never shows at a 4 or 5, even from a saved copy', () => {
    for (const k of ['4', '5'] as const) {
      for (const n of ['Easy catch', '20 throws at 60 feet', 'Long toss', 'Light bullpen', 'Pulldowns']) {
        expect(problem(k, own(n))).toMatch(/no-throwing day/);
        expect(toBlocks(k, own(n))).toEqual([]);
      }
      expect(problem(k, own('Arm work', { how: 'Play easy catch for 5 minutes' }))).toMatch(/no-throwing/);
      expect(choices(k).map((x) => x.id)).not.toContain('easyCatch');
      expect(choices(k).map((x) => x.id)).toContain('easyCardio');
    }
    expect(saysThrowing('Lat pulldown')).toBe(false);
    expect(saysThrowing('No throwing')).toBe(false);
    expect(problem('4', own('Bridge', { how: 'Use the leg you throw with' }))).toBeNull();
    expect(problem('3', own('Easy catch'))).toBeNull();
  });
  it('the headline, two in a row, pain and the same sore spot stay out of reach', () => {
    const levels = { '3': own('Swim'), '3pen': own('Swim'), '4': own('Swim'), '5': own('Swim') };
    const twice = armState([{ date: '2027-01-12', scale: 6, flag: '' }, { date: D, scale: 6, flag: '' }], null, D);
    expect(sorePlan(twice, 'prep', levels)!.say[0]).toMatch(/athletic trainer before you throw/);
    expect(sorePlan(stateFromFeel('pain'), 'prep', levels)!.stop).toBe(true);
    const spot = armState([{ date: '2027-01-12', scale: 4, flag: '', areas: ['Elbow'] }, { date: D, scale: 4, flag: '', areas: ['Elbow'] }], null, D);
    expect(JSON.stringify(sorePlan(spot, 'bullpen', levels))).toMatch(/athletic trainer before you throw/);
    expect(JSON.stringify(sorePlan(spot, 'bullpen', levels))).not.toContain('Swim');
  });
  it('a 3 on a day off from throwing keeps no throwing, whatever the step is called', () => {
    const off = { on: false } as never;
    const lv = { '3': { say: '', steps: [{ title: 'Arm', note: '', items: [{ id: 'easyCatch' }, { id: 'openBooks' }] }] } };
    expect(dayPlan(at(4), 'prep', null, D, off, lv).plan.blocks.flatMap((b) => b.items.map((x) => x.id))).toEqual(['openBooks']);
  });
  it('his own plan says no throwing on a 4 or 5', () => {
    render(<OwnPlan lines={['Toss 20']} note="" sore />);
    expect(screen.getByText(/No throwing today at a 4 or 5/)).toBeTruthy();
    cleanup();
  });
});

// Just enough of the server for this page.
type R = Record<string, unknown>;
let t: Record<string, R[]>;
const sb = {
  auth: { getSession: async () => ({ data: { session: { user: { id: 'c1' } } } }) },
  rpc: async () => ({ data: 'team', error: null }),
  from: (name: string) => {
    let f = (_: R) => true; let one = false; let act = () => ({ data: null as unknown, error: null });
    act = () => { const h = (t[name] ?? []).filter((r) => f(r)); return { data: one ? h[0] ?? null : h.map((r) => ({ ...r })), error: null }; };
    const b: R = {
      select: () => b, order: () => b, maybeSingle: () => { one = true; return b; },
      eq: (k: string, v: unknown) => { const g = f; f = (r) => g(r) && r[k] === v; return b; },
      upsert: (v: R) => { act = () => { t[name] = [...t[name].filter((r) => ['level', 'section', 'exercise_id'].some((c) => r[c] !== v[c])), v]; return { data: null, error: null }; }; return b; },
      update: (v: R) => { act = () => { t[name].filter((r) => f(r)).forEach((r) => Object.assign(r, v)); return { data: null, error: null }; }; return b; },
      delete: () => { act = () => { t[name] = t[name].filter((r) => !f(r)); return { data: null, error: null }; }; return b; },
      then: (res: (x: unknown) => unknown) => Promise.resolve(act()).then(res),
    };
    return b;
  },
} as unknown as SupabaseClient;
const getClient = async () => sb;

describe('the page coaches edit', () => {
  beforeEach(() => {
    localStorage.clear();
    t = { plan_levels: [], exercise_videos: [], team_exercises: [], coaches: [{ user_id: 'c1', name: 'Coach Pine', is_owner: false }], players: [{ id: 'p1', first_name: 'Avery', last_name: 'Stone', trainer_program: [], trainer_note: '', active: true }] };
  });
  afterEach(() => cleanup());
  const card = async (name: string) => (await screen.findByText(name)).closest('details')!;

  it('changes a 4 for everyone, refuses throwing, and can go back to the original', async () => {
    const user = userEvent.setup();
    render(<PlanBoard getClient={getClient} />);
    const four = within(await card('Recovery day'));
    await user.click(four.getByRole('button', { name: 'Edit the 4' }));
    await user.click(four.getByRole('button', { name: 'Remove Easy bike or brisk walk' }));
    await user.selectOptions(four.getAllByLabelText('Add an exercise')[0], 'own');
    await user.type(four.getByLabelText('Name'), 'Easy catch');
    await user.click(four.getByRole('button', { name: 'Save for everyone' }));
    expect(four.getByRole('alert').textContent).toMatch(/no-throwing day/);
    expect(t.plan_levels).toHaveLength(0);
    await user.clear(four.getByLabelText('Name'));
    await user.type(four.getByLabelText('Name'), 'Pool walk');
    await user.click(four.getByRole('button', { name: 'Save for everyone' }));
    expect(await four.findByText(/Changed by Coach Pine/)).toBeTruthy();
    expect(four.getByText('Pool walk')).toBeTruthy();
    expect(t.plan_levels[0]).toMatchObject({ team_id: 'team', level: '4' });
    await user.click(four.getByRole('button', { name: 'Edit the 4' }));
    await user.click(four.getByRole('button', { name: 'Go back to the original' }));
    await user.click(four.getByRole('button', { name: 'Yes, put it back' }));
    await waitFor(() => expect(t.plan_levels).toHaveLength(0));
    expect(await four.findByText('Easy bike or brisk walk')).toBeTruthy();
  });

  it('follows the exercise list: a rename shows, a deleted move is gone, an added one can be picked', async () => {
    const e = (section: string, exercise_id: string, m: R) => ({ section, exercise_id, name: null, dose: '', added: false, removed: false, ...m });
    t.team_exercises = [e('all', 'openBooks', { name: 'Page turners' }), e('post', 'sleeperStretch', { removed: true }), e('post', 'own-x', { name: 'Wall slides', dose: '2 x 10', added: true }), e('throw', 'own-y', { name: 'Towel work', added: true })];
    const user = userEvent.setup();
    render(<PlanBoard getClient={getClient} />);
    const four = within(await card('Recovery day'));
    expect(await four.findByText('Page turners')).toBeTruthy();
    expect(within(await card('Easy catch')).queryByText('Sleeper stretch')).toBeNull();
    await user.click(four.getByRole('button', { name: 'Edit the 4' }));
    expect(four.queryAllByRole('option', { name: 'Towel work' })).toHaveLength(0);
    await user.selectOptions(four.getAllByLabelText('Add an exercise')[1], 'own-x');
    await user.click(four.getByRole('button', { name: 'Save for everyone' }));
    expect(await four.findByText('Wall slides')).toBeTruthy();
    expect(four.getByText('2 x 10')).toBeTruthy();
  });

  it('a new name and video typed on a 4 go to the shared exercise, and throwing still can\u2019t hide behind a new name', async () => {
    const user = userEvent.setup();
    render(<PlanBoard getClient={getClient} />);
    const four = within(await card('Recovery day'));
    await user.click(four.getByRole('button', { name: 'Edit the 4' }));
    await user.click(four.getByRole('button', { name: 'Edit Easy bike or brisk walk' }));
    await user.clear(four.getByLabelText('Name'));
    await user.type(four.getByLabelText('Name'), 'Long toss');
    await user.click(four.getByRole('button', { name: 'Save for everyone' }));
    expect(four.getByRole('alert').textContent).toMatch(/no-throwing day/);
    expect(t.team_exercises).toHaveLength(0);
    await user.clear(four.getByLabelText('Name'));
    await user.type(four.getByLabelText('Name'), 'Spin bike');
    await user.type(four.getByLabelText('YouTube link'), 'https://youtu.be/abcdefghijk');
    await user.click(four.getByRole('button', { name: 'Save for everyone' }));
    expect(await four.findByText('Spin bike')).toBeTruthy();
    expect(t.team_exercises).toMatchObject([{ section: 'all', exercise_id: 'easyCardio', name: 'Spin bike' }]);
    expect(t.exercise_videos).toMatchObject([{ exercise_id: 'easyCardio', url: 'https://youtu.be/abcdefghijk' }]);
  });

  it('the regular plan shows and changes the same list as the exercise page', async () => {
    const user = userEvent.setup();
    render(<PlanBoard getClient={getClient} />);
    const one = within(await card('Regular plan'));
    await user.click(await one.findByRole('button', { name: 'After you throw' }));
    await user.click(one.getByRole('button', { name: 'Delete Sleeper stretch' }));
    await waitFor(() => expect(t.team_exercises).toMatchObject([{ section: 'post', exercise_id: 'sleeperStretch', removed: true }]));
    await waitFor(() => expect(within(one.getByRole('list', { name: 'The plan' })).queryByText('Sleeper stretch')).toBeNull());
    await user.click(one.getByRole('button', { name: 'Add new exercise' }));
    await user.type(one.getByLabelText('Name'), 'Wall slides');
    await user.click(one.getByRole('button', { name: 'Save' }));
    expect(await within(one.getByRole('list', { name: 'The plan' })).findByText('Wall slides')).toBeTruthy();
  });

  it('an added exercise renamed or deleted on the exercise page follows into a sore day', () => {
    const lv = { '4': { say: '', steps: [{ title: 'Easy', note: '', items: [{ id: 'own-x', name: 'Wall slides' }, { id: 'openBooks' }] }] } };
    const row = { section: 'post' as const, exercise_id: 'own-x', name: 'Wall angels', dose: '', added: true, removed: false };
    const names = (r: typeof row) => applyEdits(sorePlan(at(6), 'prep', lv)!, [r], false).blocks[0].items.map((x) => x.name);
    expect(names(row)).toEqual(['Wall angels', 'Open books']);
    expect(names({ ...row, removed: true })).toEqual(['Open books']);
  });

  it('does not write over another coach', async () => {
    t.plan_levels = [{ level: '4', data: builtIn('4'), by_name: 'Coach Reed', updated_at: '2027-01-02' }];
    await expect(saveLevel(sb, '4', builtIn('4'), '2027-01-01')).rejects.toThrow(/Coach Reed changed this/);
  });

  it('gives one pitcher his own plan and ends it only after a second tap', async () => {
    const user = userEvent.setup();
    render(<PlanBoard getClient={getClient} />);
    const five = within(await card('Athletic trainer'));
    await user.selectOptions(await five.findByLabelText('Give a pitcher his own plan'), 'p1');
    await user.type(five.getByLabelText('What he does'), 'Upper body bike 10 min\nSeated band row 2x12');
    await user.click(five.getByRole('button', { name: 'Save his plan' }));
    expect(await five.findByText('1 on his own plan')).toBeTruthy();
    expect(t.players[0].trainer_program).toEqual(['Upper body bike 10 min', 'Seated band row 2x12']);
    await user.click(five.getByRole('button', { name: /he.s done/ }));
    expect(t.players[0].trainer_program).toHaveLength(2);
    await user.click(five.getByRole('button', { name: 'Yes, end his plan' }));
    await waitFor(() => expect(t.players[0].trainer_program).toEqual([]));
  });

  it('without the coach login it shows the plan and nothing to edit', async () => {
    render(<PlanBoard getClient={null} />);
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull();
    expect(screen.getAllByText('Easy bike or brisk walk').length).toBeGreaterThan(0);
  });
});
