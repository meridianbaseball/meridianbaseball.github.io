import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A small stand-in server: coach logins, the team's saved records, and nothing else.
type Row = Record<string, unknown>;
const server = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, session: null as null | { user: { id: string }; access_token: string }, down: false }));
vi.mock('@supabase/supabase-js', () => {
  const from = (t: string) => {
    const f: Array<(r: Row) => boolean> = [];
    let single = false;
    let up: Row[] | null = null;
    const run = () => {
      if (server.down) return { data: null, error: { message: 'Failed to fetch' } };
      if (up) { for (const r of up) { const rows = (server.tables[t] ??= []); const i = rows.findIndex((x) => x.kind === r.kind && x.rid === r.rid); const n = { ...r, updated_at: new Date().toISOString() }; if (i >= 0) rows[i] = n; else rows.push(n); } return { data: null, error: null }; }
      const hit = (server.tables[t] ?? []).filter((r) => f.every((x) => x(r)));
      return { data: single ? hit[0] ?? null : hit, error: null, count: hit.length };
    };
    const b: Row = {
      select: () => b, order: () => b, limit: () => b, range: () => b, insert: () => b, update: () => b, delete: () => b,
      eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return b; }, in: () => b, is: () => b, not: () => b,
      gt: (k: string, v: string) => { f.push((r) => String(r[k]) > v); return b; }, gte: () => b, lte: () => b,
      maybeSingle: () => { single = true; return b; },
      upsert: (v: Row | Row[]) => { up = Array.isArray(v) ? v : [v]; return b; },
      then: (res: (x: unknown) => unknown) => Promise.resolve(run()).then(res),
    };
    return b;
  };
  return { createClient: () => ({
    from,
    rpc: async () => { const c = server.tables.coaches.find((x) => x.user_id === server.session?.user.id); return server.down ? { data: null, error: { message: 'Failed to fetch' } } : { data: c ? 'team' : null, error: null }; },
    auth: {
      getSession: async () => ({ data: { session: server.session }, error: null }),
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const u = server.tables.users.find((x) => x.email === email && x.password === password);
        if (!u) return { error: { message: 'Invalid login credentials' } };
        server.session = { user: { id: u.id as string }, access_token: 't' };
        return { error: null };
      },
      signOut: async () => { server.session = null; return { error: null }; },
    },
  }) };
});

import { App } from '../src/App';
import { CoachGate } from '../src/components/CoachGate';
import { db } from '../src/db';
import { wipePhone } from '../src/lib/cloud';

const at = '2027-01-01T00:00:00.000Z';
const madeUp = { id: 'x1', firstName: 'Testy', lastName: 'Madeup', preferredName: '', pronunciation: '', birthDate: '', gradYear: 2028, level: '', jersey: '', throws: 'R', positions: ['P'], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: false, archived: false, createdAt: at, updatedAt: at };
const MORE = ['Daily work', 'Varsity, JV and freshman', 'Schedule', 'Attendance', 'Groups', 'Coaches', 'The plan', 'Throwing program', 'Exercise videos', 'Pitches', 'Signs', 'Baseball Savvy', 'Slow-mo check', 'Test day', 'Lifts', 'Where they stand', 'Arm strength', 'Names', 'Settings'];
const open = (coachPage = true) => render(<CoachGate coachPage={coachPage}><App /></CoachGate>);
const go = (h: string) => { window.location.hash = h; };

beforeEach(async () => {
  await wipePhone(db);
  localStorage.clear();
  server.down = false;
  server.session = null;
  const mail = (u: string) => `${u}@accounts.meridian-pitching-lab.app`;
  server.tables = {
    users: [{ id: 'c1', email: mail('coach'), password: 'x' }, { id: 'c2', email: mail('coachsam'), password: 'pw' }, { id: 'u1', email: mail('averys'), password: 'kid' }],
    coaches: [{ user_id: 'c1', name: null, username: 'coach', is_owner: true }, { user_id: 'c2', name: 'Sam', username: 'coachsam', is_owner: false }],
    coach_records: [{ team_id: 'team', kind: 'athletes', rid: 's:x1', data: madeUp, deleted: false, updated_at: at }],
  };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the other coaches\u2019 app', () => {
  it('his link signs him in and opens the same app, with the roster already there', async () => {
    go('#join=coachsam.pw');
    open();
    expect(await screen.findByText(/Testy/)).toBeTruthy();
    expect(window.location.hash).toBe('');
    expect(within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Roster', 'Chart', 'Stats', 'Depth', 'Gameday', 'More']);
    go('#/more');
    await waitFor(() => expect([...document.querySelectorAll('.more-item strong')].map((x) => x.textContent)).toEqual(MORE));
    // Opening it again needs no signal and no sign-in.
    cleanup(); server.down = true; go('#/roster'); open();
    expect(await screen.findByText(/Testy/)).toBeTruthy();
  });

  it('the regular page on a new computer says to sign in, and never starts a new team by itself', async () => {
    const calls: unknown[] = [];
    vi.stubGlobal('fetch', async (...x: unknown[]) => { calls.push(x); return new Response('{}'); });
    go('#/roster'); open(false);
    expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('./staff.html#/roster');
    go('#/attendance');
    await screen.findByText('This team has never had a coach login');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('./staff.html#/attendance');
    expect(calls).toEqual([]);
    cleanup(); go('#join=coachsam.pw'); open();
    await screen.findByText(/Testy/);
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('he can add a coach, send a link and fix a name, but not remove one', async () => {
    const user = userEvent.setup();
    const calls: Row[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: { body: string }) => { const body = JSON.parse(init.body) as Row; calls.push(body); return new Response(JSON.stringify({ username: 'coachjo', password: 'aaaa-bbbb-cccc' })); });
    go('#join=coachsam.pw'); open();
    await screen.findByText(/Testy/);
    go('#/coaches');
    expect(await screen.findByText('Sam (you)')).toBeTruthy();
    expect(screen.getByText('Pitching coach')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send link' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rename' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await user.type(screen.getByLabelText(/New coach/), 'Jo');
    await user.click(screen.getByRole('button', { name: 'Add coach' }));
    expect(await screen.findByRole('button', { name: 'Send Jo the link' })).toBeTruthy();
    expect(calls.at(-1)).toMatchObject({ action: 'add_coach', name: 'Jo' });
  });

  it('turns away a wrong password and a player login', async () => {
    const user = userEvent.setup();
    open();
    await user.type(await screen.findByLabelText('Username'), 'coachsam');
    await user.type(screen.getByLabelText('Password'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('That username and password don\u2019t match.')).toBeTruthy();
    cleanup(); go('#join=averys.kid'); open();
    expect(await screen.findByText('That login is not a coach login.')).toBeTruthy();
    expect(screen.queryByText(/Testy/)).toBeNull();
  });

  it('a coach signed in to the older coach view stays signed in', async () => {
    localStorage.setItem('mpl-staff', '{"made":"up"}');
    server.session = { user: { id: 'c2' }, access_token: 't' };
    open();
    expect(await screen.findByText(/Testy/)).toBeTruthy();
    expect(localStorage.getItem('mpl-coach')).toBe('{"made":"up"}');
  });

  it('when he is removed, the team comes off his phone', async () => {
    go('#join=coachsam.pw'); open();
    await screen.findByText(/Testy/);
    cleanup();
    server.tables.coaches = server.tables.coaches.filter((c) => c.user_id !== 'c2');
    open();
    expect(await screen.findByRole('heading', { name: 'Coach sign in' })).toBeTruthy();
    expect(await db.athletes.count()).toBe(0);
    expect(server.tables.coach_records.filter((r) => r.deleted)).toHaveLength(0);
  });

  it('someone else\u2019s link on a signed-in phone asks first', async () => {
    const user = userEvent.setup();
    go('#join=coachsam.pw'); open();
    await screen.findByText(/Testy/);
    cleanup(); go('#join=coach.x'); open();
    await user.click(await screen.findByRole('button', { name: 'Stay signed in' }));
    expect(await screen.findByText(/Testy/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('coach.me')!)).toMatchObject({ name: 'Sam' });
  });

  it('the pitching coach\u2019s own page opens straight to his app, sign-in or not', async () => {
    open(false);
    expect(await screen.findByText('No players yet.')).toBeTruthy();
  });
});
