import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { expected, mySessions, sessions, tally, type Mark, type Mate } from '../src/lib/attendance';
import { AttendanceCoach, CameBoard, ImHere } from '../src/components/Attendance';
import type { SchedEvent } from '../src/lib/schedule';

const mate = (n: number, positions: string[] = []): Mate => ({ id: `p${n}`, local_id: `L${n}`, first_name: `First${n}`, last_name: `Last${n}`, positions });
const ev = (id: string, date: string, kind: SchedEvent['kind'], more: Partial<SchedEvent> = {}) => ({ id, date, start: '15:30', end: '17:00', kind, title: id, place: '', level: 'All', plan: '', coachNote: '', groupMin: 0, built: false, updatedAt: '', ...more }) as SchedEvent;
const mark = (player_id: string, day: string, status: Mark['status'], kind: Mark['kind'] = 'practice'): Mark => ({ player_id, event_id: day + kind, day, kind, status, by_coach: true });

function server(people: Mate[]) {
  const t: Record<string, Array<Record<string, unknown>>> = { players: people.map((p) => ({ ...p, active: true, staff: false })), attendance: [] };
  const board: { rows: unknown } = { rows: null };
  const from = (name: string) => {
    const f: Array<(r: Record<string, unknown>) => boolean> = [];
    let op: () => unknown = () => t[name].filter((r) => f.every((x) => x(r)));
    const put = (v: object) => t[name].push({ by_coach: false, ...v });
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, range: () => q,
      eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return q; },
      insert: (v: object) => { op = () => { put(v); return null; }; return q; },
      upsert: (v: Mark[]) => { op = () => { for (const r of v) { t[name] = t[name].filter((x) => x.player_id !== r.player_id || x.event_id !== r.event_id); put(r); } return null; }; return q; },
      delete: () => { op = () => { t[name] = t[name].filter((r) => !f.every((x) => x(r))); return null; }; return q; },
      then: (ok: (x: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => ({ data: structuredClone(op() ?? null), error: null })).then(ok, no),
    };
    return q;
  };
  const sb = { from, rpc: async () => ({ data: board.rows, error: null }) } as unknown as SupabaseClient;
  const get = async () => sb;
  return { t, board, get };
}
afterEach(() => cleanup());

describe('attendance', () => {
  it('excused days count for nothing, and voluntary sessions stay out of the practice count', () => {
    const people = [mate(1), mate(2), mate(3)];
    const marks = [
      mark('p1', '2027-02-26', 'here'), mark('p1', '2027-02-27', 'out'),
      mark('p2', '2027-02-26', 'here'), mark('p2', '2027-02-27', 'excused'),
      mark('p3', '2027-01-06', 'here', 'open'), mark('p1', '2027-01-06', 'here', 'open'), mark('p3', '2027-01-09', 'here', 'open'),
    ];
    expect(tally(people, marks, true).map((r) => [r.p.id, r.came, r.of])).toEqual([['p2', 1, 1], ['p1', 1, 2], ['p3', 0, 0]]);
    expect(tally(people, marks, false).map((r) => [r.p.id, r.came])).toEqual([['p3', 2], ['p1', 1], ['p2', 0]]);
  });
  it('lists sessions up to today and the right players for each', () => {
    const list = [ev('a', '2027-02-26', 'practice'), ev('g', '2027-02-26', 'game'), ev('b', '2027-02-27', 'practice'), ev('c', '2027-03-01', 'practice')];
    expect(sessions(list, '2027-02-27').map((e) => e.id)).toEqual(['b', 'a']);
    const people = [mate(1), mate(2, ['SS'])];
    expect(expected(ev('x', '2027-03-01', 'practice', { who: 'team' }), people)).toHaveLength(2);
    expect(expected(ev('x', '2027-03-01', 'practice', { who: 'pitchers' }), people).map((p) => p.id)).toEqual(['p1']);
    expect(expected(ev('x', '2027-01-06', 'lesson', { who: 'picked', players: ['First1 L.'] }), people, { 'First1 L.': 'L1' }).map((p) => p.id)).toEqual(['p1']);
  });
  it('takes roll at a team practice', async () => {
    const s = server([mate(1), mate(2), mate(3)]);
    const user = userEvent.setup();
    s.t.attendance.push({ ...mark('p2', '2027-03-01', 'here'), event_id: 'Team', by_coach: false });
    render(<AttendanceCoach events={[ev('Team', '2027-03-01', 'practice', { who: 'team' })]} today="2027-03-01" getClient={s.get} />);
    await user.click(screen.getByText('Attendance'));
    const roll = await screen.findByRole('list', { name: 'Roll' });
    expect(within(roll).getByText('checked himself in')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'First1 Last1 excused' }));
    await user.click(await screen.findByRole('button', { name: 'Mark the other 1 out' }));
    await waitFor(() => expect(s.t.attendance).toHaveLength(3));
    expect(Object.fromEntries(s.t.attendance.map((r) => [r.player_id, r.status]))).toEqual({ p1: 'excused', p2: 'here', p3: 'out' });
    expect(within(await screen.findByRole('list', { name: 'Who is coming' })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['First2 Last21 of 1', 'First3 Last30 of 1', 'First1 Last1None yet']);
  });
  it('has no mark-everyone-out button for one team\u2019s practice, since a player\u2019s team isn\u2019t known here', async () => {
    const s = server([mate(1), mate(2)]);
    const user = userEvent.setup();
    render(<AttendanceCoach events={[ev('Team practice', '2027-03-01', 'practice', { who: 'team', level: 'JV' })]} today="2027-03-01" getClient={s.get} />);
    await user.click(screen.getByText('Attendance'));
    await screen.findByText(/This is JV only/);
    expect(screen.queryByRole('button', { name: /Mark the other/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'First1 Last1 out' })).toBeTruthy();
  });
  it('never marks anyone absent from a voluntary session', async () => {
    const s = server([mate(1), mate(2)]);
    const user = userEvent.setup();
    render(<AttendanceCoach events={[ev('Open', '2027-01-06', 'open', { who: 'pitchers' })]} today="2027-01-06" getClient={s.get} />);
    await user.click(screen.getByText('Attendance'));
    await user.click(await screen.findByRole('button', { name: 'First1 Last1 here' }));
    await screen.findByText('1 here');
    expect(screen.queryByRole('button', { name: /out$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /excused/ })).toBeNull();
    expect(screen.getByText('Coaches only.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'First1 Last1 here' }));
    await waitFor(() => expect(s.t.attendance).toHaveLength(0));
  });
  it('a player checks in to today\u2019s session once, and sees no button on other days', async () => {
    const s = server([mate(1)]);
    const user = userEvent.setup();
    const sched = { events: [ev('Team', '2027-03-01', 'practice'), ev('Late', '2027-03-02', 'practice')], away: [] } as never;
    expect(mySessions(sched, '2027-03-03')).toEqual([]);
    render(<ImHere sched={sched} playerId="p1" today="2027-03-01" getClient={s.get} />);
    await user.click(await screen.findByRole('button', { name: /I.m here: Team/ }));
    await screen.findByText(/checked in/);
    expect(s.t.attendance).toMatchObject([{ player_id: 'p1', event_id: 'Team', status: 'here' }]);
    cleanup();
    const { container } = render(<ImHere sched={sched} playerId="p1" today="2027-03-03" getClient={s.get} />);
    expect(container.innerHTML).toBe('');
  });
  it('players see the list in the order the server sends, and nothing before there is one', async () => {
    const s = server([]);
    s.board.rows = [{ name: 'Riley V.', came: 3, of: 3, me: false }, { name: 'Avery S.', came: 1, of: 3, me: true }];
    render(<CameBoard getClient={s.get} />);
    await screen.findByText('Who is coming to practice');
    expect(screen.getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Riley V.3 of 3', 'Avery S. (you)1 of 3']);
  });
});
