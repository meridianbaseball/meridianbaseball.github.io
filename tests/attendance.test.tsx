import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import type { Athlete } from '../src/types';
import { dayCounts, groupLine, groupsBy, rollToday, autoHere, checkInOpen, expected, mySessions, seenFrom, sessionNow, sessions, tally, type Mark, type Mate } from '../src/lib/attendance';
import { useState } from 'react';
import { gradYearFromGrade } from '../src/lib/grade';
import { AthleteForm } from '../src/pages/AthleteForm';
import { AttendanceCoach, CameBoard, ImHere } from '../src/components/Attendance';
import type { SchedEvent } from '../src/lib/schedule';

const mate = (n: number, positions: string[] = [], level: Mate['level'] = ''): Mate => ({ id: `L${n}`, firstName: `First${n}`, lastName: `Last${n}`, preferredName: '', positions, level });
const ev = (id: string, date: string, kind: SchedEvent['kind'], more: Partial<SchedEvent> = {}) => ({ id, date, start: '15:30', end: '17:00', kind, title: id, place: '', level: 'All', plan: '', coachNote: '', groupMin: 0, built: false, updatedAt: '', ...more }) as SchedEvent;
const mark = (who: string, day: string, status: Mark['status'], kind: Mark['kind'] = 'practice'): Mark => ({ who, event_id: day + kind, day, kind, status, by_coach: true });

/** players: roster numbers that have a login. L1 on the roster is p1 on the server. */
function server(players: number[]) {
  const t: Record<string, Array<Record<string, unknown>>> = { players: players.map((n) => ({ id: `p${n}`, local_id: `L${n}` })), attendance: [], attendance_no_login: [] };
  const board: { rows: unknown } = { rows: null };
  const from = (name: string) => {
    const f: Array<(r: Record<string, unknown>) => boolean> = [];
    let op: () => unknown = () => t[name].filter((r) => f.every((x) => x(r)));
    const put = (v: object) => t[name].push({ by_coach: false, ...v });
    const same = (a: Record<string, unknown>, b: Record<string, unknown>) => a.event_id === b.event_id && a.player_id === b.player_id && a.local_id === b.local_id;
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, range: () => q,
      eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return q; },
      insert: (v: object) => { op = () => { put(v); return null; }; return q; },
      upsert: (v: Array<Record<string, unknown>>, o: { ignoreDuplicates?: boolean }) => { op = () => { for (const r of v) { if (o.ignoreDuplicates && t[name].some((x) => same(x, r))) continue; t[name] = t[name].filter((x) => !same(x, r)); put(r); } return null; }; return q; },
      delete: () => { op = () => { t[name] = t[name].filter((r) => !f.every((x) => x(r))); return null; }; return q; },
      then: (ok: (x: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => ({ data: structuredClone(op() ?? null), error: null })).then(ok, no),
    };
    return q;
  };
  const sb = { from, rpc: async () => ({ data: board.rows, error: null }) } as unknown as SupabaseClient;
  const get = async () => sb;
  return { t, board, get };
}
const roster = (...people: Mate[]) => db.athletes.bulkPut(people.map((p) => ({ ...p, archived: false }) as Athlete));
beforeEach(() => clearAll(db));
afterEach(() => cleanup());

describe('attendance', () => {
  it('excused days count for nothing, and voluntary sessions stay out of the practice count', () => {
    const people = [mate(1), mate(2), mate(3)];
    const marks = [
      mark('L1', '2027-02-26', 'here'), mark('L1', '2027-02-27', 'out'),
      mark('L2', '2027-02-26', 'here'), mark('L2', '2027-02-27', 'excused'),
      mark('L3', '2027-01-06', 'here', 'open'), mark('L1', '2027-01-06', 'here', 'open'), mark('L3', '2027-01-09', 'here', 'open'),
    ];
    expect(tally(people, marks, true).map((r) => [r.p.id, r.came, r.of])).toEqual([['L2', 1, 1], ['L1', 1, 2], ['L3', 0, 0]]);
    expect(tally(people, marks, false).map((r) => [r.p.id, r.came])).toEqual([['L3', 2], ['L1', 1], ['L2', 0]]);
  });
  it('lists sessions up to today and the right players for each', () => {
    const list = [ev('a', '2027-02-26', 'practice'), ev('g', '2027-02-26', 'game'), ev('b', '2027-02-27', 'practice'), ev('c', '2027-03-01', 'practice')];
    expect(sessions(list, '2027-02-27').map((e) => e.id)).toEqual(['b', 'a']);
    const people = [mate(1, [], 'JV'), mate(2, ['SS'], 'Varsity')];
    const ids = (e: SchedEvent, n = {}) => expected(e, people, n).map((p) => p.id);
    expect(ids(ev('x', '2027-03-01', 'practice', { who: 'team' }))).toEqual(['L1', 'L2']);
    expect(ids(ev('x', '2027-03-01', 'practice', { who: 'team', level: 'JV' }))).toEqual(['L1']);
    expect(ids(ev('x', '2027-03-01', 'practice', { who: 'pitchers' }))).toEqual(['L1']);
    expect(ids(ev('x', '2027-01-06', 'lesson', { who: 'picked', players: ['First2 L.'] }), { 'First2 L.': 'L2' })).toEqual(['L2']);
  });
  it('a group inside team practice has no roll of its own, so nobody is counted twice', () => {
    const team = ev('team', '2027-03-01', 'practice', { who: 'team' });
    const group = ev('g', '2027-03-01', 'practice', { who: 'picked', players: ['A'], start: '16:00', end: '16:20' });
    expect(sessions([team, group], '2027-03-01').map((e) => e.id)).toEqual(['team']);
    expect(sessions([group], '2027-03-01').map((e) => e.id)).toEqual(['g']);
  });
  it('opens on the session going on now', () => {
    const list = sessions([ev('one', '2027-01-06', 'open'), ev('two', '2027-01-06', 'open', { start: '17:00', end: '18:30' }), ev('old', '2027-01-02', 'open')], '2027-01-06');
    expect(['12:00', '15:10', '16:45'].map((t) => sessionNow(list, '2027-01-06', t)?.id)).toEqual(['one', 'one', 'two']);
    expect(sessionNow(list, '2027-01-07', '12:00')?.id).toBe('one');
  });
  it('a charted bullpen counts as being there, only at the session it happened in, and never over a coach\u2019s mark', () => {
    const one = ev('one', '2027-01-06', 'open'), two = ev('two', '2027-01-06', 'open', { start: '17:00', end: '18:30' }), sat = ev('sat', '2027-03-06', 'practice', { who: 'team' });
    const list = [one, two, sat];
    const people = [mate(1), mate(2)];
    const got = autoHere(list, people, {}, [{ ...mark('L2', '2027-03-06', 'out'), event_id: 'sat' }], [
      { who: 'L1', day: '2027-01-06', time: '17:20' }, { who: 'L2', day: '2027-01-06', time: '' }, { who: 'L1', day: '2027-03-06', time: '' }, { who: 'L2', day: '2027-03-06', time: '16:00' }, { who: 'L1', day: '2027-03-09', time: '16:00' },
    ]);
    expect(got.map((m) => [m.who, m.event_id, m.status])).toEqual([['L1', 'two', 'here'], ['L1', 'sat', 'here']]);
  });
  it('counts what a coach entered that day, not what a player sent from his own phone', () => {
    const at = '2027-01-07T00:20:00Z'; // 5:20 PM in Boise, Jan 6
    const seen = seenFrom([], new Set(), [{ athleteId: 'L3', date: '2027-01-06' }], [{ athleteId: 'L1', date: '2027-01-06', at }, { athleteId: 'L2', date: '2027-01-06', at, remoteId: 'r' }, { athleteId: 'L1', date: '2027-01-05', at }]);
    expect(seen.map((s) => [s.who, s.day, s.time])).toEqual([['L1', '2027-01-06', '17:20'], ['L1', '2027-01-05', ''], ['L3', '2027-01-06', '']]);
  });
  it('takes roll for everyone on the roster, login or not', async () => {
    const s = server([2]);
    await roster(mate(1), mate(2), mate(3, ['SS']), mate(4));
    await db.sessions.put({ id: 'c', athleteId: 'L4', date: '2027-03-01', source: 'live', startedAt: '2027-03-01T23:00:00Z' } as never);
    await db.pitches.put({ id: 'c:1', sessionId: 'c', athleteId: 'L4', date: '2027-03-01' } as never);
    s.t.attendance.push({ event_id: 'Team', day: '2027-03-01', kind: 'practice', status: 'here', player_id: 'p2', by_coach: false });
    const user = userEvent.setup();
    render(<AttendanceCoach events={[ev('Team', '2027-03-01', 'practice', { who: 'team' })]} today="2027-03-01" getClient={s.get} />);
    const roll = await screen.findByRole('list', { name: 'Roll' });
    expect(within(roll).getByText('checked himself in')).toBeTruthy();
    expect(within(roll).getByText('in the app that day')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'First1 Last1 excused' }));
    await user.click(await screen.findByRole('button', { name: 'Other 1 out' }));
    await waitFor(() => expect(s.t.attendance_no_login).toHaveLength(3));
    expect(Object.fromEntries(s.t.attendance_no_login.map((r) => [r.local_id, r.status]))).toEqual({ L1: 'excused', L3: 'out', L4: 'here' });
    expect(s.t.attendance).toHaveLength(1);
    expect(JSON.stringify(s.t.attendance_no_login)).not.toMatch(/First|Last/);
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Who is coming' })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['First2 Last21 of 1', 'First4 Last41 of 1', 'First3 Last30 of 1', 'First1 Last1None yet']));
  });
  it('one team\u2019s practice lists that team, and someone else can be added', async () => {
    const s = server([1, 2]);
    await roster(mate(1, [], 'JV'), mate(2, [], 'Varsity'));
    const user = userEvent.setup();
    render(<AttendanceCoach events={[ev('Team practice', '2027-03-01', 'practice', { who: 'team', level: 'JV' })]} today="2027-03-01" getClient={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'Everyone is here' }));
    await waitFor(() => expect(s.t.attendance.map((r) => r.player_id)).toEqual(['p1']));
    await user.click(screen.getByText('Someone else came'));
    await user.click(screen.getByRole('button', { name: 'First2 Last2 here' }));
    await screen.findByText('2', { selector: '.roll-count strong' });
  });
  it('never marks anyone absent from a voluntary session', async () => {
    const s = server([1, 2]);
    await roster(mate(1), mate(2));
    const user = userEvent.setup();
    render(<AttendanceCoach events={[ev('Open', '2027-01-06', 'open', { who: 'pitchers' })]} today="2027-01-06" getClient={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'First1 Last1 here' }));
    await waitFor(() => expect(s.t.attendance).toHaveLength(1));
    expect(screen.queryByRole('button', { name: /out$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /excused/ })).toBeNull();
    expect(screen.getByText(/^Coaches only\./)).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'First1 Last1 here' }).getAttribute('aria-pressed')).toBe('true'));
    await user.click(screen.getByRole('button', { name: 'First1 Last1 here' }));
    await waitFor(() => expect(s.t.attendance).toHaveLength(0));
  });
  it('a day with nothing planned still gets a roll, for everyone', async () => {
    const s = server([]);
    await roster(mate(1), mate(2, ['SS']));
    const user = userEvent.setup();
    function Page() {
      const [events, set] = useState([ev('Old', '2027-01-02', 'open', { who: 'team' })]);
      return <AttendanceCoach events={events} today="2027-01-09" getClient={s.get} onStart={async () => set((x) => [...x, rollToday('2027-01-09')])} />;
    }
    render(<Page />);
    await user.click(await screen.findByRole('button', { name: 'Take roll for today' }));
    await user.click(await screen.findByRole('button', { name: 'Everyone is here' }));
    await waitFor(() => expect(s.t.attendance_no_login.map((r) => [r.local_id, r.event_id, r.kind])).toEqual([['L1', 'roll-2027-01-09-All', 'open'], ['L2', 'roll-2027-01-09-All', 'open']]));
    expect(screen.queryByRole('button', { name: 'Take roll for today' })).toBeNull();
    expect(rollToday('2027-03-01', 'JV')).toMatchObject({ kind: 'practice', title: 'Team practice', level: 'JV' });
    expect(rollToday('2027-01-09').title).toBe('Open workout');
  });
  it('a coach\u2019s own profile is never on the roll, and a profile made as a player can be switched to a coach', async () => {
    const s = server([]);
    await roster(mate(1), { ...mate(2), lastName: 'Coachy' });
    const user = userEvent.setup();
    render(<AthleteForm id="L2" />);
    await user.click(await screen.findByRole('checkbox', { name: /a coach/ }));
    await user.click(screen.getAllByRole('button', { name: /^Save/ })[0]);
    await waitFor(async () => expect((await db.athletes.get('L2'))?.staff).toBe(true));
    cleanup();
    render(<AttendanceCoach events={[ev('Open', '2027-01-06', 'open', { who: 'team' })]} today="2027-01-06" getClient={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'Everyone is here' }));
    await waitFor(() => expect(s.t.attendance_no_login.map((r) => r.local_id)).toEqual(['L1']));
    expect(screen.queryByText(/First2/)).toBeNull();
  });
  it('breaks attendance down by team, grade, position and day', async () => {
    const gy = (n: number) => gradYearFromGrade(n);
    const all = [{ ...mate(1, ['P'], 'JV'), gradYear: gy(10) }, { ...mate(2, ['P', 'SS'], 'JV'), gradYear: gy(11) }, { ...mate(3, ['C'], 'Varsity'), gradYear: null }];
    expect(groupsBy(all, 'team').map((g) => [g.name, g.people.length])).toEqual([['Varsity', 1], ['JV', 2]]);
    expect(groupsBy(all, 'grade').map((g) => [g.name, g.people.length])).toEqual([['Sophomore', 1], ['Junior', 1], ['No grade set', 1]]);
    expect(groupsBy(all, 'side').map((g) => [g.name, g.people.length])).toEqual([['Pitchers', 2], ['Position players', 2]]);
    // Voluntary: nobody is ever counted as missing, and a two-player lesson is not a low-turnout day.
    const vol = [mark('L1', '2027-01-06', 'here', 'open'), mark('L2', '2027-01-06', 'here', 'open'), mark('L1', '2027-01-09', 'here', 'open'), mark('L1', '2027-01-10', 'here', 'lesson')];
    expect(dayCounts(all, vol, false).map((d) => [d.day, d.came, d.of])).toEqual([['2027-01-09', 1, 0], ['2027-01-06', 2, 0]]);
    expect(groupLine(2, dayCounts(all.slice(0, 2), vol, false), false)).toBe('1.5 of 2 a day');
    expect(groupLine(1, dayCounts(all.slice(2), vol, false), false)).toBe('0 of 1 a day');
    // Team practices: excused is out of both numbers, and another team's practice never counts against this one.
    const prac = [mark('L1', '2027-03-01', 'here'), mark('L2', '2027-03-01', 'excused'), mark('L1', '2027-03-02', 'out'), mark('L2', '2027-03-02', 'here')];
    expect(groupLine(2, dayCounts(all.slice(0, 2), prac, true), true)).toBe('67% (2 of 3)');
    expect(groupLine(1, dayCounts(all.slice(2), prac, true), true)).toBe('None yet');

    const s = server([1, 2, 3]);
    s.t.attendance.push(...vol.map(({ who, ...m }) => ({ ...m, player_id: `p${who.slice(1)}` })));
    await roster(...all);
    const user = userEvent.setup();
    render(<AttendanceCoach events={[]} today="2027-01-12" getClient={s.get} />);
    const panel = within(await screen.findByRole('region', { name: 'Totals' }));
    expect(panel.getByText('1.5 of 3 a day')).toBeTruthy();
    await user.click(panel.getByRole('button', { name: 'By team' }));
    expect(panel.getByText('1.5 of 2 a day')).toBeTruthy();
    expect(within(panel.getByRole('list', { name: 'JV' })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['First1 Last13', 'First2 Last21']);
    await user.click(panel.getByRole('button', { name: 'By day' }));
    expect(within(panel.getByRole('list', { name: 'By day' })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Sat, Jan 91 came', 'Wed, Jan 62 came']);
  });
  it('check-in opens half an hour before and closes half an hour after', () => {
    const e = { start: '15:30', end: '17:00' };
    expect(['14:59', '15:00', '17:30', '17:31'].map((t) => checkInOpen(e, t))).toEqual([{ opens: '3:00 PM' }, 'open', 'open', 'over']);
    expect(checkInOpen({ start: '', end: '' }, '06:00')).toBe('open');
  });
  it('a player checks in to today\u2019s session once, and sees no button on other days', async () => {
    const s = server([1]);
    const user = userEvent.setup();
    const sched = { events: [ev('Team', '2027-03-01', 'practice'), ev('Late', '2027-03-02', 'practice')], away: [] } as never;
    expect(mySessions(sched, '2027-03-03')).toEqual([]);
    render(<ImHere sched={sched} playerId="p1" today="2027-03-01" time={() => '15:40'} getClient={s.get} />);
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
