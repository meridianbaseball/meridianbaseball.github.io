import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Gameday } from '../src/components/Gameday';
import { db } from '../src/db';
import { emptyChart } from '../src/lib/depth';
import { available, backOn, defaultGame, emptyLineup, gamesFrom, lastLineup, setSpot, stateRest, thrownBy, type ArmInfo, type Count, type Game, type GameDay, type Lineup } from '../src/lib/gameday';
import { gamesIntoRecords, syncGames, useGameday, type GamedayStore } from '../src/lib/gamedayStore';
import type { TeamArms } from '../src/lib/gamedayServer';
import { isPitcher, playsField } from '../src/lib/positions';

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const days = (o: Record<string, [number, ...GameDay['levels']]>) => new Map(Object.entries(o).map(([d, [n, ...levels]]) => [d, { n, levels: levels.length ? levels : ['Varsity' as const] }]));
const FINE: ArmInfo = { entries: [], hold: { open: false, cleared: null }, trainer: false, intakes: [] };
const G = (date: string, level: Game['level'] = 'Varsity'): Game => ({ key: `${date}|${level}`, date, level, title: 'vs Test', start: '' });
const see = (date: string, games: Map<string, GameDay>, mound: Record<string, number> = {}, arm = FINE, level: Game['level'] = 'Varsity', today = date) =>
  available({ who: 'a', game: G(date, level), today, counts: [], thrown: { games, mound: new Map(Object.entries(mound)) }, arm });

describe('Idaho rest', () => {
  it('follows the varsity charts at every edge, early and late', () => {
    const back = (day: string, n: number, level: 'Varsity' | 'JV' = 'Varsity') => Number(backOn(days({ [day]: [n, level] }), day.slice(0, 8) + String(Number(day.slice(8)) + 1).padStart(2, '0')).slice(8)) - Number(day.slice(8)) - 1;
    expect([28, 29, 49, 50, 70, 71, 88].map((n) => back('2027-03-10', n))).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect([35, 36, 60, 61, 85, 86, 110].map((n) => back('2027-04-10', n))).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect([28, 29, 49, 50, 70].map((n) => back('2027-03-10', n, 'JV'))).toEqual([0, 2, 2, 3, 3]);
    expect([25, 26, 35, 36, 60, 61, 85].map((n) => back('2027-04-10', n, 'JV'))).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
  it('matches the example on the sheet: a big Tuesday means Saturday', () => {
    expect(backOn(days({ '2027-04-13': [90] }), '2027-04-14')).toBe('2027-04-17');
  });
  it('never three days in a row, and 100 or 60 over two days rests two', () => {
    expect(stateRest(days({ '2027-04-12': [5], '2027-04-13': [5] }), '2027-04-14')).toMatch(/three in a row/);
    expect(backOn(days({ '2027-04-12': [5], '2027-04-13': [5] }), '2027-04-14')).toBe('2027-04-15');
    expect(backOn(days({ '2027-04-12': [25, 'JV'], '2027-04-13': [35, 'JV'] }), '2027-04-14')).toBe('2027-04-16');
  });
  it('uses the varsity chart for a pitcher at both levels, and the longer rest when the level is not known', () => {
    expect(backOn(days({ '2027-03-20': [10], '2027-03-22': [40, 'JV'] }), '2027-03-23')).toBe('2027-03-24');
    expect(backOn(days({ '2027-03-22': [40, null] }), '2027-03-23')).toBe('2027-03-25');
  });
});

describe('pitches available', () => {
  it('is the smaller of Idaho and his arm', () => {
    const a = see('2027-03-20', days({ '2027-03-13': [45] }));
    expect([a.state, a.idaho, a.arm, a.left]).toEqual(['ready', 88, 55, 55]);
    const b = see('2027-04-20', days({ '2027-04-13': [105] }));
    expect([b.idaho, b.arm, b.left, b.why]).toEqual([110, 115, 110, 'Idaho limit']);
  });
  it('takes yesterday and today off both', () => {
    const a = see('2027-04-20', days({ '2027-04-13': [100], '2027-04-19': [30], '2027-04-20': [12] }));
    expect([a.idaho, a.arm, a.left]).toEqual([58, 68, 58]);
    const jv = see('2027-04-20', days({ '2027-04-13': [80, 'JV'], '2027-04-19': [20, 'JV'] }), {}, FINE, 'JV');
    expect(jv.idaho).toBe(40);
  });
  it('gives no number with nothing on record', () => {
    const a = see('2027-03-20', days({ '2027-03-05': [45] }));
    expect([a.state, a.left, a.arm]).toEqual(['ask', 0, null]);
    expect(a.why).toContain('Idaho allows 88');
  });
  it('bullpens never lower the Idaho number, but a big one rests him by our own rule', () => {
    const a = see('2027-03-20', days({}), { '2027-03-19': 35 });
    expect([a.state, a.idaho]).toEqual(['no', 88]);
    expect(a.why).toMatch(/Our rule/);
    expect(see('2027-03-20', days({}), { '2027-03-19': 20, '2027-03-13': 40 }).left).toBe(30);
  });
  it('soreness, pain, a hold or the trainer beat the count, and the reason never says how sore', () => {
    const base = days({ '2027-03-13': [45] });
    const arm = (o: Partial<ArmInfo>) => see('2027-03-20', base, {}, { ...FINE, ...o });
    expect(arm({ entries: [{ date: '2027-03-20', scale: 2, flag: '' }] })).toMatchObject({ state: 'ready', noCheckIn: false });
    for (const scale of [4, 6, 9]) { const a = arm({ entries: [{ date: '2027-03-20', scale, flag: '' }] }); expect([a.state, a.left, a.why]).toEqual(['no', 0, 'Sore arm, no mound']); }
    expect(arm({ entries: [{ date: '2027-03-20', scale: 0, flag: 'pain' }] }).why).toBe('Athletic trainer first');
    expect(arm({ entries: [{ date: '2027-03-16', scale: 0, flag: 'pain' }] }).state).toBe('no');
    expect(arm({ hold: { open: true, cleared: null } }).state).toBe('no');
    expect(arm({ trainer: true }).state).toBe('no');
    expect(arm({ entries: [{ date: '2027-03-19', scale: 6, flag: '' }] }).why).toBe('Easing back into throwing');
  });
  it('counts a game once, whoever entered it', () => {
    const count: Count = { game: 'g', date: '2027-03-13', level: 'JV', who: 'a', n: 40 };
    const other = [
      { athleteId: 'a', date: '2027-03-13', kind: 'outing' as const, count: 42, note: 'From his phone: Game', remoteId: 'r1' },
      { athleteId: 'a', date: '2027-03-13', kind: 'outing' as const, count: 40, note: 'Game', remoteId: 'game:c:g:a' },
      { athleteId: 'a', date: '2027-03-10', kind: 'outing' as const, count: 30, note: 'Game' },
      { athleteId: 'a', date: '2027-03-06', kind: 'outing' as const, count: 25, note: 'Simulated game' },
    ];
    const t = thrownBy('a', [count], [], other);
    expect([...t.games]).toEqual([['2027-03-13', { n: 40, levels: ['JV'] }], ['2027-03-10', { n: 30, levels: [null] }]]);
    expect([...t.mound]).toEqual([['2027-03-06', 25]]);
  });
});

describe('games and lineup', () => {
  it('opens on today or the next game, and falls back to the posted schedule', () => {
    const games = gamesFrom([]);
    expect(defaultGame(games, '2026-12-31')).toMatchObject({ date: '2027-03-10', title: 'vs Borah' });
    expect(defaultGame(games, '2027-03-24')).toMatchObject({ date: '2027-03-25', level: 'JV' });
    expect(new Set(games.map((g) => g.key)).size).toBe(games.length);
  });
  it('a player holds one place, the starter takes the mound, and fielders carry to the next game', () => {
    const ann = { id: 'x', name: 'X' }; const bo = { id: 'y', name: 'Y' };
    let l: Lineup = setSpot(emptyLineup(G('2027-03-10')), 'starter', ann);
    expect(l.spots.P).toEqual(ann);
    l = setSpot(setSpot(l, 'P', bo), 'SS', ann);
    expect([l.starter, l.spots.P, l.spots.SS]).toEqual([ann, bo, ann]);
    l = setSpot(l, 'CF', ann);
    expect(l.spots.SS).toBeUndefined();
    const next = lastLineup([l], G('2027-03-11'))!;
    expect([next.spots, next.starter, next.game]).toEqual([{ CF: ann }, null, '2027-03-11|Varsity']);
  });
  it('everyone entered so far is a pitcher', () => {
    expect([isPitcher({ positions: [] }), isPitcher({ positions: ['SS'] }), isPitcher({ positions: ['P', 'SS'] }), playsField({ positions: ['P', 'SS'] }), playsField({ positions: ['P'] })]).toEqual([true, false, true, true, false]);
  });
});

function team(): TeamArms {
  const depth = emptyChart();
  depth.teams.Varsity.starters[0] = 'a'; depth.teams.Varsity.closers[0] = 'c'; depth.teams.Varsity.relievers[0] = 'b'; depth.teams.JV.starters[0] = 'd';
  const P = (id: string, name: string) => ({ id, name, pitcher: true, field: false, positions: ['P'] });
  return {
    players: [P('a', 'Test A.'), P('b', 'Test B.'), P('c', 'Test C.'), P('d', 'Test D.'), { id: 's', name: 'Field S.', pitcher: false, field: true, positions: ['SS'] }],
    depth, pitches: [],
    other: ['a', 'b', 'c', 'd'].map((athleteId, i) => ({ athleteId, date: '2027-03-04', kind: 'outing' as const, count: 50 - i * 10, note: 'Simulated game' })),
    arms: new Map(['a', 'b', 'c', 'd'].map((id) => [id, id === 'b' ? { ...FINE, hold: { open: true, cleared: null } } : FINE])),
  };
}
function Page() {
  const [counts, setCounts] = useState<Count[]>([]);
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const store: GamedayStore = {
    counts, lineups, unsent: 0, error: '',
    setCount: (c) => setCounts((x) => [...x.filter((y) => y.who !== c.who || y.game !== c.game), c]),
    editLineup: (g, fn) => setLineups((x) => [...x.filter((y) => y.game !== g), fn(x.find((y) => y.game === g) ?? null)]),
  };
  return <Gameday team={team()} store={store} events={[]} today="2027-03-10" />;
}

describe('the screen', () => {
  it('shows who is available, counts down as pitches go in, and fills the lineup', async () => {
    const user = userEvent.setup();
    render(<Page />);
    const ready = screen.getByRole('region', { name: 'Available' });
    expect(within(ready).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringMatching(/^60Test A\./), expect.stringMatching(/^35Test C\./)]);
    expect(screen.getByRole('region', { name: 'Not available' }).textContent).toMatch(/Test B\.Athletic trainer first/);
    expect(ready.textContent).not.toContain('Field S.');
    await user.click(within(ready).getByRole('button', { name: /Test A\./ }));
    const box = screen.getByLabelText('Test A. pitches this game');
    await user.clear(box); await user.type(box, '28{Enter}');
    await user.click(screen.getByRole('button', { name: 'One more' }));
    expect(within(ready).getByRole('button', { name: /Test A\./ }).textContent).toMatch(/^31/);
    expect(ready.textContent).toContain('he can pitch again Fri, Mar 12');

    await user.click(screen.getByRole('button', { name: 'Lineup' }));
    expect(screen.getByRole('button', { name: 'Closer: Test C.' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Starting pitcher: open' }));
    await user.click(screen.getByRole('button', { name: /Test A\./ }));
    expect(screen.getByRole('button', { name: 'Pitching now: Test A.' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Shortstop: open' }));
    await user.click(screen.getByRole('button', { name: /Field S\./ }));
    await user.click(screen.getByRole('button', { name: 'Catcher: open' }));
    await user.type(screen.getByLabelText('Someone not listed'), 'Made U.{Enter}');
    expect(screen.getByRole('button', { name: 'Shortstop: Field S.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Catcher: Made U.' })).toBeTruthy();
  });
});

describe('saving', () => {
  const count = (n: number): Count => ({ game: 'g', date: '2027-03-10', level: 'Varsity', who: 'a', n });
  function fake() {
    const s = { rows: [] as Array<{ id: string }>, down: true };
    const sb = {
      rpc: async () => ({ data: 'team-1', error: null }),
      from: () => ({
        upsert: async (r: Array<{ id: string }>) => { s.rows = [...s.rows.filter((x) => !r.some((y) => y.id === x.id)), ...r]; return { data: null, error: null }; },
        select: () => ({ order: () => ({ limit: async () => ({ data: structuredClone(s.rows), error: null }) }) }),
      }),
    };
    return { s, get: async () => { if (s.down) throw new Error('offline'); return sb as never; } };
  }
  it('keeps counts with no signal and sends them when it is back', async () => {
    const f = fake();
    let store!: GamedayStore;
    const Probe = () => { store = useGameday(f.get); return <p>{store.unsent} waiting</p>; };
    render(<Probe />);
    store.setCount(count(12)); store.setCount(count(13));
    await screen.findByText('1 waiting');
    cleanup(); render(<Probe />);
    expect(store.counts).toEqual([count(13)]);
    f.s.down = false;
    window.dispatchEvent(new Event('online'));
    await screen.findByText('0 waiting');
    await waitFor(() => expect(f.s.rows).toMatchObject([{ id: 'c:g:a', data: count(13) }]));
  });
  it('a game goes into his throwing record once, follows changes, and stops his own log counting twice', async () => {
    await db.otherThrows.clear();
    await db.otherThrows.add({ athleteId: 'a', date: '2027-03-10', kind: 'outing', count: 40, note: 'From his phone: Game', at: '', remoteId: 'r1' });
    const f = fake(); f.s.down = false;
    f.s.rows = [{ id: 'c:g:a', kind: 'count', data: count(40) } as never];
    await syncGames(db, await f.get());
    await gamesIntoRecords(db, [count(45)]);
    const outings = (await db.otherThrows.toArray()).filter((o) => o.kind === 'outing');
    expect(outings).toMatchObject([{ count: 45, note: 'Game', remoteId: 'game:c:g:a' }]);
    await gamesIntoRecords(db, [count(0)]);
    expect((await db.otherThrows.toArray()).filter((o) => o.kind === 'outing')).toEqual([]);
  });
});
