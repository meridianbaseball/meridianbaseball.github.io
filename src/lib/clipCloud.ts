// Slow-mo on the server: a clip goes up from the phone that added it, then every coach and the player himself can watch it, season after
// season. The phone keeps its copy only until the server has it.
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../db';
import { clipDb, deleteClip, type AngleId, type Clip } from './clips';
import type { Mark } from './marks';
import { must } from './playerApp';
import { SYNC_PUBLIC_KEY, SYNC_URL } from './sync';

export interface RemoteClip { id: string; player_id: string; session: string; day: string; seq: number; angle: AngleId; pitch_type: string; mph: number | null; fps: number; seconds: number; ready: boolean; marks?: Mark[] }

/** One clip however it is stored. */
export interface Shot { id: string; session: string; day: string; seq: number; angle: AngleId; type: string; mph: number | null; fps: number; seconds: number; local?: Clip; remote?: RemoteClip }

const COLUMNS = 'id, player_id, session, day, seq, angle, pitch_type, mph, fps, seconds, ready, marks';
export const CLIPS_CHANGED = 'clips-changed';

async function call(sb: SupabaseClient, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data } = await sb.auth.getSession();
  const res = await fetch(`${SYNC_URL}/functions/v1/clips`, {
    method: 'POST',
    headers: { apikey: SYNC_PUBLIC_KEY, 'Content-Type': 'application/json', ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}) },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(out.error ?? 'That didn\u2019t work. Try again.'));
  return out;
}

/** Every clip of his on the server, oldest first. */
export async function loadClips(sb: SupabaseClient, by: { localId: string } | { playerId: string }): Promise<RemoteClip[]> {
  let id = 'playerId' in by ? by.playerId : '';
  if ('localId' in by) id = (must(await sb.from('players').select('id').eq('local_id', by.localId).maybeSingle()) as { id: string } | null)?.id ?? '';
  if (!id) return [];
  const rows = (must(await sb.from('player_clips').select(COLUMNS).eq('player_id', id).eq('ready', true).order('day').order('seq')) ?? []) as RemoteClip[];
  return rows.map((r) => ({ ...r, mph: r.mph === null ? null : Number(r.mph), seconds: Number(r.seconds) }));
}

/** A link that works for an hour. */
export async function clipUrl(sb: SupabaseClient, id: string): Promise<string> {
  const links = (await call(sb, { action: 'links', ids: [id] })).links as Record<string, string> | undefined;
  if (!links?.[id]) throw new Error('This clip isn\u2019t there any more.');
  return links[id];
}

export async function removeClip(sb: SupabaseClient, id: string): Promise<void> {
  await call(sb, { action: 'remove', id });
  window.dispatchEvent(new Event(CLIPS_CHANGED));
}

/** Before his login is removed: his videos would otherwise stay behind with nothing pointing at them. */
export async function removeClipsOfPlayer(sb: SupabaseClient, playerId: string): Promise<void> {
  const any = must(await sb.from('player_clips').select('id').eq('player_id', playerId).limit(1)) as unknown[] | null;
  if (any?.length) await call(sb, { action: 'remove_player', player_id: playerId });
}

/** A baseball year runs August to July, so fall, winter and the season count together. */
export const seasonOf = (day: string): number => Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 8 ? 1 : 0);

/**
 * What is not kept, as RJ set it: his first bullpen ever, the first of each year, his latest and the one before it stay. Worked out for each
 * angle, so a bullpen missing an angle never costs him an older one.
 */
export function extras<T extends Pick<RemoteClip, 'id' | 'day' | 'session' | 'angle'>>(all: readonly T[]): T[] {
  const keep = new Set<string>();
  for (const angle of new Set(all.map((c) => c.angle))) {
    const mine = all.filter((c) => c.angle === angle).sort((a, b) => a.day.localeCompare(b.day) || a.session.localeCompare(b.session));
    const years = new Set<number>();
    mine.forEach((c, i) => {
      const y = seasonOf(c.day);
      if (!years.has(y) || i >= mine.length - 2) keep.add(c.id);
      years.add(y);
    });
  }
  return all.filter((c) => !keep.has(c.id));
}

let busy = false;
let notBefore = 0;
const RETRY_MS = 5 * 60_000;
export const retryNow = () => { notBefore = 0; };

/** Sends what is waiting on this phone, one clip at a time. After a failure it waits a few minutes, so bad signal doesn't burn his data. */
export async function sendClips(sb: SupabaseClient): Promise<number> {
  if (busy || Date.now() < notBefore) return 0;
  busy = true;
  let sent = 0;
  const touched = new Set<string>();
  try {
    const waiting = await clipDb.clips.toArray();
    if (!waiting.length) return 0;
    const players = (must(await sb.from('players').select('id, local_id, staff, video_ok_at')) ?? []) as Array<{ id: string; local_id: string; staff?: boolean; video_ok_at?: string | null }>;
    for (const c of waiting) {
      const p = players.find((x) => x.local_id === c.athleteId);
      const same = p ? must(await sb.from('player_clips').select('id').eq('player_id', p.id).eq('session', c.sessionId).eq('angle', c.angle)) as Array<{ id: string }> : [];
      const wait = !p ? 'login' : !p.staff && !p.video_ok_at ? 'ok' : same.some((x) => x.id !== c.rid) ? 'taken' : undefined;
      if (wait !== c.wait) await clipDb.clips.update(c.id, { wait });
      if (!p || wait) continue;
      const file = (await clipDb.files.get(c.id))?.blob;
      const pitch = await db.pitches.where('sessionId').equals(c.sessionId).filter((r) => r.seq === c.seq).first();
      if (!file) { await deleteClip(c.id); continue; }
      const mime = file.type === 'video/quicktime' ? 'video/quicktime' : 'video/mp4';
      must(await sb.from('player_clips').upsert({
        id: c.rid, player_id: p.id, session: c.sessionId, day: c.date, seq: c.seq, angle: c.angle,
        pitch_type: pitch?.pitchType ?? '', mph: pitch?.mph ?? null, fps: c.fps, seconds: c.seconds, bytes: file.size, mime, ready: false,
      }, { onConflict: 'id' }));
      const { url } = await call(sb, { action: 'upload', id: c.rid });
      const res = await fetch(String(url), { method: 'PUT', headers: { 'Content-Type': mime }, body: file });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      must(await sb.from('player_clips').update({ ready: true }).eq('id', c.rid));
      await deleteClip(c.id);
      sent += 1;
      touched.add(p.id);
    }
    // Only once the new ones are safely there.
    for (const playerId of touched) {
      const gone = extras(await loadClips(sb, { playerId }));
      if (gone.length) await call(sb, { action: 'remove', ids: gone.map((c) => c.id) });
    }
  } catch (e) {
    notBefore = Date.now() + RETRY_MS;
    throw e;
  } finally {
    busy = false;
    if (sent) window.dispatchEvent(new Event(CLIPS_CHANGED));
  }
  return sent;
}

/** The phone's own and the server's, as one list, oldest first. A clip that is in both shows once. */
export function shots(local: readonly Clip[], remote: readonly RemoteClip[], pitch: (session: string, seq: number) => { pitchType: string; mph: number | null } | undefined): Shot[] {
  const have = new Set(remote.map((r) => r.id));
  const all: Shot[] = [
    ...remote.map((r) => ({ id: r.id, session: r.session, day: r.day, seq: r.seq, angle: r.angle, type: r.pitch_type, mph: r.mph, fps: r.fps, seconds: r.seconds, remote: r })),
    ...local.filter((c) => !have.has(c.rid)).map((c) => ({ id: c.rid, session: c.sessionId, day: c.date, seq: c.seq, angle: c.angle, type: '', mph: null, fps: c.fps, seconds: c.seconds, local: c })),
  ];
  // A coach's phone has the card, so a speed fixed later is the one shown.
  return all.map((s) => { const p = pitch(s.session, s.seq); return p ? { ...s, type: p.pitchType, mph: p.mph } : s; })
    .sort((a, b) => a.day.localeCompare(b.day) || a.session.localeCompare(b.session) || a.seq - b.seq);
}

/** His first and latest from one angle. Null until there are two bullpens to compare. */
export function firstAndLatest(all: readonly Shot[], angle: AngleId): [Shot, Shot] | null {
  const mine = all.filter((s) => s.angle === angle);
  const a = mine[0];
  const b = mine.at(-1);
  return a && b && a.session !== b.session ? [a, b] : null;
}
