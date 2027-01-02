// Saves the coach phone's records to the server by itself, so a new phone (or a deleted home screen icon) only
// needs the coach login to get everything back. The phone stays the working copy: it works offline, keeps a list
// of what changed, and sends it when it can. Coaches of the same team only; players never read these rows.
// Photos and name recordings are saved too (RJ, Dec 29), already shrunk to 512 px on capture; they can be switched off.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Table, Transaction } from 'dexie';
import type { LabDB } from '../db';
import type { Athlete } from '../types';
import { isOwner } from './me';
import { renumber } from './bullpen';

/** Every table on the phone that is saved, by its name on the server. */
export const KINDS = ['athletes', 'memory', 'reviews', 'confusions', 'retention', 'intakes', 'health', 'plans', 'checkins', 'concerns', 'sessions', 'pitches', 'otherThrows', 'depth', 'tests', 'schedule', 'away', 'armTests'] as const;
export type Kind = (typeof KINDS)[number];
/** Each coach learns names at his own pace, so only the pitching coach's name practice is saved; the rest is one shared set of records. */
const OWN_KINDS: readonly Kind[] = ['memory', 'reviews', 'confusions', 'retention'];
const shares = (kind: Kind) => isOwner() || !OWN_KINDS.includes(kind);
/** Tables numbered by the phone. Two phones would both hand out 1, 2, 3, so the number comes from the clock instead. */
const NUMBERED: readonly Kind[] = ['reviews', 'confusions', 'retention', 'intakes', 'health', 'checkins', 'concerns', 'otherThrows'];

/** Settings kept outside the database that every coach shares. The team key keeps helper sync on the same team. */
const SHARED_SETTINGS = ['velo-standards', 'practice.settings', 'testDay.ballLb', 'schedule.settings', 'sync.teamKey'];
/** How one coach likes his lists sorted. Saved for the pitching coach only, so nobody changes anyone else's view. */
const OWN_SETTINGS = ['roster-order', 'depth-view'];
const settingKeys = () => (isOwner() ? [...SHARED_SETTINGS, ...OWN_SETTINGS] : SHARED_SETTINGS);

const ON = 'cloud.on';
const PHOTOS = 'cloud.photos';
const OUTBOX = 'cloud.outbox';
const LAST = 'cloud.lastPull';
const SENT_SETTINGS = 'cloud.sentSettings';
const SAVED_AT = 'cloud.savedAt';
const RECENT = 'cloud.recent';

export const cloudOn = () => localStorage.getItem(ON) === '1';
export const photosOn = () => localStorage.getItem(PHOTOS) !== '0';
export const lastSaved = () => localStorage.getItem(SAVED_AT);

type Outbox = Record<string, number>; // "kind|id" -> change counter
const readOutbox = (): Outbox => { try { return JSON.parse(localStorage.getItem(OUTBOX) ?? '{}'); } catch { return {}; } };
const writeOutbox = (o: Outbox) => localStorage.setItem(OUTBOX, JSON.stringify(o));
export const pendingCount = () => Object.keys(readOutbox()).length;

let listeners: Array<() => void> = [];
export function onCloudChange(fn: () => void): () => void { listeners.push(fn); return () => { listeners = listeners.filter((x) => x !== fn); }; }
const notify = () => listeners.forEach((fn) => fn());

function mark(kind: Kind, id: unknown) {
  if (!cloudOn() || !shares(kind) || id === undefined || id === null) return;
  const o = readOutbox();
  const k = `${kind}|${typeof id === 'number' ? `n:${id}` : `s:${String(id)}`}`;
  o[k] = (o[k] ?? 0) + 1;
  writeOutbox(o);
  notify();
}

let lastNumber = 0;
/** Bigger every time, and different on every phone: milliseconds, then three random digits. */
function nextNumber(): number {
  lastNumber = Math.max(lastNumber + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000));
  return lastNumber;
}
/**
 * The same number on every phone for the same server row, so two phones bringing it in make one record.
 * With the time it was made, it also sorts in order with everything else, which "his latest check-in" counts on.
 */
export function numberFor(text: string, made?: string): number {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const ms = made ? Date.parse(made) : NaN;
  if (Number.isFinite(ms)) return ms * 1000 + ((a >>> 0) % 1000);
  // Below 2^50, under the clock numbers' range, and never a small number an older record could have.
  return 2 ** 32 + (b & 0x1ffff) * 2 ** 32 + (a >>> 0);
}

/** Changes that came from the server, or a wipe of this phone, are not sent back. */
const quiet = new WeakSet<Transaction>();

/** Watches every saved table; each add, change or delete goes on the outbox. Call once per database. */
export function watch(db: LabDB): void {
  for (const kind of KINDS) {
    const t = (db as unknown as Record<Kind, Table<unknown, unknown>>)[kind];
    t.hook('creating', function (primKey, _obj, tx) {
      const id = primKey ?? (NUMBERED.includes(kind) ? nextNumber() : undefined);
      if (!quiet.has(tx)) this.onsuccess = (key) => mark(kind, key ?? id);
      return primKey === undefined ? id : undefined;
    });
    // Saving a record exactly as it was is not a change, and sending it could undo another coach's.
    t.hook('updating', (mods, primKey, _obj, tx) => { if (!quiet.has(tx) && Object.keys(mods).length) mark(kind, primKey); });
    t.hook('deleting', (primKey, _obj, tx) => { if (!quiet.has(tx)) mark(kind, primKey); });
  }
}

const table = (db: LabDB, kind: Kind) => (db as unknown as Record<Kind, Table<Record<string, unknown>, unknown>>)[kind];
const parseRid = (rid: string): string | number => (rid.startsWith('n:') ? Number(rid.slice(2)) : rid.slice(2));

async function blobToDataUrl(b: Blob | null | undefined): Promise<string | null> {
  if (!b) return null;
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:${b.type || 'application/octet-stream'};base64,${btoa(bin)}`;
}
export function dataUrlToBlob(u: unknown): Blob | null {
  if (typeof u !== 'string') return null;
  const m = /^data:([^;]*);base64,(.*)$/.exec(u);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

/** What goes to the server for one record. Photos and voice clips only when photos are on and his parent has OK'd. */
async function toServer(kind: Kind, rec: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (kind !== 'athletes') return rec;
  const a = rec as unknown as Athlete;
  const { photo, pronunciationAudio, ...rest } = a;
  // A pitcher's photo goes up only once his parent's OK is on file (a coach's own profile needs none).
  if (!photosOn() || !(a.parentOk || a.staff)) return { ...rest, photo: null, pronunciationAudio: null };
  return { ...rest, photo: await blobToDataUrl(photo), pronunciationAudio: await blobToDataUrl(pronunciationAudio) };
}

/** A record from the server, merged so a photo on this phone is never wiped by a copy saved without photos. */
function fromServer(kind: Kind, data: Record<string, unknown>, local: Record<string, unknown> | undefined): Record<string, unknown> {
  if (kind !== 'athletes') return data;
  const photo = dataUrlToBlob(data.photo) ?? (local?.photo as Blob | null | undefined) ?? null;
  const pronunciationAudio = dataUrlToBlob(data.pronunciationAudio) ?? (local?.pronunciationAudio as Blob | null | undefined) ?? null;
  return { ...data, photo, pronunciationAudio };
}

export interface CloudResult { sent: number; received: number }

/** Puts every record on the phone on the outbox, for the first save or after turning photos on. */
export async function markEverything(db: LabDB): Promise<void> {
  const o = readOutbox();
  for (const kind of KINDS.filter(shares)) {
    for (const key of await table(db, kind).toCollection().primaryKeys()) {
      const k = `${kind}|${typeof key === 'number' ? `n:${key}` : `s:${String(key)}`}`;
      o[k] = (o[k] ?? 0) + 1;
    }
  }
  writeOutbox(o);
  localStorage.removeItem(SENT_SETTINGS);
}

/** The server answered, and this login is not one of the team's coaches any more. */
export class NotACoach extends Error {}

async function teamId(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb.rpc('coach_team');
  if (error) throw new Error(error.message);
  if (!data) throw new NotACoach('This login is not a coach login.');
  return data as string;
}

/** Settings, one key at a time: what this phone changed goes up, what another coach changed comes down. */
async function syncSettings(sb: SupabaseClient, team: string): Promise<number> {
  const { data, error } = await sb.from('coach_records').select('data').eq('team_id', team).eq('kind', 'settings').eq('rid', 's:phone').limit(1);
  if (error) throw new Error(error.message);
  const theirs = ((data as Array<{ data: Record<string, string> | null }> | null)?.[0]?.data ?? {}) as Record<string, string>;
  let agreed: Record<string, string> = {};
  try { agreed = JSON.parse(localStorage.getItem(SENT_SETTINGS) ?? '{}') ?? {}; } catch { /* first time */ }
  const up: Record<string, string> = {};
  let changed = false;
  for (const k of settingKeys()) {
    const mine = localStorage.getItem(k);
    if (mine !== null && mine !== agreed[k] && mine !== theirs[k]) up[k] = mine;
    else if (typeof theirs[k] === 'string' && theirs[k] !== mine && (mine === null || SHARED_SETTINGS.includes(k))) { localStorage.setItem(k, theirs[k]); changed = true; }
  }
  const now = { ...theirs, ...up };
  if (Object.keys(up).length) {
    const sent = await sb.from('coach_records').upsert({ team_id: team, kind: 'settings', rid: 's:phone', data: now, deleted: false }, { onConflict: 'team_id,kind,rid' });
    if (sent.error) throw new Error(sent.error.message);
  }
  localStorage.setItem(SENT_SETTINGS, JSON.stringify(now));
  if (changed) {
    window.dispatchEvent(new Event('velo-standards'));
    if (localStorage.getItem('sync.teamKey')) window.dispatchEvent(new Event('helper-sync-on'));
  }
  return Object.keys(up).length ? 1 : 0;
}

const OVERLAP = 30_000;

let running: Promise<CloudResult> | null = null;
/**
 * One round trip: send what changed here, then bring in what changed elsewhere. Safe to run again and again.
 * The background loop and the live chart screen both call it; a call while one is running shares that one.
 */
export function syncCloud(db: LabDB, sb: SupabaseClient): Promise<CloudResult> {
  if (!running) running = syncOnce(db, sb).finally(() => { running = null; });
  return running;
}

async function syncOnce(db: LabDB, sb: SupabaseClient): Promise<CloudResult> {
  const team = await teamId(sb);
  const out: CloudResult = { sent: 0, received: 0 };

  // 1. Send. Each entry is cleared only if nothing changed it again while it was sending.
  const snapshot = readOutbox();
  const keys = Object.keys(snapshot);
  for (let i = 0; i < keys.length; i += 50) {
    const chunk = keys.slice(i, i + 50);
    const rows = [];
    for (const k of chunk) {
      const [kind, rid] = k.split('|') as [Kind, string];
      if (!KINDS.includes(kind)) continue;
      const rec = await table(db, kind).get(parseRid(rid));
      rows.push(rec ? { team_id: team, kind, rid, data: await toServer(kind, rec), deleted: false } : { team_id: team, kind, rid, data: null, deleted: true });
    }
    if (rows.length) {
      const { error } = await sb.from('coach_records').upsert(rows, { onConflict: 'team_id,kind,rid' });
      if (error) throw new Error(error.message);
    }
    const now = readOutbox();
    for (const k of chunk) if (now[k] === snapshot[k]) delete now[k];
    writeOutbox(now);
    out.sent += rows.length;
  }

  out.sent += await syncSettings(sb, team);

  // 2. Receive everything saved since the last time, oldest first. Anything still waiting to send here wins.
  type Row = { kind: string; rid: string; data: Record<string, unknown> | null; deleted: boolean; updated_at: string };
  const key = (r: Pick<Row, 'kind' | 'rid'>) => `${r.kind}|${r.rid}`;
  async function bringIn(rows: Row[]): Promise<void> {
    await db.transaction('rw', KINDS.map((k) => table(db, k)), async (tx) => {
      quiet.add(tx);
      // Read inside the transaction: a tap on this phone is either already on the list or waits its turn after this.
      const waiting = readOutbox();
      const cards = new Set<string>();
      for (const r of rows) {
        const kind = r.kind as Kind;
        if (!KINDS.includes(kind) || !shares(kind) || waiting[key(r)]) continue;
        const t = table(db, kind);
        const id = parseRid(r.rid);
        if (r.deleted || !r.data) await t.delete(id);
        else await t.put(fromServer(kind, r.data, await t.get(id)));
        if (kind === 'pitches' && typeof r.data?.sessionId === 'string') cards.add(r.data.sessionId);
        out.received++;
      }
      // Two coaches on one card: put pitch numbers back in throwing order, the same way on every phone.
      for (const card of cards) {
        for (const p of renumber(await db.pitches.where('sessionId').equals(card).toArray())) await db.pitches.update(p.id, { seq: p.seq });
      }
    });
  }

  let since = localStorage.getItem(LAST) ?? '1970-01-01T00:00:00Z';
  let recent: { at: number; rows: Record<string, string> } = { at: 0, rows: {} };
  try { recent = JSON.parse(localStorage.getItem(RECENT) ?? '') ?? recent; } catch { /* nothing yet */ }
  const remember = (rows: Row[]) => {
    for (const r of rows) recent.rows[key(r)] = r.updated_at;
    const edge = Date.parse(since) - OVERLAP;
    recent = { at: Date.now(), rows: Object.fromEntries(Object.entries(recent.rows).filter(([, at]) => Date.parse(at) >= edge)) };
    localStorage.setItem(RECENT, JSON.stringify(recent));
  };
  // Two phones saving in the same moment can land slightly out of order. For a minute after anything new,
  // look back half a minute for a change that arrived behind the last one seen.
  if (Date.now() - recent.at < 60_000) {
    const { data, error } = await sb.from('coach_records').select('kind, rid, updated_at').eq('team_id', team).gt('updated_at', new Date(Date.parse(since) - OVERLAP).toISOString()).order('updated_at').limit(500);
    if (error) throw new Error(error.message);
    const missed = ((data ?? []) as Row[]).filter((r) => r.kind !== 'settings' && Date.parse(r.updated_at) <= Date.parse(since) && r.updated_at !== since && recent.rows[key(r)] !== r.updated_at);
    for (const m of missed) {
      const got = await sb.from('coach_records').select('kind, rid, data, deleted, updated_at').eq('team_id', team).eq('kind', m.kind).eq('rid', m.rid).limit(1);
      if (got.error) throw new Error(got.error.message);
      const rows = (got.data ?? []) as Row[];
      await bringIn(rows);
      const at = recent.at;
      remember(rows);
      recent.at = at;
      localStorage.setItem(RECENT, JSON.stringify(recent));
    }
  }
  for (;;) {
    const { data, error } = await sb.from('coach_records').select('kind, rid, data, deleted, updated_at').eq('team_id', team).gt('updated_at', since).order('updated_at').limit(500);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Row[];
    if (!rows.length) break;
    await bringIn(rows);
    since = rows[rows.length - 1].updated_at;
    localStorage.setItem(LAST, since);
    remember(rows);
    if (rows.length < 500) break;
  }
  localStorage.setItem(SAVED_AT, new Date().toISOString());
  notify();
  return out;
}

/** Turns automatic saving on and queues everything already on the phone for the first save. */
export async function turnOn(db: LabDB): Promise<void> {
  localStorage.setItem(ON, '1');
  await markEverything(db);
  notify();
}

export function turnOff(): void {
  localStorage.removeItem(ON);
  notify();
}

export async function setPhotos(db: LabDB, on: boolean): Promise<void> {
  localStorage.setItem(PHOTOS, on ? '1' : '0');
  // Resend the roster so photos are added (or a new save leaves them out; copies already saved stay until then).
  const o = readOutbox();
  for (const key of await db.athletes.toCollection().primaryKeys()) o[`athletes|s:${String(key)}`] = (o[`athletes|s:${String(key)}`] ?? 0) + 1;
  writeOutbox(o);
  notify();
}

/** Restoring a phone: turn saving on without queueing anything, then pull. */
export function startRestore(): void {
  localStorage.setItem(ON, '1');
  localStorage.removeItem(LAST);
  localStorage.removeItem(RECENT);
  localStorage.removeItem(SAVED_AT);
}

/** Takes the team's records off this phone, when a coach signs out or is removed. Nothing on the server changes. */
export async function wipePhone(db: LabDB): Promise<void> {
  const all = KINDS.map((k) => table(db, k));
  await db.transaction('rw', all, async (tx) => { quiet.add(tx); for (const t of all) await t.clear(); });
  // A player's own sign-in and a helper's cards on the same phone are not the coach's to clear.
  for (const k of Object.keys(localStorage)) if (!k.startsWith('mpl-player') && !k.startsWith('helper.')) localStorage.removeItem(k);
  notify();
}
