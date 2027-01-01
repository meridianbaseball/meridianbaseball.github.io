import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A small stand-in server both coaches' phones talk to.
type Row = Record<string, unknown> & { id: string };
const server = vi.hoisted(() => ({ items: [] as Array<Record<string, unknown>>, shared: null as null | { data: unknown }, clock: 0, uid: 'u1', calls: [] as unknown[] }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: server.uid }, access_token: 't' } } }) },
    rpc: async () => ({ data: 'team-1', error: null }),
    from: (table: string) => {
      if (table === 'coaches') return { select: () => ({ order: async () => ({ data: [{ user_id: 'u1', name: 'Pitching coach', is_owner: true }, { user_id: 'u2', name: 'Coach Two', is_owner: false }], error: null }) }) };
      if (table === 'team_schedule') return {
        upsert: async (v: { data: unknown }) => { server.shared = JSON.parse(JSON.stringify(v)); return { data: null, error: null }; },
        delete: () => ({ eq: async () => { server.shared = null; return { data: null, error: null }; } }),
      };
      return {
        select: () => ({
          order: () => ({ limit: async () => ({ data: [{ updated_at: String(server.clock) }], count: server.items.length, error: null }) }),
          limit: async () => ({ data: JSON.parse(JSON.stringify(server.items)), error: null }),
        }),
        upsert: async (rows: Row[]) => { server.clock++; for (const r of rows) { server.items = server.items.filter((x) => x.id !== r.id); server.items.push(JSON.parse(JSON.stringify(r))); } return { data: null, error: null }; },
        delete: () => ({ in: async (_: string, ids: string[]) => { server.clock++; server.items = server.items.filter((x) => !ids.includes(x.id as string)); return { data: null, error: null }; } }),
      };
    },
  }),
}));

import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { SchedulePage } from '../src/pages/Schedule';
import { TeamsPage } from '../src/pages/Teams';
import { emptyChart, placeAt } from '../src/lib/depth';
import { eventLabel, onTeam } from '../src/lib/schedule';
import type { Athlete } from '../src/types';
import { TeamSchedule, NextUp } from '../src/components/ScheduleList';
import {
  DEFAULTS, GAMES, buildChanges, buildSchedule, checks, dayProblems, forPlayer, forSharing, giveTurns, isOut, turnCount, practiceDaysBefore, weekday, type Away, type SchedEvent, type SharedSchedule,
} from '../src/lib/schedule';
import { coachInvite, readInvite } from '../src/lib/coachInvite';
import { schedule } from '../src/plan/cycle';
import { makeGroups, parseGames, syncPitchers } from '../src/lib/groups';
import { throwingDates } from '../src/plan/PlanPage';

const S = { ...DEFAULTS, wedStart1: '15:30', wedStart2: '17:00', weekdayStart: '15:30' };
const away = (from: string, to: string, freeBefore = ''): Away => ({ id: from, who: 'Coach Rouse', from, to, freeBefore });

beforeEach(async () => { localStorage.clear(); server.shared = null; server.items = []; server.uid = 'u1'; await clearAll(db); });
afterEach(cleanup);

describe('schedule builder', () => {
  const built = buildSchedule(S, []);
  it('has exactly ten practice days before the opener, no Sundays, all 18 varsity games', () => {
    expect(practiceDaysBefore(built, '2027-03-10')).toBe(10);
    expect(built.filter((e) => e.kind !== 'date' && weekday(e.date) === 0)).toEqual([]);
    expect(built.filter((e) => e.kind === 'game' && e.level === 'Varsity')).toHaveLength(18);
    expect(new Set(built.map((e) => e.id)).size).toBe(built.length);
  });
  it('never practices on a varsity game day, before Feb 26 or after three straight game days', () => {
    const games = new Set(GAMES.filter((g) => g[5] === 'Varsity').map((g) => g[0]));
    for (const e of built.filter((x) => x.kind === 'practice')) { expect(games.has(e.date)).toBe(false); expect(e.date >= '2027-02-26').toBe(true); }
    expect(built.some((e) => e.date === '2027-04-09')).toBe(false);
    expect(built.some((e) => e.kind === 'open' && e.date >= '2027-02-26')).toBe(false);
  });
  it('gives two-player turns after open throwing, never at the same time', () => {
    const turns = built.filter((e) => e.kind === 'lesson');
    expect(turns).toHaveLength(16 * 3);
    expect(turns.every((e) => e.date < '2027-02-26' && e.title && e.plan)).toBe(true);
    expect(checks(built, []).some((c) => /overlap/.test(c.text))).toBe(false);
    expect(turns.filter((e) => e.date === '2027-01-06').map((e) => e.start)).toEqual(['18:30', '18:50', '19:10']);
    const l = turns[0];
    expect(checks([...built, { ...l, id: 'x' }], []).some((c) => /overlap/.test(c.text))).toBe(true);
  });
  it('deals turns evenly, keeps names a coach picked, and never the same pitcher twice in a day', () => {
    const names = Array.from({ length: 17 }, (_, i) => `P${i}`);
    const mine = built.map((e) => (e.id === 't-2027-01-06-2' ? { ...e, players: ['P3', 'P9'] } : e));
    const dealt = new Map(giveTurns(mine, names, '2026-12-29').map((e) => [e.id, e]));
    const all = mine.map((e) => dealt.get(e.id) ?? e);
    const n = [...turnCount(all, names).values()];
    expect(n.reduce((a, b) => a + b)).toBe(96);
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
    expect(all.find((e) => e.id === 't-2027-01-06-2')!.players).toEqual(['P3', 'P9']);
    for (const d of new Set(all.map((e) => e.date))) {
      const day = all.filter((e) => e.kind === 'lesson' && e.date === d).flatMap((e) => e.players!);
      expect(new Set(day).size).toBe(day.length);
    }
    const shared = forSharing(all, [], { P3: 'id-3', P9: 'id-9' });
    expect(JSON.stringify(shared)).not.toMatch(/P3|coachNote|Film a few/);
    const his = (id: string) => forPlayer(shared, id)!.events.filter((e) => e.date === '2027-01-06' && e.kind === 'lesson');
    expect(his('id-3').map((e) => [e.start, e.title, e.mine])).toEqual([['18:50', 'Time with a coach', true]]);
    expect(his('id-7')).toEqual([]);
    expect(JSON.stringify(forPlayer(shared, 'id-3'))).not.toMatch(/id-9/);
  });
  it('moves a Wednesday to Tuesday and finishes Saturday early when he is only free mornings', () => {
    const b = buildSchedule(S, [away('2027-02-10', '2027-02-14', '09:00')]);
    expect(b.filter((e) => e.date === '2027-02-09' && e.kind === 'open')).toHaveLength(2);
    expect(b.some((e) => e.date === '2027-02-10')).toBe(false);
    const sat = b.find((e) => e.date === '2027-02-13')!;
    expect([sat.start, sat.end]).toEqual(['07:30', '09:00']);
  });
  it('works with no times filled in', () => {
    const b = buildSchedule(DEFAULTS, [away('2027-02-10', '2027-02-14', '09:00')]);
    expect(b.find((e) => e.date === '2027-02-09')!.start).toBe('');
  });
  it('building again keeps what a coach changed, and the past', () => {
    const first = buildChanges([], [], S, '2026-12-29').put;
    const mine = first.map((e) => (e.id === 'b-2027-01-06-1' ? { ...e, title: 'Mine', built: false } : e));
    const { put, drop } = buildChanges(mine, [], { ...S, satStart: '10:00' }, '2027-01-04');
    const ids = put.map((e) => e.id);
    expect(ids).not.toContain('b-2027-01-06-1');
    expect(ids).not.toContain('b-2027-01-02-1');
    expect(put.find((e) => e.id === 'b-2027-01-09-1')!.start).toBe('10:00');
    expect(drop).toEqual([]);
  });
  it('gives every practice a plan that fills its time', () => {
    for (const e of built.filter((x) => x.kind === 'open' || x.kind === 'practice')) {
      expect(e.blocks!.reduce((n, b) => n + b.min, 0)).toBe(e.kind === 'open' ? 90 : 120);
      expect(e.blocks!.every((b) => b.title && b.detail)).toBe(true);
    }
  });
});

describe('checks', () => {
  const built = buildSchedule(S, []);
  const text = (...a: Parameters<typeof checks>) => checks(...a).map((c) => c.text).join('\n');
  it('flags Sundays, long days and a missed practice day', () => {
    expect(text(built, [])).toMatch(/Exactly 10 practice days/);
    const p = built.find((e) => e.date === '2027-03-01')!;
    expect(text(built.filter((e) => e !== p), [])).toMatch(/Only 9 practice days/);
    expect(text([...built, { ...p, id: 'x', date: '2027-02-28' }], [])).toMatch(/Sunday practice: Feb 28/);
    expect(text([...built, { ...p, id: 'x', start: '18:00', end: '19:30' }], [])).toMatch(/3 hours of practice in a day: Mar 1/);
  });
  it('counts at most six practice days in a week', () => {
    const p = built.find((e) => e.date === '2027-03-01')!;
    expect(practiceDaysBefore([...built, { ...p, id: 'x', date: '2027-02-28' }], '2027-03-10')).toBe(10);
  });
  it('lists games and practices a coach misses', () => {
    expect(text(built, [away('2027-03-10', '2027-03-12')])).toMatch(/out for 2 games: Mar 10 vs Borah, Mar 11 vs Kuna/);
    expect(isOut(away('2027-02-13', '2027-02-13', '09:00'), { date: '2027-02-13', start: '07:30', end: '09:00' })).toBe(false);
    expect(isOut(away('2027-02-13', '2027-02-13', '09:00'), { date: '2027-02-13', start: '', end: '' })).toBe(true);
  });
});

describe('coaches planning together', () => {
  const stored = (id: string) => server.items.find((x) => x.id === id)?.data as SchedEvent | undefined;
  it('one coach builds, another changes it, and players get it without coach details', async () => {
    localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}');
    const u = userEvent.setup();
    render(<SchedulePage />);
    await u.click(await screen.findByText('Days coaches are out'));
    await u.click(screen.getByRole('button', { name: 'Add my days out' }));
    await u.type(screen.getByLabelText('First day out'), '2027-02-17');
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Coach Rouse out Feb 17');
    await u.click(screen.getByRole('button', { name: 'Fill in the season' }));
    await screen.findByRole('button', { name: /^Sat ?2\D/ });
    expect(stored('b-2027-02-17-1')!.date).toBe('2027-02-16'); // held the day before he is out
    await u.click(screen.getByRole('button', { name: /^Sat ?2\D/ }));
    expect(screen.getByText(/No teaching and no running drills/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Show to players' }));
    await waitFor(() => expect(server.shared).toBeTruthy(), { timeout: 3000 });
    expect(JSON.stringify(server.shared)).not.toMatch(/coachNote|groupMin|"teach"|"lead"/);
    cleanup();

    server.uid = 'u2';
    render(<SchedulePage />);
    await u.click(await screen.findByRole('button', { name: /^Sat ?2\D/ }));
    await u.click(screen.getByRole('button', { name: 'I can\u2019t make it' }));
    expect(document.querySelector('.who-out')!.textContent).toBe('Out: Coach Two');
    await u.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByLabelText('Date').closest('form')!;
    await u.clear(within(form).getByLabelText('Part 2 minutes'));
    await u.type(within(form).getByLabelText('Part 2 minutes'), '20');
    await u.selectOptions(within(form).getByLabelText('Who runs it'), 'Coach Two');
    await u.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(stored('b-2027-01-02-1')!.blocks![1].min).toBe(20));
    expect(stored('b-2027-01-02-1')!).toMatchObject({ lead: 'Coach Two', built: false, end: '09:45' });
    await screen.findByText('Last change: Coach Two');
    await u.click(screen.getAllByRole('button', { name: 'I\u2019ll take it' })[0]);
    await waitFor(() => expect(stored('t-2027-01-02-1')!.lead).toBe('Coach Two'));
    await u.click(screen.getByText('Pitchers and groups'));
    await u.type(screen.getByLabelText(/First name and last initial/), 'Avery S., Blake T., Casey R.');
    await u.click(screen.getByRole('button', { name: 'Add pitchers' }));
    await u.click(await screen.findByRole('button', { name: 'Deal the two-player groups out evenly' }));
    await waitFor(() => expect(stored('t-2027-01-02-1')!.players).toEqual(['Avery S.', 'Blake T.']));
    expect(stored('t-2027-01-02-1')!.lead).toBe('Coach Two');
    // The first coach's days out and build are untouched.
    expect(server.items.filter((x) => x.kind === 'away')).toHaveLength(1);
  });
  it('makes a link that signs a coach in', () => {
    const text = coachInvite('coachsam', 'abcd-efgh-jkmn', 'https://example.org/#/schedule');
    const url = new URL(text.split('\n')[1]);
    expect(url.pathname).toBe('/staff.html');
    expect(readInvite(url.hash)).toEqual({ username: 'coachsam', password: 'abcd-efgh-jkmn' });
    expect(readInvite('#schedule')).toBeNull();
  });
});

describe('what players see', () => {
  const shared: SharedSchedule = forSharing(buildSchedule(S, []), [away('2027-02-17', '2027-02-17')]);
  it('lists days, plans and coaches out, with the next thing on Today', () => {
    render(<><NextUp data={shared} today="2027-01-01" onOpen={() => undefined} /><TeamSchedule data={shared} loading={false} today="2027-02-17" /></>);
    expect(screen.getByText('Sat, Jan 2, 9:00 AM')).toBeTruthy();
    expect(screen.getAllByText('Coach Rouse out').length).toBe(1);
    expect(screen.queryByText(/Catch play out to 90/)).toBeNull();
  });
  it('his week shows bullpens on the days the team throws, not always Wednesday', () => {
    const dates = throwingDates(forSharing(buildSchedule(S, [away('2027-02-10', '2027-02-11')]), []));
    const roles = Object.fromEntries(schedule('2027-02-08', null, undefined, undefined, dates).map((d) => [d.date, d.role]));
    expect(roles['2027-02-09']).toBe('bullpen');
    expect(roles['2027-02-10']).toBe('recover');
    expect(roles['2027-02-13']).toBe('bullpen');
    expect(roles['2027-02-14']).toBe('off');
  });
});

describe('games, practices and groups by hand', () => {
  const stored = () => server.items.filter((x) => x.kind === 'event').map((x) => x.data as SchedEvent).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const names = ['Avery S.', 'Blake T.', 'Casey R.', 'Drew M.', 'Ellis K.'];
  const open = async () => {
    localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}');
    server.items = [{ id: 'settings', kind: 'settings', data: { pitchers: names, ids: Object.fromEntries(names.map((n, i) => [n, `id-${i}`])) }, by_name: '' }];
    render(<SchedulePage />);
    await screen.findByRole('button', { name: 'Add games' });
    return userEvent.setup();
  };
  const fill = async (u: ReturnType<typeof userEvent.setup>, label: string | RegExp, v: string) => { const el = screen.getByLabelText(label); await u.clear(el); await u.type(el, v); };

  it('puts in the posted games once, adds one, and pastes a list', async () => {
    const u = await open();
    await u.click(screen.getByRole('button', { name: 'Add games' }));
    await u.click(screen.getByRole('button', { name: 'Put in the 21 posted games' }));
    await waitFor(() => expect(stored()).toHaveLength(21));
    await u.click(screen.getByRole('button', { name: 'Add games' }));
    expect(screen.queryByRole('button', { name: /posted games/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Freshman' }));
    await u.click(screen.getByRole('button', { name: 'Away' }));
    await fill(u, 'Other team', 'Kuna');
    await fill(u, 'Date', '2027-03-24');
    await fill(u, 'Start', '16:00');
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(stored().find((e) => e.level === 'Freshman')).toMatchObject({ date: '2027-03-24', start: '16:00', title: 'at Kuna', kind: 'game', place: 'Away' }));
    await u.click(screen.getByRole('button', { name: 'Add games' }));
    await u.click(screen.getByRole('button', { name: 'Paste a list' }));
    await u.click(screen.getByRole('button', { name: 'JV' }));
    await u.type(screen.getByLabelText(/One game on each line/), 'Mon 3/29 4:00 PM vs Eagle\nApr 3 @ Boise 11am\n3/25 16:00 vs Centennial\nno date here');
    expect(screen.getByText('1 already on the schedule.')).toBeTruthy();
    expect(screen.getByText(/read: no date here/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Save 2 games' }));
    await waitFor(() => expect(stored()).toHaveLength(24));
  });

  it('repeats a team practice around game days, and warns before a Sunday or a fourth hour', async () => {
    const u = await open();
    await u.click(screen.getByRole('button', { name: 'Add practice' }));
    await fill(u, 'Date', '2027-03-08');
    await fill(u, 'Start', '15:30');
    await fill(u, 'End', '19:00');
    expect(screen.getByRole('button', { name: 'Save anyway' })).toBeTruthy();
    expect(screen.getByText(/3 hours of practice in a day: Mar 8/)).toBeTruthy();
    await fill(u, 'End', '17:30');
    await u.click(screen.getByLabelText('Repeat every week'));
    for (const d of ['Tue', 'Wed']) await u.click(screen.getByRole('button', { name: d }));
    await fill(u, 'Last day', '2027-03-17');
    await u.click(screen.getByRole('button', { name: 'Save 6 practices' }));
    await waitFor(() => expect(stored()).toHaveLength(6));
    expect(stored()[0]).toMatchObject({ title: 'Team practice', kind: 'practice', who: 'team' });
    await u.click(screen.getByRole('button', { name: 'Edit' }));
    await fill(u, 'Date', '2027-03-07');
    expect(screen.getByText(/Sunday practice: Mar 7/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Delete this and later ones' }));
    await u.click(screen.getByRole('button', { name: 'Tap again to delete 6' }));
    await waitFor(() => expect(stored()).toHaveLength(0));
  });

  it('makes groups of two in January, moves a pitcher, and calls three open throwing', async () => {
    const u = await open();
    await u.click(screen.getByRole('button', { name: 'Make groups' }));
    await fill(u, 'Date', '2027-01-06');
    await fill(u, 'First group starts', '15:30');
    await u.click(screen.getByRole('button', { name: 'Save groups' }));
    await waitFor(() => expect(stored().map((e) => [e.start, e.end, e.kind, e.players])).toEqual([
      ['15:30', '15:50', 'lesson', ['Avery S.', 'Blake T.']], ['15:50', '16:10', 'lesson', ['Casey R.', 'Drew M.']], ['16:10', '16:30', 'lesson', ['Ellis K.']],
    ]));
    await u.click(screen.getByRole('button', { name: 'Change group 1' }));
    await u.click(screen.getByRole('button', { name: /^Casey R\./ }));
    expect(screen.getByText(/Three or more before Feb 26 is open throwing/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Blake T.' }));
    expect(screen.getByText(/teach all you want, with nobody else/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(stored().map((e) => e.players)).toEqual([['Avery S.', 'Casey R.'], ['Drew M.'], ['Ellis K.']]));
  });
});

describe('group rules', () => {
  const practice = (p: Partial<SchedEvent>): SchedEvent => ({ id: Math.random().toString(36), date: '2027-03-01', start: '15:00', end: '17:00', kind: 'practice', title: '', place: '', level: 'All', plan: '', coachNote: '', groupMin: 0, built: false, updatedAt: '', ...p });
  it('counts 3 hours for each player, not for the field', () => {
    const team = practice({ who: 'team' });
    const a = practice({ who: 'picked', players: ['A'], start: '17:00', end: '18:00' });
    const b = practice({ who: 'picked', players: ['B'], start: '18:00', end: '19:00' });
    expect(dayProblems([team, a, b], ['A', 'B'])).toEqual([]);
    expect(dayProblems([team, a, { ...b, players: ['A'] }], ['A', 'B'])[0]).toMatch(/3 hours/);
    expect(dayProblems([practice({ level: 'Varsity' }), practice({ level: 'JV', start: '17:00', end: '19:00' })], ['A'])).toEqual([]);
    expect(dayProblems([a, { ...b, players: ['A'], start: '17:30' }], [])[0]).toMatch(/same time \(A\)/);
  });
  it('names a pitcher whose groups leave him short of 10 practice days', () => {
    const built = buildSchedule(S, []).map((e) => (e.date === '2027-03-05' ? { ...e, who: 'picked' as const, players: ['A'] } : e));
    const text = checks(built, [], ['A', 'B']).map((c) => c.text).join('\n');
    expect(text).toMatch(/Each player needs 10: B has 9/);
  });
  it('deals groups to whoever has had the fewest, once a day, across repeats', () => {
    const names = ['A', 'B', 'C', 'D', 'E'];
    const g = makeGroups({ dates: ['2027-01-06', '2027-01-13', '2027-03-03'], start: '15:00', minutes: 20, groups: 2, size: 2, place: '', lead: '', plan: '' }, [], names);
    const n = [...turnCount(g, names).values()];
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
    expect(g.map((e) => e.kind)).toEqual(['lesson', 'lesson', 'lesson', 'lesson', 'practice', 'practice']);
  });
  it('keeps the pitcher list on the roster', () => {
    const r = (id: string, name: string, gone = false) => ({ id, name, gone });
    const one = syncPitchers({ pitchers: ['Ann B.', 'RJ R.', 'Typed T.'] }, [r('1', 'Ann B.'), r('2', 'Ann B.'), r('3', 'RJ R.', true)])!;
    expect(one.pitchers).toEqual(['Ann B.', 'Ann B. 2', 'Typed T.']);
    expect(one.ids).toEqual({ 'Ann B.': '1', 'Ann B. 2': '2' });
    expect(syncPitchers(one, [r('1', 'Ann B.'), r('2', 'Ann B.')])).toBeNull();
    expect(syncPitchers({ pitchers: ['Typed T.'], ids: one.ids }, [r('1', 'Ann B.'), r('2', 'Ann B.')])).toBeNull(); // taken off by hand, stays off
    expect(syncPitchers(one, [r('1', 'Ann C.'), r('2', 'Ann B.')])!.renamed).toEqual({ 'Ann B.': 'Ann C.' });
    expect(syncPitchers(one, [])).toBeNull();
  });
  it('reads games however they are written', () => {
    const read = (t: string) => parseGames(t, 'JV').games.map((g) => [g.date, g.start, g.title])[0];
    expect(read('Thu, Mar 25 at Eagle at 4:30 PM')).toEqual(['2027-03-25', '16:30', 'at Eagle']);
    expect(read('4/6/27\t7:00p\tvs. Mountain Home')).toEqual(['2027-04-06', '19:00', 'vs Mountain Home']);
    expect(read('2027-04-10 Sun Valley 11:00 AM')).toEqual(['2027-04-10', '11:00', 'vs Sun Valley']);
    expect(read('3/16 @ Rocky Mountain')).toEqual(['2027-03-16', '', 'at Rocky Mountain']);
    expect(parseGames('2/31 vs Kuna\n3/9', 'JV').unread).toEqual(['2/31 vs Kuna', '3/9']);
  });
});

describe('varsity, JV and freshman pages', () => {
  const player = (id: string, lastName: string, x: Partial<Athlete> = {}): Athlete => ({
    id, firstName: 'Test', lastName, preferredName: '', pronunciation: '', birthDate: '', gradYear: 2029, level: '', jersey: '', throws: 'R', positions: ['P'], photo: null,
    pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '', ...x,
  });
  const ev = (x: Partial<SchedEvent>): SchedEvent => ({ id: 'e', date: '2027-03-02', start: '15:30', end: '17:30', kind: 'practice', title: 'Team practice', place: '', level: 'All', plan: '', coachNote: '', groupMin: 0, built: false, updatedAt: '', ...x });
  const row = (e: SchedEvent) => ({ id: e.id, kind: 'event', data: e, by_name: '' });
  const events = () => server.items.filter((x) => x.kind === 'event').map((x) => x.data as SchedEvent);

  it('gives a team its own things and what every team shares, not pitching groups or other teams', () => {
    expect(onTeam(ev({ level: 'JV' }), 'JV')).toBe(true);
    expect(onTeam(ev({}), 'JV')).toBe(true);
    expect(onTeam(ev({ level: 'Varsity' }), 'JV')).toBe(false);
    expect(onTeam(ev({ who: 'picked', players: ['A'] }), 'JV')).toBe(false);
    expect([eventLabel(ev({ level: 'JV' })), eventLabel(ev({})), eventLabel(ev({ level: 'JV', kind: 'game', title: 'vs Eagle' }))]).toEqual(['JV practice', 'Team practice', 'JV vs Eagle']);
  });

  it('shows one team, and a game or practice added there goes to that team', async () => {
    localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}');
    server.items = [row(ev({ id: 'v', kind: 'game', level: 'Varsity', title: 'vs Borah', date: '2027-03-10' })), row(ev({ id: 'j', kind: 'game', level: 'JV', title: 'at Eagle', date: '2027-04-08' }))];
    const u = userEvent.setup();
    render(<TeamsPage pick="JV" show={null} />);
    expect(await screen.findByText('JV at Eagle')).toBeTruthy();
    expect(screen.queryByText(/Borah/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Make groups' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Add games' }));
    expect(screen.getByRole('button', { name: 'Put in the 2 posted games' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Team' })).toBeNull();
    await u.type(screen.getByLabelText('Other team'), 'Kuna');
    await u.type(screen.getByLabelText('Date'), '2027-03-24');
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(events().find((e) => e.title === 'vs Kuna')?.level).toBe('JV'));
    await u.click(screen.getByRole('button', { name: 'Add practice' }));
    await u.clear(screen.getByLabelText('Date'));
    await u.type(screen.getByLabelText('Date'), '2027-03-02');
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(events().find((e) => e.kind === 'practice')).toMatchObject({ level: 'JV', who: 'team', date: '2027-03-02' }));
    expect(await screen.findByText('JV practice')).toBeTruthy();
  });

  it('narrows the whole schedule to one team', async () => {
    localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}');
    server.items = [row(ev({ id: 'v', kind: 'game', level: 'Varsity', title: 'vs Borah', date: '2027-03-10' })), row(ev({ id: 'j', kind: 'game', level: 'JV', title: 'at Eagle', date: '2027-04-08' }))];
    const u = userEvent.setup();
    render(<SchedulePage />);
    await u.click(await screen.findByRole('button', { name: 'Games' }));
    expect(screen.getByText('Varsity vs Borah')).toBeTruthy();
    await u.selectOptions(screen.getByLabelText('Team'), 'JV');
    expect(screen.queryByText('Varsity vs Borah')).toBeNull();
    expect(screen.getByText('JV at Eagle')).toBeTruthy();
  });

  it('puts players on a team, moves them, and offers the depth chart only for pitchers with no team', async () => {
    await db.athletes.bulkAdd([player('a', 'Ash', { jersey: '7' }), player('b', 'Birch'), player('c', 'Cedar', { level: 'Varsity' }), player('d', 'Dogwood', { positions: ['SS'] }), player('x', 'Coach', { staff: true })]);
    const spot = { team: 'JV', role: 'starters' } as const;
    await db.depth.put(placeAt(placeAt(emptyChart(), { ...spot, index: 0 }, 'a'), { ...spot, index: 1 }, 'c'));
    const u = userEvent.setup();
    render(<TeamsPage pick="JV" show="players" />);
    await u.click(await screen.findByRole('button', { name: 'Put him on JV' }));
    await waitFor(async () => expect((await db.athletes.get('a'))).toMatchObject({ level: 'JV', jersey: '7' }));
    expect((await db.athletes.get('c'))!.level).toBe('Varsity');
    await u.click(await screen.findByRole('button', { name: 'Change who is on it' }));
    expect(screen.queryByRole('button', { name: /Coach/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: /Cedar\s*Varsity/ }));
    await u.click(screen.getByRole('button', { name: /Dogwood/ }));
    await u.click(await screen.findByRole('button', { name: /Ash/, pressed: true }));
    await waitFor(async () => expect((await db.athletes.toArray()).filter((a) => a.level === 'JV').map((a) => a.id).sort()).toEqual(['c', 'd']));
    await u.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('heading', { name: 'Position players, 1' })).toBeTruthy();
  });
});
