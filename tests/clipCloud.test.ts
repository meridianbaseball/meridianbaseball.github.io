import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clipDb, type AngleId } from '../src/lib/clips';
import { extras, firstAndLatest, retryNow, seasonOf, sendClips, shots, type RemoteClip } from '../src/lib/clipCloud';
import { stepTo } from '../src/components/ClipView';

const clip = (day: string, angle: AngleId = 'side'): RemoteClip => ({ id: `${day}-${angle}`, player_id: 'p1', session: `s-${day}`, day, seq: 18, angle, pitch_type: 'Fastball', mph: 80, fps: 240, seconds: 4, ready: true });

describe('what is kept', () => {
  it('first ever, first of each baseball year, the latest and the one before', () => {
    expect([seasonOf('2027-01-02'), seasonOf('2027-07-31'), seasonOf('2027-08-01')]).toEqual([2026, 2026, 2027]);
    const days = ['2027-01-06', '2027-01-09', '2027-02-10', '2027-05-01', '2027-12-08', '2027-12-11', '2028-01-05', '2028-01-08', '2028-12-02', '2028-12-06', '2028-12-09', '2028-12-13'];
    expect(extras(days.map((d) => clip(d))).map((c) => c.day)).toEqual(['2027-01-09', '2027-02-10', '2027-05-01', '2027-12-11', '2028-01-05', '2028-01-08', '2028-12-06']);
    expect(extras(days.slice(0, 3).map((d) => clip(d)))).toEqual([]);
  });
  it('a bullpen missing an angle never costs an older one', () => {
    const all = [clip('2027-01-06'), clip('2027-01-06', 'behind'), clip('2027-01-09', 'behind'), clip('2027-01-13'), clip('2027-01-16'), clip('2027-01-20')];
    expect(extras(all).map((c) => c.id)).toEqual(['2027-01-13-side']);
  });
  it('compares two different bullpens, and shows the speed on the card', () => {
    const list = shots([], [clip('2027-01-06'), clip('2027-01-09')], (s) => (s === 's-2027-01-09' ? { pitchType: 'Fastball', mph: 82 } : undefined));
    expect(firstAndLatest(list, 'side')!.map((c) => [c.day, c.mph])).toEqual([['2027-01-06', 80], ['2027-01-09', 82]]);
    expect(firstAndLatest(list, 'front')).toBeNull();
    expect(firstAndLatest(list.slice(0, 1), 'side')).toBeNull();
  });
  it('steps exactly one frame', () => {
    let t = 0;
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) { t = stepTo(t, 240, 1, 4); seen.push(Math.floor(t * 240)); }
    expect(seen).toEqual([1, 2, 3, 4, 5]);
    expect(Math.floor(stepTo(t, 240, -1, 4) * 240)).toBe(4);
  });
});

/** Just enough of the server: rows by table, and every filter the code uses. */
function server(tables: Record<string, Array<Record<string, unknown>>>) {
  const from = (t: string) => {
    let hit = () => tables[t];
    const q: Record<string, unknown> = {};
    const filter = (f: (r: Record<string, unknown>) => boolean) => { const was = hit; hit = () => was().filter(f); return q; };
    Object.assign(q, {
      select: () => q, order: () => q, limit: () => q,
      eq: (k: string, v: unknown) => filter((r) => r[k] === v),
      upsert: (v: Record<string, unknown>) => { const i = tables[t].findIndex((r) => r.id === v.id); if (i < 0) tables[t].push({ ...v }); else Object.assign(tables[t][i], v); return q; },
      update: (v: Record<string, unknown>) => { const was = hit; hit = () => { const rows = was(); return rows; }; q.then = (res: (x: unknown) => unknown) => { hit().forEach((r) => Object.assign(r, v)); return Promise.resolve({ data: null, error: null }).then(res); }; return q; },
      then: (res: (x: unknown) => unknown) => Promise.resolve({ data: hit(), error: null }).then(res),
    });
    return q;
  };
  return { from, auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } } as unknown as SupabaseClient;
}

describe('sending', () => {
  const calls: string[] = [];
  let putOk = true;
  let tables: Record<string, Array<Record<string, unknown>>>;
  beforeEach(async () => {
    await clipDb.clips.clear(); await clipDb.files.clear();
    calls.length = 0; putOk = true; retryNow();
    tables = { players: [{ id: 'p1', local_id: 'L1', staff: false, video_ok_at: null }], player_clips: [] };
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (init.method === 'PUT') { calls.push('put'); return { ok: putOk, status: putOk ? 200 : 500 }; }
      const b = JSON.parse(String(init.body)) as { action: string; ids?: string[] };
      calls.push(b.action);
      if (b.action === 'remove') tables.player_clips = tables.player_clips.filter((r) => !b.ids!.includes(r.id as string));
      return { ok: true, json: async () => (b.action === 'upload' ? { url: 'https://store.test/x' } : {}) };
    });
    await clipDb.clips.put({ id: 's9:side', rid: 'r9', athleteId: 'L1', sessionId: 's9', date: '2027-02-20', seq: 18, angle: 'side', fps: 240, seconds: 4, at: '' });
    await clipDb.files.put({ id: 's9:side', blob: new Blob(['x'], { type: 'video/quicktime' }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('waits for a parent, keeps the clip when the upload fails, then sends it, drops the phone copy and clears the in-between ones', async () => {
    const sb = server(tables);
    expect(await sendClips(sb)).toBe(0);
    expect(calls).toEqual([]);
    expect((await clipDb.clips.get('s9:side'))!.wait).toBe('ok');

    tables.players[0].video_ok_at = '2027-01-03';
    tables.player_clips.push(...['2027-01-06', '2027-01-09', '2027-02-10'].map((d) => ({ ...clip(d) })));
    putOk = false;
    await expect(sendClips(sb)).rejects.toThrow(/500/);
    expect(await clipDb.files.count()).toBe(1);
    expect(tables.player_clips.find((r) => r.id === 'r9')).toMatchObject({ ready: false });
    // Straight after a failure it holds off.
    expect(await sendClips(sb)).toBe(0);

    putOk = true; retryNow();
    expect(await sendClips(sb)).toBe(1);
    expect(await clipDb.clips.count()).toBe(0);
    expect(tables.player_clips.map((r) => r.id)).toEqual(['2027-01-06-side', '2027-02-10-side', 'r9']);
    expect(tables.player_clips.at(-1)).toMatchObject({ ready: true, player_id: 'p1', mime: 'video/quicktime' });
  });
});
