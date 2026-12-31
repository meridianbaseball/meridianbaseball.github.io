import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { answered, canTest, choicesFor, current, dueSigns, score, type Practice, type Sign } from '../src/lib/signs';
import { Quiz, PlayerSigns, SignsButton, useMySigns } from '../src/components/Signs';
import { SignsCoach } from '../src/components/SignsCoach';

vi.mock('../src/plan/photo', () => ({ shrinkPhoto: async () => 'data:image/jpeg;base64,AAAA', PHOTO_MAX: 480 }));

// Made-up signs on purpose. The code is public, so a real one never goes in a test.
const mk = (n: number, more: Partial<Sign> = {}): Sign => ({ id: `s${n}`, meaning: `Meaning ${n}`, look: `Look ${n}`, aid: '', media: [], v: 1, shared: true, created_at: `2027-01-0${n}`, ...more });
const now = new Date('2027-01-05T18:00:00Z');

/** Just enough of the server for these screens. */
function server(signs: Sign[]) {
  const t: Record<string, Array<Record<string, unknown>>> = { team_signs: signs as never, sign_practice: [], players: [{ id: 'p1', first_name: 'Avery', last_name: 'Stone', staff: false, active: true }, { id: 'p2', first_name: 'Riley', last_name: 'Vale', staff: false, active: true }] };
  const files: string[] = [];
  const fail = { insert: false };
  const from = (name: string) => {
    const f: Array<(r: Record<string, unknown>) => boolean> = [];
    let op: () => unknown = () => t[name].filter((r) => f.every((x) => x(r)));
    const q: Record<string, unknown> = {
      select: () => q, order: () => q,
      eq: (k: string, v: unknown) => { f.push((r) => k === 'team_id' || r[k] === v); return q; },
      insert: (v: Record<string, unknown>) => { op = () => { if (fail.insert) throw new Error('no'); t[name].push({ id: `n${t[name].length}`, v: 1, created_at: `z${t[name].length}`, ...v }); }; return q; },
      update: (v: object) => { op = () => { t[name].filter((r) => f.every((x) => x(r))).forEach((r) => Object.assign(r, v)); }; return q; },
      delete: () => { op = () => { t[name] = t[name].filter((r) => !f.every((x) => x(r))); }; return q; },
      upsert: (v: Record<string, unknown>) => { op = () => { t[name] = [...t[name].filter((r) => !(r.player_id === v.player_id && r.sign_id === v.sign_id)), v]; }; return q; },
      then: (ok: (x: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => { try { return { data: structuredClone(op() ?? null), error: null }; } catch (e) { return { data: null, error: e }; } }).then(ok, no),
    };
    return q;
  };
  const sb = {
    from, rpc: async () => ({ data: 'team', error: null }),
    storage: { from: () => ({
      upload: async (p: string) => { files.push(p); return { error: null }; },
      remove: async (ps: string[]) => { for (const p of ps) files.splice(files.indexOf(p), 1); return { error: null }; },
      createSignedUrls: async (ps: string[]) => ({ data: ps.map((path) => ({ path, signedUrl: `https://files.test/${path}` })), error: null }),
    }) },
  } as unknown as SupabaseClient;
  return { t, files, fail, get: async () => sb };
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
  return <><SignsButton mine={mine} onOpen={() => undefined} /><PlayerSigns mine={mine} playerId="p1" getClient={get} onBack={() => undefined} /></>;
}

describe('a player', () => {
  it('practices from memory, sees a missed one again, and only the first answer is saved', async () => {
    const s = server([mk(1, { aid: 'Test aid' })]);
    const user = userEvent.setup();
    render(<Player get={s.get} />);
    expect(await screen.findByText('1 to practice')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Practice 1' }));
    expect(screen.queryByText('Meaning 1')).toBeNull();
    expect(screen.queryByText('Test aid')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show the answer' }));
    expect(screen.getByText('Meaning 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Missed it' }));
    await user.click(await screen.findByRole('button', { name: 'Show the answer' }));
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(await screen.findByText('0 of 1 right the first time')).toBeTruthy();
    expect(s.t.sign_practice).toHaveLength(1);
    expect((s.t.sign_practice[0] as unknown as Practice).test_ok).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('All caught up')).toBeTruthy();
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
    cleanup();
    render(<SignsCoach getClient={s.get} />);
    const box = await screen.findByRole('region', { name: 'Who knows them' });
    expect(box.textContent).toContain('1 of 2 right');
    expect(box.textContent).toContain('Not tested yet');
    expect(box.textContent).toContain('Missed most: Meaning 2 (1 of 1)');
  });
  it('sees nothing about signs until there are some', async () => {
    const s = server([]);
    function Only() { return <SignsButton mine={useMySigns(s.get, 'p1')} onOpen={() => undefined} />; }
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
