import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PlayerSavvy, SavvyPanel, useMySavvy } from '../src/components/Savvy';
import { SavvyCoach, SavvyForPlayer } from '../src/components/SavvyCoach';
import { answer, needed, onTest, todays } from '../src/lib/savvy';
import { mkQ, savvyServer } from './savvyServer';

const now = new Date('2027-01-05T18:00:00Z');
afterEach(() => cleanup());

describe('what comes up today', () => {
  it('is ten at most: missed ones that are due, then new ones, and never one not in use', () => {
    const all = [...Array.from({ length: 14 }, (_, i) => mkQ(i + 1)), mkQ(15, { live: false })];
    const old = new Date('2026-12-20T18:00:00Z');
    const rows = [answer(all[3], 'p1', null, false, old), answer(all[4], 'p1', null, true, now)];
    const list = todays(all, rows, now);
    expect(list).toHaveLength(10);
    expect(list[0].id).toBe('q4');
    expect(list.map((q) => q.id)).not.toContain('q5');
    expect(list.map((q) => q.id)).not.toContain('q15');
  });
  it('still gives him questions when nothing is due, and a changed question is new again', () => {
    const q = mkQ(1);
    const r = answer(q, 'p1', null, true, now);
    expect(todays([q], [r], now)).toEqual([q]);
    expect(todays([mkQ(1, { v: 2 }), mkQ(2)], [r, answer(mkQ(2), 'p1', null, true, now)], now)[0].id).toBe('q1');
  });
  it('rounds the pass line up, and keeps written questions off the test', () => {
    expect(needed(47, 90)).toBe(43);
    expect(needed(47, 100)).toBe(47);
    expect(onTest(mkQ(1, { choices: [], answer: null, written: 'x' }))).toBe(false);
  });
});

function Player({ get }: { get: () => Promise<SupabaseClient> }) {
  const mine = useMySavvy(get, 'p1');
  const [run, setRun] = useState<boolean | null>(null);
  return run === null ? <SavvyPanel mine={mine} onOpen={setRun} /> : <PlayerSavvy mine={mine} test={run} playerId="p1" getClient={get} onBack={() => setRun(null)} />;
}
const press = (name: RegExp | string) => userEvent.click(screen.getByRole('button', { name }));

describe('the player', () => {
  it('sees nothing until a coach shows it', async () => {
    const s = savvyServer([mkQ(1)], false);
    render(<Player get={s.get} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('region')).toBeNull();
  });
  it('practices: a miss shows the answer and comes back, and the first answer is the one saved', async () => {
    const s = savvyServer([mkQ(1, { note: 'Because.' })]);
    render(<Player get={s.get} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Practice' }));
    await press(/Yes/);
    expect(screen.getByRole('status').textContent).toBe('Not that one');
    expect(screen.getByText('B. No')).toBeTruthy();
    expect(screen.getByText('Because.')).toBeTruthy();
    await press('Next');
    await press(/No$/);
    await press('Next');
    expect(await screen.findByText('0 of 1 right the first time')).toBeTruthy();
    await waitFor(() => expect(s.t.savvy_rounds).toMatchObject([{ test: false, correct: 0, total: 1, passed: false }]));
    expect(s.t.savvy_practice).toMatchObject([{ question_id: 'q1', ok: false }]);
  });
  it('takes the test: no answers on the way, can go back and change one, and passes', async () => {
    const s = savvyServer([mkQ(1), mkQ(2), mkQ(3, { choices: [], answer: null, written: 'Said out loud' })]);
    render(<Player get={s.get} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Take the test' }));
    expect(screen.getByText('1 of 2')).toBeTruthy();
    await press(/Yes/);
    expect(screen.queryByText('Not that one')).toBeNull();
    await press('Next');
    await press(/No$/);
    await press('Back');
    await press(/No$/);
    await press('Next');
    await press('Turn it in');
    expect(await screen.findByText('You passed')).toBeTruthy();
    expect(s.t.savvy_rounds).toMatchObject([{ test: true, correct: 2, total: 2, passed: true }]);
  });
  it('fails with what it takes, and a test that did not save can be sent again', async () => {
    const s = savvyServer([mkQ(1)]);
    render(<Player get={s.get} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Take the test' }));
    await press(/Yes/);
    s.fail.insert = true;
    await press('Turn it in');
    await screen.findByText(/didn.t save/);
    s.fail.insert = false;
    await press('Save it again');
    expect(await screen.findByText('Not yet')).toBeTruthy();
    expect(screen.getByText(/It takes 1 to pass/)).toBeTruthy();
    expect(s.t.savvy_rounds).toHaveLength(1);
  });
});

describe('the coach', () => {
  const totals = [{ player_id: 'p1', days: 3, days_week: 2, today: true, tests: 1, best: 95, passed_at: '2027-01-04T18:00:00Z', last_at: '2027-01-05T18:00:00Z' }];
  it('shows it, sets the pass mark, and sees who passed', async () => {
    const s = savvyServer([mkQ(1), mkQ(2)], false);
    s.t.savvy_totals = totals;
    s.t.savvy_practice = [answer(mkQ(2), 'p2', null, false, now) as never];
    render(<SavvyCoach getClient={s.get} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show to players' }));
    const box = await screen.findByRole('region', { name: 'How the team is doing' });
    expect(box.textContent).toContain('1 of 2 passed');
    expect(box.textContent).toContain('2. Question 2?1 of 1');
    expect(within(box).getByRole('list', { name: 'Each player' }).textContent).toMatch(/Riley ValeNo test yet.*Avery StonePassed Jan 4/);
    await press('100%');
    await waitFor(() => expect(s.t.savvy_settings).toMatchObject([{ shared: true, pass_pct: 100 }]));
  });
  it('finishes a question with no answer and turns it on; fixing the answer starts that question over', async () => {
    const s = savvyServer([mkQ(1), mkQ(2, { choices: [], answer: null, live: false })]);
    render(<SavvyCoach getClient={s.get} />);
    const two = await screen.findByRole('region', { name: 'Question 2' });
    expect(two.textContent).toContain('Needs an answer');
    await userEvent.click(within(two).getByRole('button', { name: 'Edit' }));
    await userEvent.type(screen.getByLabelText('Answer'), 'Five ways');
    await userEvent.click(screen.getByLabelText('Use this question'));
    await press('Save');
    await waitFor(() => expect(s.t.savvy_questions[1]).toMatchObject({ written: 'Five ways', live: true, answer: null, v: 2 }));
    await userEvent.click(within(await screen.findByRole('region', { name: 'Question 1' })).getByRole('button', { name: 'Edit' }));
    await press('C is right');
    await press('Remove choice A');
    await press('Save');
    await waitFor(() => expect(s.t.savvy_questions[0]).toMatchObject({ choices: ['No', 'Both'], answer: 1, v: 2 }));
  });
  it('sees one player on his Mental tab', async () => {
    const s = savvyServer([mkQ(1)]);
    s.t.savvy_totals = totals;
    render(<SavvyForPlayer getClient={s.get} localId="l1" />);
    expect((await screen.findByRole('region', { name: 'Baseball Savvy' })).textContent).toContain('Passed Jan 4');
  });
});
