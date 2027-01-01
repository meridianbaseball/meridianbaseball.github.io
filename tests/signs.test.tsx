import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { answered, canTest, choicesFor, current, daysSoFar, dueSigns, isTestDay, knows, loadPractice, score, teamScore, testedToday, type Board, type Practice, type Sign } from '../src/lib/signs';
import { MentalPanel, Quiz, PlayerSigns, useMySigns, type SignsStart } from '../src/components/Signs';
import { SignsCoach, SignsForPlayer } from '../src/components/SignsCoach';

vi.mock('../src/plan/photo', () => ({ shrinkPhoto: async () => 'data:image/jpeg;base64,AAAA', PHOTO_MAX: 480 }));

// Made-up signs on purpose. The code is public, so a real one never goes in a test.
const mk = (n: number, more: Partial<Sign> = {}): Sign => ({ id: `s${n}`, meaning: `Meaning ${n}`, look: `Look ${n}`, aid: '', media: [], v: 1, shared: true, created_at: `2027-01-0${n}`, ...more });
const now = new Date('2027-01-05T18:00:00Z');

/** Just enough of the server for these screens. */
function server(signs: Sign[]) {
  const t: Record<string, Array<Record<string, unknown>>> = { team_signs: signs as never, sign_practice: [], sign_rounds: [], sign_round_totals: [], sign_checks: [], players: [{ id: 'p1', first_name: 'Avery', last_name: 'Stone', staff: false, active: true }, { id: 'p2', first_name: 'Riley', last_name: 'Vale', staff: false, active: true }] };
  const files: string[] = [];
  const fail = { insert: false };
  const board = { now: null as Board | null };
  const from = (name: string) => {
    const f: Array<(r: Record<string, unknown>) => boolean> = [];
    let op: () => unknown = () => t[name].filter((r) => f.every((x) => x(r)));
    const q: Record<string, unknown> = {
      select: () => q, order: () => q,
      range: (a: number, b: number) => { const all = op; op = () => (all() as unknown[]).slice(a, b + 1); return q; },
      maybeSingle: () => { const all = op; op = () => (all() as unknown[])[0] ?? null; return q; },
      eq: (k: string, v: unknown) => { f.push((r) => k === 'team_id' || r[k] === v); return q; },
      insert: (v: Record<string, unknown>) => { op = () => { if (fail.insert) throw new Error('no'); t[name].push({ ...(name === 'sign_checks' && { at: new Date().toISOString() }), id: `n${t[name].length}`, v: 1, created_at: `z${t[name].length}`, ...v }); }; return q; },
      update: (v: object) => { op = () => { t[name].filter((r) => f.every((x) => x(r))).forEach((r) => Object.assign(r, v)); }; return q; },
      delete: () => { op = () => { t[name] = t[name].filter((r) => !f.every((x) => x(r))); }; return q; },
      upsert: (v: Record<string, unknown>) => { op = () => { t[name] = [...t[name].filter((r) => !(r.player_id === v.player_id && r.sign_id === v.sign_id)), v]; }; return q; },
      then: (ok: (x: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => { try { return { data: structuredClone(op() ?? null), error: null }; } catch (e) { return { data: null, error: e }; } }).then(ok, no),
    };
    return q;
  };
  const sb = {
    from, rpc: async (f: string) => ({ data: f === 'sign_board' ? board.now : 'team', error: null }),
    storage: { from: () => ({
      upload: async (p: string) => { files.push(p); return { error: null }; },
      remove: async (ps: string[]) => { for (const p of ps) files.splice(files.indexOf(p), 1); return { error: null }; },
      createSignedUrls: async (ps: string[]) => ({ data: ps.map((path) => ({ path, signedUrl: `https://files.test/${path}` })), error: null }),
    }) },
  } as unknown as SupabaseClient;
  return { t, files, fail, board, get: async () => sb };
}

beforeEach(() => { URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => undefined; localStorage.clear(); });
afterEach(() => cleanup());

describe('what comes up next', () => {
  it('a new sign is due, a right answer waits longer than a miss, and both wait at least until another day', () => {
    const s = mk(1);
    expect(dueSigns([s], [], now)).toEqual([s]);
    const ok = answered(s, 'p1', null, true, false, now);
    const miss = answered(s, 'p1', null, false, false, now);
    expect(new Date(miss.due!).getTime() - now.getTime()).toBeGreaterThan(12 * 3600_000);
    expect(new Date(ok.due!).getTime()).toBeGreaterThanOrEqual(new Date(miss.due!).getTime());
    expect(dueSigns([s], [ok], now)).toEqual([]);
    const again = answered(s, 'p1', ok, true, false, new Date(ok.due!));
    expect(new Date(again.due!).getTime() - new Date(ok.due!).getTime()).toBeGreaterThan(new Date(ok.due!).getTime() - now.getTime());
  });
  it('a sign that changed starts over, and its old test answer stops counting', () => {
    const p = answered(mk(1), 'p1', null, true, true, now);
    expect(score([mk(1)], [p])).toMatchObject({ right: 1, tested: 1 });
    expect(current(mk(1, { v: 2 }), [p])).toBeNull();
    expect(score([mk(1, { v: 2 })], [p])).toMatchObject({ right: 0, tested: 0 });
    expect(dueSigns([mk(1, { v: 2 })], [p], now)).toHaveLength(1);
  });
  it('practice after a test keeps the test answer', () => {
    const p = answered(mk(1), 'p1', null, false, true, now);
    expect(answered(mk(1), 'p1', p, true, false, now)).toMatchObject({ test_ok: false, tested_at: p.tested_at });
  });
  it('test choices hold the right answer once and no meaning twice', () => {
    const all = [mk(1), mk(2), mk(3, { meaning: 'meaning 2 ' }), mk(4), mk(5), mk(6)];
    for (let i = 0; i < 20; i++) {
      const c = choicesFor(all[0], all);
      expect(c).toHaveLength(4);
      expect(c.filter((x) => x === 'Meaning 1')).toHaveLength(1);
      expect(new Set(c.map((x) => x.trim().toLowerCase())).size).toBe(4);
    }
    expect(canTest([mk(1)])).toBe(false);
    expect(canTest([])).toBe(false);
  });
});

function Player({ get }: { get: () => Promise<SupabaseClient> }) {
  const mine = useMySigns(get, 'p1');
  const [start, setStart] = useState<SignsStart | null>(null);
  return start ? <PlayerSigns mine={mine} start={start} playerId="p1" getClient={get} onBack={() => setStart(null)} /> : <MentalPanel mine={mine} working={{ what: 'Test focus', cue: '', at: '2027-01-01' } as never} onOpen={setStart} />;
}

describe('a player', () => {
  it('practices from memory, sees a missed one again, and only the first answer is saved', async () => {
    const s = server([mk(1, { aid: 'Test aid' })]);
    const user = userEvent.setup();
    render(<Player get={s.get} />);
    const panel = await screen.findByRole('region', { name: 'Mental' });
    expect(panel.textContent).toContain('Test focus');
    expect(panel.textContent).toContain('You know: 0 of 1');
    await user.click(screen.getByRole('button', { name: 'Practice' }));
    expect(screen.queryByText('Meaning 1')).toBeNull();
    expect(screen.queryByText('Test aid')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show the answer' }));
    expect(screen.getByText('Meaning 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Missed it' }));
    expect(s.t.sign_rounds).toHaveLength(0);
    await user.click(await screen.findByRole('button', { name: 'Show the answer' }));
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(await screen.findByText('0 of 1 right the first time')).toBeTruthy();
    expect(s.t.sign_practice).toHaveLength(1);
    expect(s.t.sign_rounds).toMatchObject([{ player_id: 'p1', test: false, correct: 0, total: 1 }]);
    expect((s.t.sign_practice[0] as unknown as Practice).test_ok).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(await screen.findByRole('button', { name: 'Back to Today' }));
    expect((await screen.findByRole('region', { name: 'Mental' })).textContent).toContain('You know: 0 of 1');
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Meaning/);
  });
  it('takes the test and the coach sees the result', async () => {
    const s = server([mk(1), mk(2)]);
    const user = userEvent.setup();
    render(<Player get={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'Take the test' }));
    for (let i = 0; i < 2; i++) {
      const n = screen.getByText(/^Look \d/).textContent!.slice(-1);
      // Right on the first sign, wrong on the second.
      await user.click(within(screen.getByRole('group')).getByRole('button', { name: n === '1' ? 'Meaning 1' : 'Meaning 1' }));
      await user.click(await screen.findByRole('button', { name: 'Next' }));
    }
    expect(await screen.findByText('1 of 2 right')).toBeTruthy();
    expect(s.t.sign_rounds).toMatchObject([{ test: true, correct: 1, total: 2 }]);
    cleanup();
    render(<SignsCoach getClient={s.get} />);
    const box = await screen.findByRole('region', { name: 'Who knows them' });
    expect(box.textContent).toContain('1 of 2 right');
    expect(box.textContent).toContain('50% right');
    expect(box.textContent).toContain('1 of 2 players tested');
    expect(box.textContent).toContain('Last test: not tested yet');
    expect(box.textContent).toContain('Missed most: Meaning 2 (1 of 1)');
  });
  it('sees every player, most days to fewest, and a team score only when the server sends one', async () => {
    const s = server([mk(1), mk(2)]);
    s.board.now = { right: null, answers: null, players: [{ name: 'Riley V.', week: 3, all: 4, today: true, me: false }, { name: 'Avery S.', week: 0, all: 9, today: false, me: true }, { name: 'Pat C.', week: 0, all: 1, today: false, me: false, coach: true }] };
    const user = userEvent.setup();
    render(<Player get={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'See all the signs' }));
    let box = await screen.findByRole('region', { name: 'Who took the test' });
    const names = () => within(box).getAllByRole('listitem').map((x) => x.textContent!);
    expect(names()[0]).toMatch(/^Riley V\.3 of \d days, done today$/);
    expect(names()[1]).toMatch(/^Avery S\. \(you\)0 of \d days$/);
    await user.click(within(box).getByRole('button', { name: 'All time' }));
    expect(names()).toEqual(['Avery S. (you)9 days', 'Riley V.4 days, done today', 'Pat C., coach1 day']);
    expect(box.textContent).not.toContain('Team score');
    cleanup();
    s.board.now = { right: 15, answers: 20, players: [{ name: 'Avery S.', week: 1, all: 1, today: false, me: true }] };
    render(<Player get={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'See all the signs' }));
    box = await screen.findByRole('region', { name: 'Who took the test' });
    expect(box.textContent).toContain('Avery S. (you)');
    expect(box.textContent).toContain('Team score: 75% right');
  });
  it('sees nothing about signs until there are some', async () => {
    const s = server([]);
    function Only() { return <MentalPanel mine={useMySigns(s.get, 'p1')} onOpen={() => undefined} />; }
    const { container } = render(<Only />);
    await waitFor(() => expect(container.innerHTML).toBe(''));
  });
});

it('a video in the quiz is silent', () => {
  render(<Quiz signs={[mk(1, { media: [{ path: 'a', kind: 'video' }] })]} all={[]} links={{ a: 'https://files.test/a' }} test={false} onAnswer={async () => undefined} onDone={() => undefined} />);
  expect((screen.getByLabelText('The sign') as HTMLVideoElement).muted).toBe(true);
});

describe('a coach', () => {
  it('adds a sign with a picture and words, hidden until he shows it, then edits and deletes it', async () => {
    const s = server([]);
    const user = userEvent.setup();
    render(<SignsCoach getClient={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'Add a sign' }));
    await user.type(screen.getByLabelText('What it means'), 'Test meaning');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    await user.upload(screen.getByLabelText('Add a video or picture'), new File(['x'], 'a.png', { type: 'image/png' }));
    await screen.findByAltText('Picture');
    await user.type(screen.getByLabelText('Memory aid'), 'Test aid');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Test meaning')).toBeTruthy();
    expect(screen.getByText('Only coaches can see these.')).toBeTruthy();
    expect(s.t.team_signs[0]).toMatchObject({ shared: false, v: 1 });
    expect(s.files).toHaveLength(1);
    expect(s.files[0]).toMatch(/^team\/.+\.jpg$/);
    await user.click(screen.getByRole('button', { name: 'Show to players' }));
    expect(await screen.findByText('Every player with a login can study these.')).toBeTruthy();
    // A new aid keeps practice; new words start it over.
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.type(screen.getByLabelText('Memory aid'), ' two');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Test aid two');
    expect(s.t.team_signs[0].v).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.type(screen.getByLabelText('The sign in words'), 'New look');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('New look');
    expect(s.t.team_signs[0].v).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(s.t.team_signs).toHaveLength(0));
    expect(s.files).toHaveLength(0);
  });
  it('leaves no file behind when the sign itself fails to save, and turns away a video that is too big', async () => {
    const s = server([]);
    s.fail.insert = true;
    const user = userEvent.setup();
    render(<SignsCoach getClient={s.get} />);
    await user.click(await screen.findByRole('button', { name: 'Add a sign' }));
    const big = new File(['x'], 'a.mov', { type: 'video/quicktime' });
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    await user.upload(screen.getByLabelText('Add a video or picture'), big);
    expect((await screen.findByRole('alert')).textContent).toMatch(/25 MB/);
    await user.type(screen.getByLabelText('What it means'), 'Test meaning');
    await user.upload(screen.getByLabelText('Add a video or picture'), new File(['x'], 'a.mov', { type: 'video/quicktime' }));
    await screen.findByLabelText('Video');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
    expect(s.files).toHaveLength(0);
    expect((screen.getByLabelText('What it means') as HTMLInputElement).value).toBe('Test meaning');
  });
});

describe('scores and practice', () => {
  const tot = (player_id: string, practices: number, practices_week: number, last_practice: string | null = null) => ({ player_id, practices, practices_week, days: practices, days_week: practices_week, tests: 0, last_practice, test_days: practices, test_days_week: practices_week, test_today: practices_week > 0 });
  const order = () => within(screen.getByRole('list', { name: 'Each player' })).getAllByRole('listitem').map((x) => x.textContent!.split(' ')[0]);
  it('counts only signs that were tested, and only a full set as all right', () => {
    const all = [mk(1), mk(2)];
    const rows = [answered(all[0], 'a', null, true, true, now), answered(all[1], 'a', null, true, true, now), answered(all[0], 'b', null, false, true, now), answered(all[0], 'c', null, true, false, now)];
    expect(teamScore(all, rows, ['a', 'b', 'c'])).toEqual({ right: 2, answers: 3, tested: 2, perfect: 1 });
    expect(teamScore(all, [], ['a'])).toEqual({ right: 0, answers: 0, tested: 0, perfect: 0 });
  });
  it('shows who tests on the most and fewest days, for the week and for all time', async () => {
    const s = server([mk(1), mk(2)]);
    s.t.sign_round_totals = [tot('p1', 2, 2, '2027-01-05T18:00:00Z'), tot('p2', 5, 0, '2026-12-20T18:00:00Z')];
    const user = userEvent.setup();
    render(<SignsCoach getClient={s.get} />);
    await screen.findByRole('list', { name: 'Each player' });
    expect(screen.getByText('Nobody has taken the test yet.')).toBeTruthy();
    expect(order()).toEqual(['Avery', 'Riley']);
    await user.click(screen.getByRole('button', { name: 'All time' }));
    expect(order()).toEqual(['Riley', 'Avery']);
    await user.click(screen.getByRole('button', { name: 'Fewest days' }));
    expect(order()).toEqual(['Avery', 'Riley']);
  });
  it('knows a sign after right answers on 3 days a week apart, and one test miss starts it over', () => {
    const on = (d: number, h = 18) => new Date(Date.UTC(2027, 0, d, h));
    const s = mk(1);
    const run = (xs: Array<[Date, boolean, boolean?]>) => xs.reduce<Practice | null>((p, [t, ok, practice]) => answered(s, 'p1', p, ok, !practice, t), null);
    expect(knows(run([[on(5), true], [on(8), true], [on(12), true]]))).toBe(true);
    expect(knows(run([[on(5), true], [on(8), true], [on(11), true]]))).toBe(false); // six days
    expect(knows(run([[on(5), true], [on(12), true]]))).toBe(false); // two days
    expect(knows(run([[on(5), true], [on(5, 20), true], [on(12), true]]))).toBe(false); // twice in one day is one day
    expect(knows(run([[on(5), true], [on(6), true], [on(7), true], [on(12), true]]))).toBe(true);
    expect(knows(run([[on(5), true], [on(8), true], [on(12), true], [on(13), false]]))).toBe(false);
    expect(knows(run([[on(5), true], [on(8), false], [on(9), true], [on(12), true]]))).toBe(false);
    expect(knows(run([[on(5), true], [on(8), true], [on(9), false, true], [on(12), true]]))).toBe(true); // an honest miss in practice
    // 11 PM and 1 AM in Boise are two days, though both are the 6th in UTC.
    expect(run([[on(6, 6), true], [on(6, 8), true]])!.right_days).toBe(2);
  });
  it('counts Monday to Saturday, and today only once it is done', () => {
    const at = (d: number, h = 18) => new Date(Date.UTC(2027, 0, d, h)); // Jan 4, 2027 is a Monday
    expect([daysSoFar(at(4), false), daysSoFar(at(4), true), daysSoFar(at(9), false), daysSoFar(at(9), true), daysSoFar(at(10), false)]).toEqual([0, 1, 5, 6, 6]);
    expect([isTestDay(at(9)), isTestDay(at(10)), isTestDay(at(11, 6)), isTestDay(at(11, 8))]).toEqual([true, false, false, true]);
    const [a, b] = [mk(1), mk(2)];
    const one = answered(a, 'p1', null, false, true, at(5));
    expect(testedToday([a, b], [one], at(5))).toBe(false);
    expect(testedToday([a, b], [one, answered(b, 'p1', null, true, true, at(5, 20))], at(5, 22))).toBe(true);
    expect(testedToday([a], [one], at(6))).toBe(false);
  });
  it('a coach marks a live check and can take it back', async () => {
    const s = server([mk(1)]);
    const user = userEvent.setup();
    render(<SignsForPlayer getClient={s.get} playerId="p1" />);
    await user.click(await screen.findByRole('button', { name: 'Passed' }));
    expect(await screen.findByText(/Live check passed/)).toBeTruthy();
    expect(s.t.sign_checks).toMatchObject([{ player_id: 'p1', passed: true }]);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByText(/Live check passed/)).toBeNull());
    expect(s.t.sign_checks).toHaveLength(0);
  });
  it('puts his score, misses and practice on his card, found by either id, and nothing while signs are hidden', async () => {
    const s = server([mk(1), mk(2)]);
    s.t.players[0].local_id = 'L1';
    s.t.sign_practice = [answered(mk(1), 'p1', null, false, true, now), answered(mk(2), 'p1', null, true, true, now)] as never;
    s.t.sign_round_totals = [{ ...tot('p1', 3, 1, '2027-01-05T18:00:00Z'), tests: 1, test_days: 1, test_days_week: 0 }];
    for (const who of [{ playerId: 'p1' }, { localId: 'L1' }]) {
      render(<SignsForPlayer getClient={s.get} {...who} />);
      const box = await screen.findByRole('region', { name: 'Signs' });
      expect(box.textContent).toContain('1 of 2 right');
      expect(box.textContent).toContain('Missed: Meaning 1');
      expect(box.textContent).toContain('Practiced 3 times on 3 days, 1 in the last 7 days. Last on Jan 5. Took the test on 1 day, 0 this week.');
      cleanup();
    }
    s.t.team_signs.forEach((x) => { x.shared = false; });
    const { container } = render(<SignsForPlayer getClient={s.get} playerId="p1" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });
  it('reads past the server\u2019s 1,000 row limit', async () => {
    const s = server([]);
    s.t.sign_practice = Array.from({ length: 1500 }, (_, i) => ({ player_id: `p${i}`, sign_id: 's' }));
    expect(await loadPractice(await s.get())).toHaveLength(1500);
  });
});
