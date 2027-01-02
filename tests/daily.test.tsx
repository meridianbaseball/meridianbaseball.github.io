import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it } from 'vitest';
import { DailyWork } from '../src/components/DailyWork';
import { byMove, compare, markOn, tally, type Mine } from '../src/lib/daily';
import { rowFor, tickMove, tickStep, useDayLog } from '../src/lib/dayLog';
import { shift, type ArmCareLog } from '../src/lib/logs';
import type { RemoteCheckin } from '../src/lib/playerApp';

afterEach(cleanup);
// Monday Jan 4 2027 to Thursday Jan 21.
const MON = '2027-01-04', TODAY = '2027-01-21';
const AFTER = { title: 'After you throw', items: [{ id: 'sideLyingEr' }, { id: 'sleeperStretch' }] };
const WARM = { title: 'Warm up', items: [{ id: 'jog' }] };
const row = (day: string, m: { parts?: string[]; moves?: string[] }, pid = 'a'): ArmCareLog => ({ ...rowFor(pid, day, 'prep', { parts: m.parts ?? [], moves: m.moves ?? [] }, [WARM, AFTER]), updated_at: `${day}T20:00:00Z` });
const check = (day: string, arm_scale: number, flag: RemoteCheckin['flag'] = '', pid = 'a'): RemoteCheckin => ({ id: `${pid}${day}`, player_id: pid, day, arm_scale, areas: [], flag, created_at: `${day}T15:00:00Z` });
const mine = (x: Partial<Mine>): Mine => ({ care: [], checkins: [], throws: [], ...x });
const did = (day: string, pid = 'a') => row(day, { parts: ['After you throw'] }, pid);

describe('checking off moves', () => {
  it('finishes the step with its last move, and a step checks every move in it', () => {
    let m = tickMove({ parts: [], moves: [] }, AFTER, 'sideLyingEr');
    expect(m.parts).toEqual([]);
    m = tickMove(m, AFTER, 'sleeperStretch');
    expect(m.parts).toEqual(['After you throw']);
    m = tickMove(m, AFTER, 'sideLyingEr');
    expect(m).toEqual({ parts: [], moves: ['After you throw|sleeperStretch'] });
    expect(tickStep({ parts: [], moves: [] }, AFTER).moves).toHaveLength(2);
    // Saved before moves were: unchecking one leaves the rest.
    expect(tickMove({ parts: ['After you throw'], moves: [] }, AFTER, 'sideLyingEr').moves).toEqual(['After you throw|sleeperStretch']);
  });

  function server(rows: Array<Record<string, unknown>>, o: { fail?: boolean } = {}) {
    const q = { select: () => q, in: () => q, gte: () => q, order: async () => ({ data: rows, error: null }), upsert: async (v: Record<string, unknown>) => { if (o.fail) return { error: { message: 'x' }, data: null }; rows.splice(0, rows.length, v); return { data: null, error: null }; } };
    const get = async () => ({ from: () => q }) as unknown as SupabaseClient;
    return { get, rows, o };
  }
  it('keeps what he saved earlier and every one of several fast taps', async () => {
    const s = server([row(TODAY, { parts: ['Warm up'] }) as unknown as Record<string, unknown>]);
    const { result } = renderHook(() => useDayLog(s.get, 'a', TODAY));
    act(() => { result.current.setMain('prep', [WARM, AFTER]); result.current.move(AFTER, 'sideLyingEr'); result.current.move(AFTER, 'sleeperStretch'); });
    await waitFor(() => expect(s.rows[0]).toMatchObject({ done: 'all', total: 2, parts: ['Warm up', 'After you throw'] }));
    expect(s.rows[0].listed).toEqual(['Warm up|jog', 'After you throw|sideLyingEr', 'After you throw|sleeperStretch']);
  });
  it('says so and goes back to what is saved when a tap does not save', async () => {
    const s = server([], { fail: true });
    const { result } = renderHook(() => useDayLog(s.get, 'a', TODAY));
    act(() => { result.current.setMain('prep', [AFTER]); result.current.step(AFTER); });
    await waitFor(() => expect(result.current.error).toMatch(/didn.t save/));
    await waitFor(() => expect(result.current.marks.parts).toEqual([]));
  });
});

describe('who did it', () => {
  it('never counts Sundays, a resting arm or today against him, and nothing before he started', () => {
    // Tue: 5 stored (a 4). Thu: pain, cleared Saturday.
    const p = mine({ care: [did(MON)], checkins: [check(shift(MON, 1), 6), check(shift(MON, 3), 2, 'pain')], hold: { open: false, cleared: shift(MON, 5) } });
    expect(markOn(p, 'care', shift(MON, -1), TODAY)).toBe('before');
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => markOn(p, 'care', shift(MON, i), TODAY))).toEqual(['all', 'rest', 'none', 'rest', 'rest', 'none', 'rest']);
    expect(markOn(p, 'care', TODAY, TODAY)).toBe('open');
    expect(tally(p, 'care', MON, shift(MON, 6), TODAY)).toEqual({ did: 1, part: 0, of: 3 });
  });
  it('tells part from all, and a list with no arm care from a missed one', () => {
    const bike = { ...rowFor('a', shift(MON, 1), 'prep', { parts: ['Easy bike or walk'], moves: [] }, [{ title: 'Easy bike or walk', items: [{ id: 'easyCardio' }] }]), updated_at: '' };
    const p = mine({ care: [row(MON, { moves: ['After you throw|sideLyingEr'] }), bike, row(shift(MON, 2), { parts: ['Warm up'] })] });
    expect([0, 1, 2].map((i) => markOn(p, 'care', shift(MON, i), TODAY))).toEqual(['some', 'rest', 'none']);
    expect(markOn(p, 'warm', shift(MON, 2), TODAY)).toBe('all');
  });
  it('sets each week of arm care beside the week after it', () => {
    const week = [0, 1, 2, 3, 4, 5].map((i) => shift(MON, i));
    const a = mine({ care: week.map((d) => did(d)), checkins: [check(shift(MON, 7), 0), check(shift(MON, 8), 2)] });
    const b = mine({ care: [did(MON, 'b')], checkins: [check(shift(MON, 7), 4, '', 'b')] });
    const [few, , most] = compare([a, b], TODAY);
    expect(few).toMatchObject({ weeks: 1, pitchers: 1, checkins: 2, sore: 0 });
    expect(most).toMatchObject({ weeks: 1, pitchers: 1, checkins: 1, sore: 1 });
    // The week after has to be over.
    expect(compare([a], shift(MON, 13)).every((g) => g.weeks === 0)).toBe(true);
  });
  it('lists the move he skips first', () => {
    const p = mine({ care: [did(MON), row(shift(MON, 1), { moves: ['After you throw|sideLyingEr'] })] });
    expect(byMove([p], MON)).toEqual([{ id: 'sleeperStretch', did: 1, of: 2 }, { id: 'sideLyingEr', did: 2, of: 2 }]);
  });
});

describe('the coaches\u2019 page', () => {
  const tables: Record<string, unknown[]> = {
    players: [{ id: 'a', local_id: 'la', first_name: 'Avery', last_name: 'Stone', arm_permission: true }, { id: 'b', local_id: 'lb', first_name: 'Blake', last_name: 'Reed', arm_permission: true }, { id: 'c', local_id: 'lc', first_name: 'Cody', last_name: 'Lane', arm_permission: false }],
    player_armcare: [did(shift(TODAY, -2)), did(shift(TODAY, -2), 'b'), did(shift(TODAY, -1), 'b')],
    player_checkins: [check(shift(TODAY, -1), 9, '', 'a')], player_throws: [], team_exercises: [],
  };
  const get = async () => ({ from: (t: string) => { let r = [0, 9999]; const q: Record<string, unknown> = { then: (ok: (x: unknown) => unknown) => Promise.resolve({ data: (tables[t] ?? []).slice(r[0], r[1] + 1), error: null }).then(ok) }; for (const k of ['select', 'eq', 'in', 'gte', 'order']) q[k] = () => q; q.range = (x: number, y: number) => { r = [x, y]; return q; }; return q; } }) as unknown as SupabaseClient;
  it('shows each pitcher, who has not started, and opens his page', async () => {
    let opened = '';
    render(<DailyWork getClient={get} today={TODAY} onOpen={(p) => { opened = p.local_id; }} />);
    const list = await screen.findByRole('list', { name: 'Arm care' });
    // Avery checked in at a 5 the next day, so that day is not a miss.
    expect(within(list).getByText('1 of 1 in 7 days, 1 of 1 in 4 weeks')).toBeTruthy();
    expect(within(list).getByText('2 of 2 in 7 days, 2 of 2 in 4 weeks')).toBeTruthy();
    expect(screen.getByText(/Not started: Cody Lane/)).toBeTruthy();
    expect(screen.getByText(/Fills in after two full weeks/)).toBeTruthy();
    await userEvent.click(within(list).getByRole('button', { name: 'Avery Stone' }));
    expect(opened).toBe('la');
    await userEvent.click(screen.getByRole('button', { name: 'Throwing' }));
    expect(screen.getAllByText('0 days in 7 days, 0 days in 4 weeks')).toHaveLength(2);
  });
});
