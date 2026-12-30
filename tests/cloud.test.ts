import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { LabDB } from '../src/db';
import { cloudOn, pendingCount, startRestore, syncCloud, turnOn, watch } from '../src/lib/cloud';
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
            const next = { ...r, data: JSON.parse(JSON.stringify(r.data)), updated_at: stamp() };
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
