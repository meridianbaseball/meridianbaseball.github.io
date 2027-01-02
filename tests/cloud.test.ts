import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { LabDB } from '../src/db';
import { NotACoach, cloudOn, pendingCount, startRestore, syncCloud, turnOn, watch, wipePhone } from '../src/lib/cloud';
import { addConcern, boiseDate, chartCardId, getOrStartCard, recordPitch, resolveConcern, saveCheckIn, undoLast } from '../src/lib/bullpen';
import { setCoachMe } from '../src/lib/me';
import type { Athlete } from '../src/types';
import type { SupabaseClient } from '@supabase/supabase-js';

// A made-up team on a fake server that keeps coach_records the way the real table does (server-stamped times).
type Row = { team_id: string; kind: string; rid: string; data: unknown; deleted: boolean; updated_at: string };
function fakeServer(team = 'team-1') {
  const rows: Row[] = [];
  let clock = 0;
  const stamp = () => new Date(Date.UTC(2026, 11, 29, 0, 0, 0, ++clock)).toISOString();
  const sb = {
    rpc: async (fn: string) => (fn === 'coach_team' ? { data: team, error: null } : { data: null, error: { message: 'no' } }),
    from: (t: string) => {
      expect(t).toBe('coach_records');
      const filters: Array<(r: Row) => boolean> = [];
      let lim = 1000;
      const q = {
        upsert: async (input: Row | Row[]) => {
          for (const r of Array.isArray(input) ? input : [input]) {
            expect(r.team_id).toBe(team);
            const i = rows.findIndex((x) => x.team_id === r.team_id && x.kind === r.kind && x.rid === r.rid);
            const next = { ...r, kind: r.kind, data: JSON.parse(JSON.stringify(r.data)), updated_at: stamp() };
            if (i >= 0) rows[i] = next; else rows.push(next);
          }
          return { error: null };
        },
        select: () => q,
        eq: (k: keyof Row, v: unknown) => { filters.push((r) => r[k] === v); return q; },
        gt: (k: keyof Row, v: string) => { filters.push((r) => (r[k] as string) > v); return q; },
        order: () => q,
        limit: (n: number) => { lim = n; return q; },
        then: (res: (v: { data: Row[]; error: null }) => void) => res({ data: rows.filter((r) => filters.every((f) => f(r))).sort((a, b) => a.updated_at.localeCompare(b.updated_at)).slice(0, lim), error: null }),
      };
      return q;
    },
  } as unknown as SupabaseClient;
  return { sb, rows };
}

const athlete = (id: string, first: string, photo: Blob | null = null): Athlete => ({
  id, firstName: first, lastName: 'Madeup', preferredName: '', pronunciation: '', birthDate: '', gradYear: 2028, level: '', jersey: '', throws: 'R', positions: ['P'],
  photo, pronunciationAudio: null, faceCue: 'Big grin', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '',
});

let n = 0;
function phone() { const db = new LabDB(`phone-${++n}`); watch(db); return db; }
const snapshot = () => ({ ...localStorage });
const swap = (s: Record<string, string>) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); };

describe('automatic saving to the server', () => {
  beforeEach(() => localStorage.clear());

  it('a phone with nothing on it gets everything back by signing in, photos included', async () => {
    const server = fakeServer();
    const a = phone();
    await a.athletes.add({ ...athlete('x1', 'Testy', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })), parentOk: true });
    await a.athletes.add(athlete('x2', 'Nookie', new Blob([new Uint8Array([4])], { type: 'image/jpeg' })));
    await turnOn(a);
    await a.checkins.add({ athleteId: 'x1', date: '2026-12-29', at: '', note: '', armScale: 2 });
    await a.sessions.add({ id: 's1', athleteId: 'x1', date: '2026-12-29', groupId: null, lane: 1, radar: true, setup: { rubber: '', start: '', surface: 'Mound', distance: '', effort: '' }, planned: [], status: 'finished', stopped: false, source: 'live', note: '', startedAt: '', finishedAt: '' } as never);
    await a.pitches.bulkAdd([1, 2, 3].map((i) => ({ id: `s1:${i}`, sessionId: 's1', athleteId: 'x1', date: '2026-12-29', seq: i, pitchType: 'Fastball', call: 'T', mph: 70, source: 'live', at: '' }) as never));
    await a.tests.put({ id: 'x1:2026-12-29', athleteId: 'x1', date: '2026-12-29', heightIn: 70, weightLb: 160, jumpIn: [80, null, null], ballLb: 6, mbThrowSide: [40, null, null], mbGloveSide: [null, null, null], strideMph: [null, null, null], note: '', updatedAt: '' });
    localStorage.setItem('velo-standards', '{"start":80}');
    expect(pendingCount()).toBeGreaterThan(0);
    await syncCloud(a, server.sb);
    expect(pendingCount()).toBe(0);
    expect(server.rows.some((r) => r.kind === 'athletes' && typeof (r.data as Athlete).photo === 'string')).toBe(true);
    // No parent OK yet: his record is saved, his photo is not.
    expect((server.rows.find((r) => r.kind === 'athletes' && (r.data as Athlete).id === 'x2')?.data as Athlete).photo).toBeNull();

    // The icon is deleted: new storage, nothing on the phone.
    localStorage.clear();
    const b = phone();
    startRestore();
    const r = await syncCloud(b, server.sb);
    expect(r.received).toBeGreaterThanOrEqual(7);
    const back = await b.athletes.get('x1');
    expect(back?.faceCue).toBe('Big grin');
    expect(back?.photo).toBeInstanceOf(Blob);
    expect(await b.pitches.count()).toBe(3);
    expect(await b.checkins.count()).toBe(1);
    expect((await b.tests.get('x1:2026-12-29'))?.weightLb).toBe(160);
    expect(localStorage.getItem('velo-standards')).toBe('{"start":80}');
    expect(cloudOn()).toBe(true);
    // Bringing records in doesn't send them straight back.
    expect(pendingCount()).toBe(0);
  });

  it('works offline: changes wait, then send; deletes travel; a change still waiting here wins', async () => {
    const server = fakeServer();
    const a = phone();
    await turnOn(a);
    await a.athletes.bulkAdd([athlete('x1', 'Testy'), athlete('x2', 'Madeup')]);
    expect(pendingCount()).toBe(2); // no signal yet: nothing lost
    await syncCloud(a, server.sb);
    const phoneA = snapshot();

    localStorage.clear();
    const b = phone();
    startRestore();
    await syncCloud(b, server.sb);
    expect(await b.athletes.count()).toBe(2);
    await b.athletes.update('x2', { jersey: '12' }); // waiting on phone B
    const phoneB = snapshot();

    swap(phoneA);
    await a.athletes.delete('x1');
    await a.athletes.update('x2', { jersey: '99' });
    await syncCloud(a, server.sb);

    swap(phoneB);
    await syncCloud(b, server.sb);
    expect(await b.athletes.get('x1')).toBeUndefined();
    // B's own waiting change was sent first and is kept.
    expect((await b.athletes.get('x2'))?.jersey).toBe('12');
  });

  it('saves nothing while it is off', async () => {
    const a = phone();
    await a.athletes.add(athlete('x1', 'Testy'));
    expect(pendingCount()).toBe(0);
  });
});

describe('two coaches on the same records', () => {
  const sam = { user_id: 'sam-user-id', name: 'Sam', is_owner: false };
  let phoneA: Record<string, string>;
  let phoneB: Record<string, string>;
  let a: LabDB, b: LabDB;
  let server: ReturnType<typeof fakeServer>;
  const onA = async <T,>(fn: () => Promise<T>) => { swap(phoneA); const r = await fn(); phoneA = snapshot(); return r; };
  const onB = async <T,>(fn: () => Promise<T>) => { swap(phoneB); const r = await fn(); phoneB = snapshot(); return r; };
  const syncA = () => onA(() => syncCloud(a, server.sb));
  const syncB = () => onB(() => syncCloud(b, server.sb));

  beforeEach(async () => {
    localStorage.clear();
    server = fakeServer();
    [a, b] = [phone(), phone()];
    await turnOn(a);
    await a.athletes.add(athlete('x1', 'Testy'));
    localStorage.setItem('velo-standards', '{"start":80}');
    localStorage.setItem('roster-order', 'name');
    await syncCloud(a, server.sb);
    phoneA = snapshot();
    localStorage.clear();
    setCoachMe(sam);
    startRestore();
    await syncCloud(b, server.sb);
    phoneB = snapshot();
  });

  it('one bullpen on two phones: same card, a coach hands off mid-bullpen, pitch numbers end up in throwing order', async () => {
    const tick = () => new Promise((r) => setTimeout(r, 3));
    const today = boiseDate();
    // Coach A starts him; coach B opens him before anything has synced. Same card either way.
    const idA = await onA(() => getOrStartCard(a, 'x1', today));
    const idB = await onB(() => getOrStartCard(b, 'x1', today));
    expect(idA).toBe(chartCardId('x1', today));
    expect(idB).toBe(idA);
    await onA(async () => { await recordPitch(a, idA, { pitchType: 'Fastball', call: 'T', mph: 74 }); await tick(); await recordPitch(a, idA, { pitchType: 'Fastball', call: 'Z', mph: 75 }); });
    await tick();
    // B taps before A's pitches arrive: B also thinks this is pitch 1.
    const mine = await onB(() => recordPitch(b, idB, { pitchType: 'Changeup', call: 'O', mph: null }));
    expect(mine.seq).toBe(1);
    await syncA(); await syncB(); await syncA();
    for (const d of [a, b]) {
      expect(await d.sessions.where('athleteId').equals('x1').count()).toBe(1);
      const rows = (await d.pitches.where('sessionId').equals(idA).toArray()).sort((x, y) => x.seq - y.seq);
      expect(rows.map((r) => [r.seq, r.call])).toEqual([[1, 'T'], [2, 'Z'], [3, 'O']]);
    }
    // After the hand-off, B picks up at the next number.
    await tick();
    expect((await onB(() => recordPitch(b, idB, { pitchType: 'Fastball', call: 'T', mph: null }))).seq).toBe(4);
    // Undo on B takes back B's pitch, never A's.
    const undone = await onB(() => undoLast(b, idB, mine.id));
    expect(undone?.call).toBe('O');
    await syncB(); await syncA();
    expect((await a.pitches.where('sessionId').equals(idA).toArray()).map((r) => r.call).sort()).toEqual(['T', 'T', 'Z']);
  });

  it('check-ins and holds made on both phones at once all survive, in the order they happened', async () => {
    const c = { athleteId: 'x1', date: '2027-01-02', note: '', areas: [] };
    await onA(() => saveCheckIn(a, { ...c, armScale: 2 }));
    await onB(() => saveCheckIn(b, { ...c, armScale: 6 }));
    await onA(() => addConcern(a, { athleteId: 'x1', date: '2027-01-02', kind: 'pain', blocking: true, note: '', sessionId: null }));
    await onB(() => addConcern(b, { athleteId: 'x1', date: '2027-01-02', kind: 'sore', blocking: true, note: '', sessionId: null }));
    await syncA(); await syncB(); await syncA();
    for (const d of [a, b]) {
      expect((await d.checkins.toArray()).map((x) => x.armScale)).toEqual([2, 6]);
      expect((await d.concerns.toArray()).map((x) => x.kind).sort()).toEqual(['pain', 'sore']);
    }
  });

  it('one pain report from a player brought in by both phones is one check-in and one hold, and clearing it sticks', async () => {
    const c = { athleteId: 'x1', date: '2027-01-02', note: 'From his phone', flag: 'pain' as const, armScale: null, remoteId: 'k1' };
    await onA(() => saveCheckIn(a, c, '2027-01-02T17:00:00Z'));
    await onB(() => saveCheckIn(b, c, '2027-01-02T17:00:00Z'));
    await syncA(); await syncB(); await syncA();
    expect([await a.checkins.count(), await b.checkins.count(), await a.concerns.count(), await b.concerns.count()]).toEqual([1, 1, 1, 1]);
    await onA(async () => resolveConcern(a, (await a.concerns.toArray())[0].id!, 'Trainer'));
    await syncA(); await syncB();
    await onB(() => saveCheckIn(b, c, '2027-01-02T17:00:00Z'));
    await syncB(); await syncA();
    expect((await a.concerns.toArray())[0].resolvedNote).toBe('Trainer');
  });

  it('a newer check-in from his phone reads as the latest one', async () => {
    const c = { athleteId: 'x1', date: '2027-01-02', note: '', flag: '' as const };
    for (const [id, n, at] of [['zz', 1, '2027-01-02T15:00:00Z'], ['aa', 5, '2027-01-02T16:00:00Z'], ['mm', 3, '2027-01-02T17:00:00Z']] as const) await onB(() => saveCheckIn(b, { ...c, armScale: n, remoteId: id }, at));
    expect((await b.checkins.where('athleteId').equals('x1').toArray()).map((x) => x.armScale)).toEqual([1, 5, 3]);
  });

  it('saving a record exactly as it was sends nothing, so it cannot undo another coach', async () => {
    await onB(() => b.athletes.update('x1', { firstName: 'Testy' }));
    swap(phoneB);
    expect(pendingCount()).toBe(0);
  });

  it('team settings are shared both ways; how each coach sorts his lists is his own, and so is his name practice', async () => {
    expect([phoneB['velo-standards'], phoneB['roster-order']]).toEqual(['{"start":80}', undefined]);
    await onB(async () => { localStorage.setItem('velo-standards', '{"start":76}'); localStorage.setItem('roster-order', 'best'); await b.reviews.add({ cardId: 'x1:f', athleteId: 'x1' } as never); });
    await syncB(); await syncA();
    expect([phoneA['velo-standards'], phoneA['roster-order']]).toEqual(['{"start":76}', 'name']);
    expect(await a.reviews.count()).toBe(0);
    await onA(async () => localStorage.setItem('velo-standards', '{"start":78}'));
    await syncA(); await syncB();
    expect(phoneB['velo-standards']).toBe('{"start":78}');
  });

  it('picks up a change that landed behind the last one seen', async () => {
    const last = server.rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    server.rows.push({ team_id: 'team-1', kind: 'athletes', rid: 's:x9', data: { ...athlete('x9', 'Late') }, deleted: false, updated_at: new Date(Date.parse(last) - 1).toISOString() });
    await syncB();
    expect((await b.athletes.get('x9'))?.firstName).toBe('Late');
  });

  it('a removed coach is told apart from a bad connection, and wiping his phone deletes nothing on the server', async () => {
    const before = server.rows.filter((r) => !r.deleted).length;
    const rpc = (data: unknown, error: unknown) => ({ ...server.sb, rpc: async () => ({ data, error }) }) as unknown as SupabaseClient;
    await expect(onB(() => syncCloud(b, rpc(null, { message: 'Failed to fetch' })))).rejects.not.toBeInstanceOf(NotACoach);
    await expect(onB(() => syncCloud(b, rpc(null, null)))).rejects.toBeInstanceOf(NotACoach);
    await onB(() => wipePhone(b));
    expect(await b.athletes.count()).toBe(0);
    expect(Object.keys(phoneB)).toEqual([]);
    await syncA();
    expect(await a.athletes.count()).toBe(1);
    expect(server.rows.filter((r) => !r.deleted).length).toBe(before);
  });
});
