import { GRIPS } from '../src/lib/grips';
import { answered, saveTrack } from '../src/lib/track';
import { blankTest } from '../src/lib/testDay';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A tiny in-memory stand-in for the Supabase server, enough to check what the app reads and writes.
type Row = Record<string, unknown>;
const server = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  session: null as null | { user: { id: string }; access_token: string },
  writes: [] as Array<[string, string, unknown]>,
}));

vi.mock('@supabase/supabase-js', () => {
  function query(table: string) {
    let rows = () => server.tables[table] ?? [];
    const filters: Array<(r: Row) => boolean> = [];
    let op: { kind: 'select' | 'insert' | 'update' | 'upsert' | 'delete'; value?: unknown } = { kind: 'select' };
    let single = false;
    const run = () => {
      if (op.kind === 'insert') { const v = { id: `r${Math.random()}`, created_at: new Date().toISOString(), ...(op.value as Row) }; (server.tables[table] ??= []).push(v); server.writes.push([table, 'insert', op.value]); return { data: v, error: null }; }
      if (op.kind === 'upsert') { const v = op.value as Row; const t = (server.tables[table] ??= []); const same = (r: Row) => (v.id !== undefined ? r.id === v.id : r.player_id === v.player_id && r.day === v.day); const i = t.findIndex(same); if (i >= 0) t[i] = v; else t.push(v); server.writes.push([table, 'upsert', v]); return { data: null, error: null }; }
      const hit = rows().filter((r) => filters.every((f) => f(r)));
      if (op.kind === 'delete') { server.tables[table] = rows().filter((r) => !hit.includes(r)); server.writes.push([table, 'delete', null]); return { data: null, error: null }; }
      if (op.kind === 'update') { hit.forEach((r) => Object.assign(r, op.value)); server.writes.push([table, 'update', op.value]); return { data: null, error: null }; }
      return { data: single ? hit[0] ?? null : hit, error: null };
    };
    const b: Record<string, unknown> = {
      select: () => b, order: () => b, limit: () => b,
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return b; },
      in: (k: string, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return b; },
      delete: () => { op = { kind: 'delete' }; return b; },
      gte: (k: string, v: string) => { filters.push((r) => String(r[k]) >= v); return b; },
      maybeSingle: () => { single = true; return b; },
      insert: (v: unknown) => { op = { kind: 'insert', value: v }; return b; },
      update: (v: unknown) => { op = { kind: 'update', value: v }; return b; },
      upsert: (v: unknown) => { op = { kind: 'upsert', value: v }; return b; },
      then: (res: (x: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
    };
    return b;
  }
  return {
    createClient: () => ({
      from: query,
      // The one player-side function: a parent's OK on his own row, as the server's give_parent_ok does.
      rpc: async (fn: string, args: { parent_name: string }) => {
        if (fn === 'set_my_profile') {
          const a = args as unknown as { first_name: string; last_name: string; photo: string | null };
          const me = (server.tables.players ?? []).find((r) => r.user_id === server.session?.user.id && r.arm_permission);
          if (!me) return { data: null, error: { message: "A parent''s OK comes first" } };
          Object.assign(me, { first_name: a.first_name.trim(), last_name: a.last_name.trim(), photo: a.photo ?? me.photo ?? null, profile_at: new Date().toISOString() });
          return { data: null, error: null };
        }
        // As the server's set_my_arsenal does: his own row, and the coach's OK stays the coach's.
        if (fn === 'set_my_arsenal') {
          const n = (args as unknown as { a: Row }).a;
          const me = (server.tables.players ?? []).find((r) => r.user_id === server.session?.user.id);
          if (!me) return { data: null, error: { message: 'Not signed in' } };
          const was = me.arsenal as Row | undefined;
          me.arsenal = { ...n, learnOk: !!n.learn && was?.learn === n.learn && !!was?.learnOk, at: new Date().toISOString() };
          return { data: me.arsenal, error: null };
        }
        if (fn === 'rename_coach') {
          const a = args as unknown as { coach_user: string; new_name: string };
          const c = (server.tables.coaches ?? []).find((r) => r.user_id === a.coach_user);
          if (!c) return { data: null, error: { message: 'Coach not found' } };
          c.name = a.new_name.trim();
          return { data: null, error: null };
        }
        if (fn !== 'give_parent_ok') return { data: null, error: { message: 'unknown' } };
        const n = args.parent_name.trim();
        if (n.length < 2) return { data: null, error: { message: 'Type your full name' } };
        const me = (server.tables.players ?? []).find((r) => r.user_id === server.session?.user.id);
        if (!me) return { data: null, error: { message: 'Not signed in' } };
        Object.assign(me, { arm_permission: true, parent_ok_name: n, parent_ok_at: new Date().toISOString(), parent_ok_by: 'app' });
        return { data: null, error: null };
      },
      auth: {
        getSession: async () => ({ data: { session: server.session } }),
        signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
          const u = (server.tables.users ?? []).find((x) => x.email === email && x.password === password);
          if (!u) return { error: { message: 'Invalid login credentials' } };
          server.session = { user: { id: u.id as string }, access_token: 't' };
          return { error: null };
        },
        signOut: async () => { server.session = null; },
      },
    }),
  };
});

// jsdom has no canvas: the shrunk photo is a fixed tiny JPEG.
vi.mock('../src/plan/photo', () => ({ shrinkPhoto: async () => 'data:image/jpeg;base64,AAAA', PHOTO_MAX: 480 }));

import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { seedFictional } from '../src/lib/seed';
import { BLANK_SETUP, emptyPlan, loadDay } from '../src/lib/bullpen';
import { summarizeDay, syncPlayers } from '../src/lib/playerApp';
import { PlanPage } from '../src/plan/PlanPage';
import { addDays, planForRole, schedule } from '../src/plan/cycle';
import { CoachPage, flagsFor } from '../src/coach/CoachPage';
import { nextWorking, saveWorking } from '../src/lib/working';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Boise' }).format(new Date());
const P1: Record<string, unknown> = { id: 'p1', user_id: 'u1', local_id: 'L1', first_name: 'Avery', last_name: 'Stone', username: 'averys', arm_permission: true, focus: ['Stay tall'], trainer_program: [] as string[], trainer_note: '', profile_at: '2026-12-01T00:00:00Z', active: true };

beforeEach(() => {
  server.tables = { users: [{ id: 'u1', email: 'averys@accounts.meridian-pitching-lab.app', password: 'abcd-efgh' }], players: [{ ...P1 }], player_checkins: [], player_bullpens: [], player_throws: [], player_armcare: [], drills: [], drill_logs: [], player_lifts: [], player_tests: [] };
  server.session = null;
  server.writes = [];
  localStorage.clear();
});
afterEach(() => cleanup());

describe('player app', () => {
  it('signs in with a username, shows his focus, and saves a two-tap check-in', async () => {
    const user = userEvent.setup();
    render(<PlanPage />);
    await user.type(await screen.findByLabelText('Username'), 'AveryS');
    await user.type(screen.getByLabelText('Password'), 'abcd-efgh');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Avery')).toBeTruthy();
    expect(screen.getByText('Meridian Baseball')).toBeTruthy();
    expect(screen.getByText('Stay tall')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: 'Elbow' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.tables.player_checkins).toHaveLength(1));
    expect(server.tables.player_checkins[0]).toMatchObject({ player_id: 'p1', day: today, arm_scale: 4, areas: ['Elbow'], flag: '' });
    // 3 picks the light version of today's piece of the bullpen-to-bullpen plan.
    expect(await screen.findByRole('tablist', { name: 'Your week' })).toBeTruthy();
    // On a bullpen day (Wednesday, Saturday) a 3 turns the bullpen into arm care.
    const role = schedule(today, null)[0].role;
    expect(screen.getByText(role === 'bullpen' ? 'Arm care day. Easy catch, no bullpen.' : planForRole('tired', role).headline)).toBeTruthy();
  });

  it('pain at check-in shows only stop and tell the trainer', async () => {
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const user = userEvent.setup();
    render(<PlanPage />);
    await user.click(await screen.findByRole('switch', { name: 'Hurt' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Stop\. No throwing/)).toBeTruthy();
    expect(screen.queryByText('What kind of day is it?')).toBeNull();
  });

  it('without arm permission there is no check-in to save, only arm care by feel', async () => {
    server.tables.players[0].arm_permission = false;
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const user = userEvent.setup();
    render(<PlanPage />);
    await user.click(await screen.findByRole('button', { name: 'Later' }));
    expect(await screen.findByText('How does your arm feel today?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('asks a parent first: name and Agree saves the OK with the date and opens the arm check-in', async () => {
    localStorage.removeItem('parentOk.later');
    localStorage.removeItem('profile.later');
    server.tables.players[0].arm_permission = false;
    server.tables.players[0].profile_at = null;
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const user = userEvent.setup();
    render(<PlanPage />);
    expect(await screen.findByText(/Coach Rouse, Meridian pitching coach/)).toBeTruthy();
    expect(screen.getByText('His name, photo and notes are saved for the coaches.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/medical|athletic trainer|costs/i);
    await user.click(screen.getByRole('button', { name: 'Agree for Avery' }));
    expect(server.tables.players[0].arm_permission).toBe(false); // a name is required
    await user.type(screen.getByLabelText(/Parent/), 'Jordan Stone');
    await user.click(screen.getByRole('button', { name: 'Agree for Avery' }));
    // Next: his name and his own photo, then Today.
    expect(await screen.findByRole('heading', { name: 'Your name and photo' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    await user.clear(screen.getByLabelText('Last name'));
    await user.type(screen.getByLabelText('Last name'), 'Stone-Ruiz');
    await user.upload(screen.getByLabelText(/Take your photo/), new File([new Uint8Array([1, 2])], 'me.jpg', { type: 'image/jpeg' }));
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('How sore is your arm?')).toBeTruthy();
    const row = server.tables.players[0];
    expect(row).toMatchObject({ last_name: 'Stone-Ruiz', photo: 'data:image/jpeg;base64,AAAA' });
    expect(row).toMatchObject({ arm_permission: true, parent_ok_name: 'Jordan Stone', parent_ok_by: 'app' });
    expect(typeof row.parent_ok_at).toBe('string');
  });

  it('Later skips it for today and leaves a way back to it', async () => {
    localStorage.removeItem('parentOk.later');
    server.tables.players[0].arm_permission = false;
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const user = userEvent.setup();
    const { unmount } = render(<PlanPage />);
    await user.click(await screen.findByRole('button', { name: 'Later' }));
    unmount();
    render(<PlanPage />);
    await user.click(await screen.findByRole('button', { name: 'Parent OK' }));
    expect(await screen.findByRole('button', { name: 'Agree for Avery' })).toBeTruthy();
  });

  it('shows his own bullpens with counts, not scores', async () => {
    server.session = { user: { id: 'u1' }, access_token: 't' };
    server.tables.player_bullpens = [{ id: 's1', player_id: 'p1', day: today, summary: { date: today, live: true, thrown: 12, scored: 10, targets: 4, zone: 8, reads: 6, meanMph: 70.2, highMph: 73, effort: '80%', types: [], motions: [] } }];
    const user = userEvent.setup();
    render(<PlanPage />);
    await user.click(await screen.findByRole('link', { name: 'Bullpens' }));
    expect(await screen.findByText('40% (4 of 10)')).toBeTruthy();
    expect(screen.getByText('80% (8 of 10)')).toBeTruthy();
    expect(screen.getByText('In progress')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/score/i);
  });
});

describe('trainer program', () => {
  it('a late starter sees catch days, no bullpen and nothing about being behind or games', async () => {
    Object.assign(server.tables.players[0], { track: { main: 'command', second: null, log: [], start: { level: 'none', from: today } } });
    server.session = { user: { id: 'u1' }, access_token: 't' };
    server.tables.player_checkins.push({ id: 'k0', player_id: 'p1', day: today, arm_scale: 0, areas: [], flag: '', created_at: new Date().toISOString() });
    render(<PlanPage />);
    expect(await screen.findByText(/catch 3 days, 25 throws out to 60 feet/)).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Your week' }).textContent).not.toMatch(/Bullpen|Hard/);
    const road = screen.getByRole('region', { name: 'Road to the season' });
    expect(road.textContent).not.toMatch(/behind|missed|mph|no sooner|100%:/i);
  });

  it('pain or soreness comes before everything else', async () => {
    Object.assign(server.tables.players[0], { track: { main: 'velo', second: null, log: [{ main: 'velo', from: today }] } });
    server.session = { user: { id: 'u1' }, access_token: 't' };
    server.tables.player_checkins.push({ id: 'k0', player_id: 'p1', day: today, arm_scale: 6, areas: [], flag: '', created_at: new Date().toISOString() });
    render(<PlanPage />);
    expect(await screen.findByText('Recovery day. No throwing.')).toBeTruthy();
    expect(screen.queryByText(/full effort, radar on|med ball fast/)).toBeNull();
    cleanup();
    server.tables.player_checkins.push({ id: 'k1', player_id: 'p1', day: today, arm_scale: null, areas: [], flag: 'pain', created_at: new Date(Date.now() + 1000).toISOString() });
    render(<PlanPage />);
    expect(await screen.findByText(/Stop\. No throwing/)).toBeTruthy();
    expect(document.querySelector('.focus-line')).toBeNull();
  });

  it('counts down to the first game, except on a day his arm comes first', async () => {
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const upcoming = today <= '2027-03-10';
    render(<PlanPage />);
    await screen.findByText('How sore is your arm?');
    await waitFor(() => expect(!!screen.queryByText(/until first game|First game today/)).toBe(upcoming));
    cleanup();
    server.tables.player_checkins.push({ id: 'k0', player_id: 'p1', day: today, arm_scale: 6, areas: [], flag: '', created_at: new Date().toISOString() });
    render(<PlanPage />);
    expect(await screen.findByText('Recovery day. No throwing.')).toBeTruthy();
    expect(screen.queryByText(/until first game|First game today/)).toBeNull();
  });

  it('replaces the regular plan with the trainer\u2019s exercises, but pain still stops everything', async () => {
    server.tables.players[0].trainer_program = ['Side-lying ER 3x15', 'Wrist flexion 3x15'];
    server.tables.players[0].trainer_note = 'Every day until I see you Wednesday';
    server.session = { user: { id: 'u1' }, access_token: 't' };
    server.tables.player_checkins.push({ id: 'k0', player_id: 'p1', day: today, arm_scale: 2, areas: ['Elbow'], flag: '', created_at: new Date().toISOString() });
    render(<PlanPage />);
    expect(await screen.findByText('From the athletic trainer')).toBeTruthy();
    expect(screen.getByText('Side-lying ER 3x15')).toBeTruthy();
    expect(screen.queryByRole('tablist', { name: 'Your week' })).toBeNull();
    cleanup();
    server.tables.player_checkins.push({ id: 'k1', player_id: 'p1', day: today, arm_scale: null, areas: [], flag: 'pain', created_at: new Date(Date.now() + 1000).toISOString() });
    render(<PlanPage />);
    expect(await screen.findByText(/Stop\. No throwing/)).toBeTruthy();
    expect(screen.queryByText('Side-lying ER 3x15')).toBeNull();
  });
});

describe('coach phone sync', () => {
  beforeEach(async () => {
    await clearAll(db);
    localStorage.setItem('playerApp.coachLogin', JSON.stringify({ username: 'coach', password: 'x' }));
    server.tables.users.push({ id: 'c1', email: 'coach@accounts.meridian-pitching-lab.app', password: 'x' });
  });

  it('copies the parent OK onto the phone, so saving to the server knows whose photo may go', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    server.tables.players[0].arm_permission = false;
    await syncPlayers(db);
    expect((await db.athletes.get(a.id))?.parentOk).toBeFalsy();
    server.tables.players[0].arm_permission = true;
    await syncPlayers(db);
    expect((await db.athletes.get(a.id))?.parentOk).toBe(true);
  });

  it('takes a player\u2019s own name and photo onto his record once, and leaves later coach edits alone', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    Object.assign(server.tables.players[0], { local_id: a.id, first_name: 'Avery', last_name: 'Stone-Ruiz', photo: 'data:image/jpeg;base64,AAAA', profile_at: '2026-12-30T01:00:00Z' });
    expect((await syncPlayers(db)).profiles).toBe(1);
    const got = await db.athletes.get(a.id);
    expect(got).toMatchObject({ firstName: 'Avery', lastName: 'Stone-Ruiz' });
    expect(got?.photo).toBeInstanceOf(Blob);
    await db.athletes.update(a.id, { lastName: 'Stone' });
    expect((await syncPlayers(db)).profiles).toBe(0);
    expect((await db.athletes.get(a.id))?.lastName).toBe('Stone');
  });

  it('sends where he starts only after a coach picks it, once per change', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    await syncPlayers(db);
    expect(server.tables.players[0].track).toBeUndefined();
    await saveTrack(db, a.id, answered(null, today, { level: 'some', from: today }));
    await syncPlayers(db);
    expect(server.tables.players[0].track).toMatchObject({ main: 'command', second: null, log: [], start: { level: 'some', from: today }, okOn: today });
    const n = server.writes.length;
    await syncPlayers(db);
    expect(server.writes.slice(n).some(([, , v]) => !!v && typeof v === 'object' && 'track' in v)).toBe(false);
  });

  it('takes an answer another coach gave from the coach view, and the newest answer wins both ways', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    const mine = answered(null, today, { level: 'catch', from: today });
    await saveTrack(db, a.id, mine);
    const theirs = { ...answered(null, today, { level: 'none', from: today }), at: '2999-01-01T00:00:00Z' };
    server.tables.players[0].track = theirs;
    await syncPlayers(db);
    expect((await db.athletes.get(a.id))!.track).toEqual(theirs);
    expect(server.tables.players[0].track).toEqual(theirs);
    server.tables.players[0].track = { ...theirs, at: '2000-01-01T00:00:00Z' };
    await saveTrack(db, a.id, mine);
    await syncPlayers(db);
    expect(server.tables.players[0].track).toEqual(mine);
  });

  it('what he is working on goes both ways between the phone and the coach view, newest first', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    const mine = nextWorking(null, { what: 'Tempo', cue: '', drill: null }, today);
    await saveWorking(db, a.id, mine);
    await syncPlayers(db);
    expect(server.tables.players[0].working_on).toEqual(mine);
    const theirs = { ...mine, what: 'Landing', at: '2999-01-01T00:00:00Z' };
    server.tables.players[0].working_on = theirs;
    await syncPlayers(db);
    expect((await db.athletes.get(a.id))!.working).toEqual(theirs);
    expect(server.tables.players[0].working_on).toEqual(theirs);
  });

  it('sends his test day bests and body weight for lift goals, never height, and takes a deleted test day off', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    await db.tests.put({ ...blankTest(a.id, today, 6), heightIn: 70, weightLb: 165, jumpIn: [88, 91, null], mbThrowSide: [40, 42, 41] });
    const r = await syncPlayers(db);
    expect(r.tests).toBe(1);
    const row = server.tables.player_tests[0] as { results: Record<string, unknown> };
    expect(row.results).toEqual({ day: today, ballLb: 6, jumpIn: 91, mbThrowSide: 42, mbGloveSide: null, strideMph: null, bodyLb: 165 });
    expect(JSON.stringify(row)).not.toMatch(/height/i);
    expect((await syncPlayers(db)).tests).toBe(0);
    await db.tests.clear();
    expect((await syncPlayers(db)).tests).toBe(1);
    expect(server.tables.player_tests).toHaveLength(0);
  });

  it('brings a player\u2019s pain check-in onto the phone once, as a hold, and publishes his bullpen and focus', async () => {
    await seedFictional(db);
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    await db.athletes.update(a.id, { focus: ['Finish over the front leg'] });
    server.tables.player_checkins.push({ id: 'k1', player_id: 'p1', day: today, arm_scale: null, areas: [], flag: 'pain', created_at: new Date().toISOString() });
    const at = new Date().toISOString();
    await db.sessions.add({ id: 's1', athleteId: a.id, date: today, groupId: null, lane: 1, radar: true, setup: { ...BLANK_SETUP, effort: '80%' }, planned: emptyPlan(), status: 'open', stopped: false, source: 'live', note: '', startedAt: at, finishedAt: null });
    await db.pitches.bulkAdd([
      { id: 's1:1', sessionId: 's1', athleteId: a.id, date: today, seq: 1, pitchType: 'Fastball', call: 'T', mph: 72, source: 'live', at, start: 'Windup' },
      { id: 's1:2', sessionId: 's1', athleteId: a.id, date: today, seq: 2, pitchType: 'Changeup', call: 'O', mph: null, source: 'live', at, start: 'Stretch' },
    ]);

    const r1 = await syncPlayers(db);
    expect(r1).toEqual({ checkins: 1, bullpens: 1, focus: 1, plans: 2, throws: 0, tests: 0, profiles: 1 });
    const day = await loadDay(db, a.id, today);
    expect(day.gate.canThrow).toBe(false);
    expect(day.concerns.some((c) => c.kind === 'pain' && c.blocking)).toBe(true);
    const pen = server.tables.player_bullpens[0] as { summary: { live: boolean; thrown: number; targets: number; scored: number; highMph: number; motions: unknown[] } };
    expect(pen.summary).toMatchObject({ live: true, thrown: 2, targets: 1, scored: 2, highMph: 72 });
    expect(pen.summary.motions).toHaveLength(2);
    expect(server.tables.players[0].focus).toEqual(['Finish over the front leg']);
    // His rest spacing goes too: stopped by the pain check-in, and only numbers and day types, no health text.
    const gp = server.tables.players[0].game_plan as { state: string; week: Array<{ kind: string }> };
    expect(gp.state).toBe('stopped');
    expect(gp.week.every((d) => d.kind === 'stop')).toBe(true);
    expect(JSON.stringify(gp)).not.toMatch(/pain|trainer|concern/i);

    // Running again changes nothing.
    expect(await syncPlayers(db)).toEqual({ checkins: 0, bullpens: 0, focus: 0, plans: 0, throws: 0, tests: 0, profiles: 0 });
    // A new pitch sends the bullpen again.
    await db.pitches.add({ id: 's1:3', sessionId: 's1', athleteId: a.id, date: today, seq: 3, pitchType: 'Fastball', call: 'Z', mph: 74, source: 'live', at, start: 'Windup' });
    expect((await syncPlayers(db)).bullpens).toBe(1);
  });

  it('summaries split by pitch type and motion', () => {
    const at = '';
    const s = summarizeDay([{ id: 's', athleteId: 'a', date: '2026-12-19', groupId: null, lane: 1, radar: false, setup: BLANK_SETUP, planned: emptyPlan(), status: 'finished', stopped: false, source: 'live', note: '', startedAt: at, finishedAt: at }], [
      { id: 's:1', sessionId: 's', athleteId: 'a', date: '2026-12-19', seq: 1, pitchType: 'Fastball', call: 'T', mph: null, source: 'live', at, start: 'Windup' },
      { id: 's:2', sessionId: 's', athleteId: 'a', date: '2026-12-19', seq: 2, pitchType: 'Fastball', call: '?', mph: null, source: 'live', at, start: 'Windup' },
    ]);
    expect(s).toMatchObject({ live: false, thrown: 2, scored: 1, targets: 1, reads: 0, highMph: null });
    expect(s.types).toEqual([{ type: 'Fastball', thrown: 2, scored: 1, targets: 1, zone: 1, reads: 0, highMph: null }]);
  });

  it('his own throwing logs reach the coach phone: bullpen as an outing, catch play as a throwing day, removals follow', async () => {
    await seedFictional(db);
    await db.pitches.clear();
    await db.sessions.clear();
    await db.otherThrows.clear();
    const a = (await db.athletes.toArray())[0];
    server.tables.players[0].local_id = a.id;
    const y = addDays(today, -1);
    server.tables.player_throws.push(
      { id: 't1', player_id: 'p1', day: y, kind: 'bullpen', throws: 25, minutes: null, effort: 80, note: '', created_at: new Date().toISOString() },
      { id: 't2', player_id: 'p1', day: today, kind: 'catch', throws: null, minutes: 15, effort: null, note: '', created_at: new Date().toISOString() },
    );
    expect((await syncPlayers(db)).throws).toBe(2);
    const mine = await db.otherThrows.where('athleteId').equals(a.id).toArray();
    expect(mine.find((o) => o.remoteId === 't1')).toMatchObject({ kind: 'outing', count: 25, date: y });
    expect(mine.find((o) => o.remoteId === 't2')).toMatchObject({ kind: 'catch', count: 0 });
    expect((await syncPlayers(db)).throws).toBe(0);
    server.tables.player_throws = server.tables.player_throws.filter((t) => t.id !== 't2');
    expect((await syncPlayers(db)).throws).toBe(1);
    expect(await db.otherThrows.where('athleteId').equals(a.id).count()).toBe(1);
  });
});

describe('player logs and drills', () => {
  beforeEach(() => { server.session = { user: { id: 'u1' }, access_token: 't' }; });

  it('ticks off each part of today\u2019s plan and logs a throwing session in a few taps', async () => {
    const user = userEvent.setup();
    server.tables.player_checkins.push({ id: 'k0', player_id: 'p1', day: today, arm_scale: 1, areas: [], flag: '', created_at: new Date().toISOString() });
    render(<PlanPage />);
    const list = await screen.findByRole('list', { name: "Today's list" });
    // The circles for whole steps; each move inside has its own.
    const steps = () => within(list).getAllByRole('checkbox').filter((b) => b.classList.contains('step-tick'));
    const boxes = steps();
    expect(boxes.length).toBeGreaterThan(0);
    await user.click(boxes[0]);
    await waitFor(() => expect(server.tables.player_armcare).toHaveLength(1));
    expect(server.tables.player_armcare[0]).toMatchObject({ player_id: 'p1', day: today, done: boxes.length === 1 ? 'all' : 'some', total: boxes.length });
    for (const b of steps().slice(1)) { await user.click(b); await waitFor(() => expect(b.getAttribute('aria-checked')).toBe('true')); }
    await waitFor(() => expect(server.tables.player_armcare[0]).toMatchObject({ done: 'all' }));
    expect(screen.getByRole('img', { name: `${boxes.length + 1} of ${boxes.length + 1} done today` })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Long toss' }));
    await user.type(screen.getByLabelText('Throws'), '40');
    await user.click(screen.getByRole('button', { name: '70%' }));
    await user.click(screen.getByRole('button', { name: 'Save long toss' }));
    await waitFor(() => expect(server.tables.player_throws).toHaveLength(1));
    expect(server.tables.player_throws[0]).toMatchObject({ player_id: 'p1', day: today, kind: 'long_toss', throws: 40, effort: 70 });
    expect(await screen.findByText(/Long toss, 40 throws, 70%/)).toBeTruthy();
  });

  it('shows his three lifts with goals in pounds, saves a set, and never shows his body weight', async () => {
    const user = userEvent.setup();
    server.session = { user: { id: 'u1' } } as never;
    server.tables.player_tests = [{ id: 't', player_id: 'p1', day: '2027-01-04', results: { day: '2027-01-04', ballLb: null, jumpIn: null, mbThrowSide: null, mbGloveSide: null, strideMph: null, bodyLb: 163 } }];
    render(<PlanPage />);
    await user.click(await screen.findByRole('link', { name: 'Progress' }));
    expect(await screen.findByText('325')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add a set, Squat' }));
    await user.type(screen.getByLabelText(/Weight, bar included/), '185');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('215')).toBeTruthy();
    expect(server.tables.player_lifts[0]).toMatchObject({ player_id: 'p1', lift: 'squat', weight_lb: 185, reps: 5 });
    expect(document.body.textContent).not.toMatch(/163/);
    expect(screen.queryByText('My tests')).toBeNull();
  });

  it('shows what he is working on with its cue, and his drill as a step he ticks off', async () => {
    const user = userEvent.setup();
    server.tables.players[0].working_on = nextWorking(null, { what: 'Front side stays closed', cue: 'Show him your back pocket', drill: { id: '', name: 'Wall holds', how: 'Hold for a second.', dose: '2 x 5', throws: false } }, today);
    render(<PlanPage />);
    expect(await screen.findByText('Front side stays closed')).toBeTruthy();
    expect(screen.getByText('Show him your back pocket')).toBeTruthy();
    expect(screen.queryByText('Stay tall')).toBeNull(); // replaces the older focus points
    await user.click(await screen.findByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const sunday = new Date(`${today}T12:00:00Z`).getUTCDay() === 0;
    if (!sunday) {
      await user.click(await screen.findByRole('checkbox', { name: 'Your drill done' }));
      await waitFor(() => expect(server.tables.player_armcare[0]).toMatchObject({ player_id: 'p1', done: 'some', parts: ['Your drill'] }));
    }
  });
});

describe('coach view', () => {
  beforeEach(() => {
    server.tables.users.push({ id: 'c2', email: 'coachsam@accounts.meridian-pitching-lab.app', password: 'pw' });
    server.tables.coaches = [{ user_id: 'c2', name: 'Sam', username: 'coachsam', is_owner: false }];
  });

  it('a coach signs in with his own login, sees pain first, opens a pitcher and gives him a drill', async () => {
    const user = userEvent.setup();
    server.tables.players.push({ ...P1, id: 'p2', user_id: 'u2', local_id: 'L2', first_name: 'Blake', last_name: 'Rivers', username: 'blaker' });
    server.tables.player_checkins.push({ id: 'k9', player_id: 'p2', day: today, arm_scale: null, areas: ['Elbow'], flag: 'pain', created_at: new Date().toISOString() });
    server.tables.player_throws.push({ id: 't9', player_id: 'p1', day: today, kind: 'catch', throws: 30, minutes: 15, effort: null, note: '', created_at: '1' });
    render(<CoachPage />);
    await user.type(await screen.findByLabelText('Username'), 'coachsam');
    await user.type(screen.getByLabelText('Password'), 'pw');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(await screen.findByRole('link', { name: 'Players' }));
    const rows = await screen.findAllByRole('row');
    expect(rows[1].textContent).toMatch(/Blake Rivers.*Pain reported/);
    await user.click(screen.getByRole('link', { name: 'Avery Stone' }));
    expect(await screen.findByText('Throwing log')).toBeTruthy();
    expect(screen.getByText('Catch play')).toBeTruthy();
    // Any coach sets the one thing, the cue and one drill from the approved list.
    await user.click(screen.getByRole('button', { name: 'Add one thing and a cue' }));
    await user.type(screen.getByLabelText('Working on, one thing'), 'Finish over the front leg');
    await user.type(screen.getByLabelText('Cue to give him'), 'Chest to the glove');
    await user.selectOptions(screen.getByLabelText('Drill in his day'), 'rocker');
    expect(screen.getByText(/comes out of that day\u2019s throws/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.tables.players[0].working_on).toMatchObject({ what: 'Finish over the front leg', cue: 'Chest to the glove', drill: { id: 'rocker', name: 'Rocker throws', throws: true }, log: [] }));
    expect(await screen.findByText('Daily drill: Rocker throws')).toBeTruthy();
    // An assistant sees the staff list but can't hand out coach logins.
    await user.click(screen.getByRole('button', { name: 'All players' }));
    await user.click(screen.getByRole('link', { name: 'Coaches' }));
    expect(await screen.findByText('The pitching coach adds and removes coaches.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add coach' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('the pitching coach manages the staff in one place: add, send a fresh link, rename, remove', async () => {
    const user = userEvent.setup();
    server.tables.users.push({ id: 'c1', email: 'coach@accounts.meridian-pitching-lab.app', password: 'x' });
    server.tables.coaches.unshift({ user_id: 'c1', name: null, username: 'coach', is_owner: true });
    const calls: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as Record<string, unknown>;
      calls.push(body);
      if (body.action === 'add_coach') { server.tables.coaches.push({ user_id: 'c9', name: body.name, username: 'coachjo', is_owner: false }); return new Response(JSON.stringify({ username: 'coachjo', password: 'aaaa-bbbb-cccc', name: body.name })); }
      if (body.action === 'reset_coach_password') return new Response(JSON.stringify({ username: 'coachsam', password: 'new1-new2-new3' }));
      if (body.action === 'remove_coach') { server.tables.coaches = server.tables.coaches.filter((c) => c.user_id !== body.user_id); return new Response(JSON.stringify({ ok: true })); }
      return new Response('{}', { status: 400 });
    });
    const shared: string[] = [];
    Object.defineProperty(navigator, 'share', { value: async ({ text }: { text: string }) => { shared.push(text); }, configurable: true });
    server.session = { user: { id: 'c1' }, access_token: 't' };
    render(<CoachPage />);
    await user.click(await screen.findByRole('link', { name: 'Coaches' }));
    expect(await screen.findByText('Pitching coach (you)')).toBeTruthy();
    // Add: the link is ready to text.
    await user.type(screen.getByLabelText(/New coach/), 'Jo Park');
    await user.click(screen.getByRole('button', { name: 'Add coach' }));
    await user.click(await screen.findByRole('button', { name: 'Send Jo Park the link' }));
    expect(shared[0]).toMatch(/staff\.html#join=coachjo\.aaaa-bbbb-cccc/);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    // Send link again for Sam: a fresh password, so an old link stops working.
    const sam = (await screen.findByText('Sam')).closest('li')!;
    await user.click(within(sam).getByRole('button', { name: 'Send link' }));
    await user.click(await screen.findByRole('button', { name: 'Send Sam the link' }));
    expect(shared[1]).toMatch(/#join=coachsam\.new1-new2-new3/);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    // Rename.
    await user.click(within(sam).getByRole('button', { name: 'Rename' }));
    await user.clear(screen.getByLabelText("Coach's name"));
    await user.type(screen.getByLabelText("Coach's name"), 'Sam Ortiz');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Sam Ortiz')).toBeTruthy();
    // Remove takes two taps.
    const row = screen.getByText('Sam Ortiz').closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Remove' }));
    await user.click(within(row).getByRole('button', { name: 'Tap again to remove' }));
    await waitFor(() => expect(screen.queryByText('Sam Ortiz')).toBeNull());
    expect(calls.map((c) => c.action)).toEqual(['add_coach', 'reset_coach_password', 'remove_coach']);
    vi.unstubAllGlobals();
  });

  it('any coach can answer where he starts, and it is saved for the player', async () => {
    const user = userEvent.setup();
    server.session = { user: { id: 'c2' }, access_token: 't' };
    render(<CoachPage />);
    await user.click(await screen.findByRole('link', { name: 'Players' }));
    expect(await screen.findByText('Where does he start?')).toBeTruthy();
    await user.click(await screen.findByText(/Avery/));
    await user.click(await screen.findByRole('button', { name: /thrown a little, once or twice a week/ }));
    await waitFor(() => expect(server.tables.players[0].track).toMatchObject({ start: { level: 'some', from: today }, okOn: today }));
    expect(await screen.findByText('Picked the wrong answer? Change it')).toBeTruthy();
    expect(screen.getByText(/catch 4 days, 35 throws out to 90 feet/)).toBeTruthy();
  });

  it('a coach writes a one-way note on his page and it shows at the top of his app', async () => {
    const user = userEvent.setup();
    server.session = { user: { id: 'c2' }, access_token: 't' };
    const { unmount } = render(<CoachPage />);
    await user.click(await screen.findByRole('link', { name: 'Players' }));
    await user.click(await screen.findByText(/Avery/));
    await user.type(await screen.findByLabelText('Note to him'), 'Great pen Saturday. Keep the front side closed.');
    await user.click(screen.getByRole('button', { name: 'Send note' }));
    await waitFor(() => expect(server.tables.players[0].coach_note).toBe('Great pen Saturday. Keep the front side closed.'));
    expect(typeof server.tables.players[0].coach_note_at).toBe('string');
    unmount();
    server.session = { user: { id: 'u1' }, access_token: 't' };
    render(<PlanPage />);
    expect(await screen.findByRole('heading', { name: 'From your coach' })).toBeTruthy();
    expect(screen.getByText('Great pen Saturday. Keep the front side closed.')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /reply/i })).toBeNull();
  });

  it('coach profiles show under Coaches, not in the pitcher list', async () => {
    const user = userEvent.setup();
    server.tables.players.push({ ...P1, id: 'p3', user_id: 'u3', local_id: 'L3', first_name: 'Rob', last_name: 'Coachman', username: 'robc', staff: true });
    server.session = { user: { id: 'c2' }, access_token: 't' };
    render(<CoachPage />);
    await user.click(await screen.findByRole('link', { name: 'Players' }));
    const rows = await screen.findAllByRole('row');
    expect(rows.map((r) => r.textContent).join(' ')).not.toMatch(/Coachman/);
    const sec = screen.getByRole('heading', { name: 'Coaches' }).closest('section')!;
    expect(sec.textContent).toMatch(/Rob Coachman/);
  });

  it('a player login is not a coach login', async () => {
    const user = userEvent.setup();
    render(<CoachPage />);
    await user.type(await screen.findByLabelText('Username'), 'averys');
    await user.type(screen.getByLabelText('Password'), 'abcd-efgh');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('That login is not a coach login.')).toBeTruthy();
  });

  it('flags: pain stops, a number 2 above his usual and a missing check-in are to watch', () => {
    const p = { ...P1, focus: [], trainer_program: [], trainer_note: '' } as never;
    const c = (day: string, n: number | null, flag = '') => ({ id: day + n, player_id: 'p1', day, arm_scale: n, areas: [], flag, created_at: day });
    expect(flagsFor(p, { checkins: [c(today, null, 'pain')] as never }, today)[0]).toMatchObject({ kind: 'stop' });
    const up = flagsFor(p, { checkins: [c(addDays(today, -9), 1), c(addDays(today, -7), 1), c(addDays(today, -5), 2), c(today, 4)] as never }, today);
    expect(up.map((f) => f.text)).toContain('Arm 3, usual 2');
    expect(flagsFor(p, { checkins: [c(addDays(today, -5), 1)] as never }, today).map((f) => f.text)).toContain('No check-in in 3 days');
  });
});

describe('position players', () => {
  const part = (what: string, at: string) => ({ what, cue: 'Test cue', drill: null, from: '2027-01-01', at, log: [] });
  beforeEach(async () => {
    await clearAll(db);
    server.tables.players = [{ ...P1, positions: ['SS'], parts: { hit: part('Hit thing', '2') }, arm_permission: false, profile_at: null, coach_note: 'See you Saturday' }];
  });
  it('his app has the schedule, his note and his parts, and no parent step, arm check-in or throwing plan', async () => {
    server.session = { user: { id: 'u1' }, access_token: 't' };
    render(<PlanPage />);
    expect(await screen.findByText('Hit thing')).toBeTruthy();
    expect(screen.getByText('See you Saturday')).toBeTruthy();
    expect(screen.queryByText('For a parent')).toBeNull();
    expect(screen.queryByText(/arm/i)).toBeNull();
    expect(within(screen.getByRole('navigation')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Today', 'Schedule']);
  });
  it('another coach sets a part from the coach view, and the phone and server settle on the newest of each', async () => {
    server.tables.users.push({ id: 'c1', email: 'coach@accounts.meridian-pitching-lab.app', password: 'x' });
    server.tables.coaches = [{ user_id: 'c1', name: 'Coach', username: 'coach', is_owner: false }];
    server.session = { user: { id: 'c1' }, access_token: 't' };
    const user = userEvent.setup();
    render(<CoachPage />);
    await user.click(await screen.findByRole('link', { name: 'Players' }));
    expect(await screen.findByText(/No pitchers have logins/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Position players' }));
    await user.click(await screen.findByRole('link', { name: 'Avery Stone' }));
    await user.click(await screen.findByRole('tab', { name: 'Fielding' }));
    await user.click(screen.getByRole('button', { name: 'Add one thing and a cue' }));
    await user.type(screen.getByLabelText('Working on, one thing'), 'Field thing');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Field thing')).toBeTruthy();
    const row = () => server.tables.players[0] as { parts: Record<string, { what: string }>; positions: string[] };
    expect([row().parts.hit.what, row().parts.field.what]).toEqual(['Hit thing', 'Field thing']);

    localStorage.setItem('playerApp.coachLogin', JSON.stringify({ username: 'coach', password: 'x' }));
    const now = new Date().toISOString();
    await db.athletes.add({ id: 'L1', firstName: 'Avery', lastName: 'Stone', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: '', positions: ['SS', '2B'], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: false, archived: false, createdAt: now, updatedAt: now, parts: { hit: part('Newer hit', '3') } });
    await syncPlayers(db);
    expect(row().positions).toEqual(['SS', '2B']);
    expect(row().parts.hit.what).toBe('Newer hit');
    const mine = (await db.athletes.get('L1'))!.parts!;
    expect([mine.hit!.what, mine.field!.what]).toEqual(['Newer hit', 'Field thing']);
    expect(server.writes.some(([t, , v]) => t === 'players' && !!(v as Record<string, unknown>)?.game_plan)).toBe(false);
  });
});

describe('pitches', () => {
  it('a pitcher sees the grips a coach approved, and nothing to approve', async () => {
    server.tables.grip_reviews = [{ pitch_id: 'sinker', rev: GRIPS.sinker.rev, status: 'ok', note: '' }];
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const user = userEvent.setup();
    render(<PlanPage />);
    await user.click(await screen.findByRole('link', { name: 'Pitches' }));
    const card = (name: string) => screen.getAllByText(name).find((e) => e.closest('details.fold'))!.closest('details')! as HTMLElement;
    await user.click(within(card('Sinker')).getByText('Sinker'));
    expect(await within(card('Sinker')).findByText('Ways to hold it')).toBeTruthy();
    expect(within(card('Cutter')).getByText('Grip:')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
  it('he picks a pitch and one to learn, sees what pairs, and it lands on the coach phone', async () => {
    await clearAll(db);
    const now = new Date().toISOString();
    await db.athletes.add({ id: 'L1', firstName: 'Avery', lastName: 'Stone', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: '', positions: ['P'], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: false, archived: false, createdAt: now, updatedAt: now });
    server.session = { user: { id: 'u1' }, access_token: 't' };
    const user = userEvent.setup();
    render(<PlanPage />);
    await user.click(await screen.findByRole('link', { name: 'Pitches' }));
    const card = (name: string) => screen.getAllByText(name).find((e) => e.closest('details.fold'))!.closest('details')! as HTMLElement;
    await user.click(within(card('Sinker')).getByRole('button', { name: 'I throw this' }));
    await waitFor(() => expect(within(card('Sinker')).getByText('Throws it')).toBeTruthy());
    await user.click(within(card('Splitter')).getByRole('button', { name: 'I want to learn this' }));
    expect(await screen.findByText(/Talk to your coach before you throw it/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sinks' }));
    expect(await screen.findByText(/Changeup first/)).toBeTruthy();
    expect(server.tables.players[0].arsenal).toMatchObject({ throws: ['sinker'], learn: 'splitter', learnOk: false, fb: 'sink' });
    cleanup();

    server.tables.users.push({ id: 'c1', email: 'coach@accounts.meridian-pitching-lab.app', password: 'x' });
    localStorage.setItem('playerApp.coachLogin', JSON.stringify({ username: 'coach', password: 'x' }));
    server.session = { user: { id: 'c1' }, access_token: 't' };
    await syncPlayers(db);
    expect(await db.athletes.get('L1')).toMatchObject({ arsenal: { throws: ['sinker'], learn: 'splitter' }, pitches: ['Fastball', 'Splitter', 'Sinker'].sort((x, y) => ['Fastball', 'Sinker', 'Splitter'].indexOf(x) - ['Fastball', 'Sinker', 'Splitter'].indexOf(y)) });
  });
});
