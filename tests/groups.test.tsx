import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ items: [] as Array<{ id: string; kind: string; data: never }>, clock: 0 }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' }, access_token: 't' } } }) },
    rpc: async () => ({ data: 'team-1', error: null }),
    from: (table: string) => (table === 'coaches' ? { select: () => ({ order: async () => ({ data: [{ user_id: 'u1', name: 'x', is_owner: true }, { user_id: 'u2', name: 'Coach Two', is_owner: false }], error: null }) }) } : {
      select: () => ({
        order: () => ({ limit: async () => ({ data: [{ updated_at: String(server.clock) }], count: server.items.length, error: null }) }),
        limit: async () => ({ data: structuredClone(server.items), error: null }),
      }),
      upsert: async (rows: typeof server.items) => { server.clock++; for (const r of rows) { server.items = server.items.filter((x) => x.id !== r.id); server.items.push(JSON.parse(JSON.stringify(r))); } return { data: null, error: null }; },
    }),
  }),
}));

import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { makeGroups, syncPitchers } from '../src/lib/groups';
import { dealRest, place, setCount, type Squad } from '../src/lib/squads';
import { dayProblems, forPlayer, forSharing, turnCount, type SchedEvent } from '../src/lib/schedule';
import { GroupsPage } from '../src/pages/Groups';
import { SchedulePage } from '../src/pages/Schedule';
import type { Athlete } from '../src/types';

const sq = (...ids: string[]): Squad => ({ name: '', lead: '', ids });
const plan = { start: '16:00', minutes: 20, groups: 0, size: 0, place: '', lead: '', plan: '' };
const player = (id: string, firstName: string, positions: string[] = []) => ({ id, firstName, lastName: 'Zed', preferredName: '', positions, level: '', archived: false }) as unknown as Athlete;

beforeEach(async () => { localStorage.clear(); localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}'); server.items = []; await clearAll(db); });
afterEach(cleanup);

describe('group rules', () => {
  it('keeps a player in one group, and frees the players of a group taken away', () => {
    const g = place(place([sq('a'), sq('b')], 'a', 1), 'c', 0);
    expect(g.map((x) => x.ids)).toEqual([['c'], ['b', 'a']]);
    expect(place(g, 'c', 0)[0].ids).toEqual([]);
    expect(setCount(g, 1).map((x) => x.ids)).toEqual([['c']]);
    expect(setCount(g, 99)).toHaveLength(10);
  });
  it('splits whoever is left evenly, moves nobody, and drops players who left the roster', () => {
    const out = dealRest([sq('a', 'b', 'gone'), sq(), sq()], ['c', 'd', 'e', 'f'], new Set('abcdef'));
    expect(out[0].ids).toEqual(['a', 'b']);
    expect(out.map((g) => g.ids.length)).toEqual([2, 2, 2]);
  });
  it('puts standing groups on the schedule back to back or together, without counting hitting as a pitching turn', () => {
    const fixed = [{ name: '', lead: 'Coach Two', players: ['A', 'B', 'C'] }, { name: '', lead: '', players: [] }, { name: 'Early', lead: '', players: ['D'] }];
    const rows = makeGroups({ ...plan, dates: ['2027-03-01'], part: 'hit', fixed }, [], ['A', 'B', 'C', 'D']);
    expect(rows.map((e) => [e.title, e.start, e.lead, e.players])).toEqual([['Hitting group 1', '16:00', 'Coach Two', ['A', 'B', 'C']], ['Hitting: Early', '16:20', '', ['D']]]);
    expect([...turnCount(rows, ['A', 'D']).values()]).toEqual([0, 0]);
    expect(makeGroups({ ...plan, dates: ['2027-03-01'], fixed, together: true }, [], []).map((e) => e.start)).toEqual(['16:00', '16:00']);
    expect(makeGroups({ ...plan, dates: ['2027-01-20'], part: 'hit', fixed }, [], []).map((e) => e.kind)).toEqual(['open', 'lesson']);
  });
  it('a group inside team practice does not add to a player\u2019s hours', () => {
    const team = { id: 't', date: '2027-03-01', start: '15:30', end: '18:30', kind: 'practice', who: 'team', level: 'All', title: '' } as SchedEvent;
    const [g] = makeGroups({ ...plan, dates: ['2027-03-01'], fixed: [{ name: '', lead: '', players: ['A'] }] }, [], []);
    expect(dayProblems([team, g], ['A'])).toEqual([]);
    expect(dayProblems([team, { ...g, start: '19:00', end: '19:20' }], ['A'])).toHaveLength(1);
  });
  it('each phone gets only its own group', () => {
    const s = forSharing([], [], {}, [{ title: 'Hitting group 1', lead: 'Coach Two', ids: ['a', 'b'] }, { title: 'Pitching group 2', lead: '', ids: ['b'] }]);
    expect(forPlayer(s, 'a')!.myGroups).toEqual([{ title: 'Hitting group 1', lead: 'Coach Two' }]);
    expect(JSON.stringify(forPlayer(s, 'a'))).not.toMatch(/"b"|ids/);
  });
  it('gives position players a name of their own, without pitching turns', () => {
    const r = [{ id: '1', name: 'Sam P.', gone: false }, { id: '2', name: 'Sam P.', gone: false, field: true }];
    const a = syncPitchers({ pitchers: [] }, r)!;
    expect([a.pitchers, a.ids, a.fieldIds]).toEqual([['Sam P.'], { 'Sam P.': '1' }, { 'Sam P. 2': '2' }]);
    expect(syncPitchers(a, r)).toBeNull();
    const b = syncPitchers(a, [r[0], { id: '2', name: 'Lee Q.', gone: false }])!;
    expect([b.pitchers, b.fieldIds, b.renamed]).toEqual([['Lee Q.', 'Sam P.'], {}, { 'Sam P. 2': 'Lee Q.' }]);
  });
});

describe('the groups page', () => {
  it('picks how many, splits the hitters, moves one, and puts them on the schedule', async () => {
    await db.athletes.bulkPut([player('a', 'Ari', ['SS']), player('b', 'Bo', ['C']), player('c', 'Cy', ['CF', 'P']), player('d', 'Dee')]);
    const u = userEvent.setup();
    const saved = () => (server.items.find((x) => x.id === 'groups-hit-All')?.data as unknown as { groups: Squad[] } | undefined)?.groups.map((g) => g.ids);
    render(<GroupsPage side="hit" team={null} />);
    await u.click(await screen.findByRole('button', { name: 'One more group' }));
    await u.click(screen.getByRole('button', { name: 'One more group' }));
    await u.click(await screen.findByRole('button', { name: 'Split everyone evenly' }));
    await waitFor(() => expect(saved()).toEqual([['a', 'c'], ['b']]));
    expect(within(screen.getByRole('list', { name: 'Players' })).queryByText('Dee Zed')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Ari Zed, Group 2' }));
    await waitFor(() => expect(saved()).toEqual([['c'], ['b', 'a']]));
    await u.click(screen.getByText('Add a pitcher who hits'));
    await u.click(screen.getByRole('button', { name: 'Dee Zed, Group 1' }));
    await waitFor(() => expect(saved()).toEqual([['c', 'd'], ['b', 'a']]));
    await waitFor(() => expect(server.items.some((x) => x.id === 'settings')).toBe(true));
    cleanup();
    render(<SchedulePage groups="hit-All" />);
    await screen.findByRole('heading', { name: 'Make groups' });
    await u.clear(screen.getByLabelText('Date')); await u.type(screen.getByLabelText('Date'), '2027-03-01');
    await u.type(screen.getByLabelText('First group starts'), '16:00');
    await u.click(screen.getByRole('button', { name: 'Save groups' }));
    const events = () => server.items.filter((x) => x.kind === 'event').map((x) => x.data as SchedEvent).sort((a, b) => a.start.localeCompare(b.start));
    await waitFor(() => expect(events()).toHaveLength(2));
    expect(events().map((e) => [e.title, e.start, e.part, e.players])).toEqual([['Hitting group 1', '16:00', 'hit', ['Cy Z.', 'Dee Z.']], ['Hitting group 2', '16:20', 'hit', ['Ari Z.', 'Bo Z.']]]);
  });
});
