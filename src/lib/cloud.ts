// Saves the coach phone's records to the server by itself, so a new phone (or a deleted home screen icon) only
// needs the coach login to get everything back. The phone stays the working copy: it works offline, keeps a list
// of what changed, and sends it when it can. Coaches of the same team only; players never read these rows.
// Photos and name recordings are saved too (RJ, Dec 29), already shrunk to 512 px on capture; they can be switched off.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Table } from 'dexie';
import type { LabDB } from '../db';
import type { Athlete } from '../types';

/** Every table on the phone that is saved, by its name on the server. */
export const KINDS = ['athletes', 'memory', 'reviews', 'confusions', 'retention', 'intakes', 'health', 'plans', 'checkins', 'concerns', 'sessions', 'pitches', 'otherThrows', 'depth', 'tests', 'schedule', 'away', 'armTests'] as const;
export type Kind = (typeof KINDS)[number];
/** Settings kept outside the database that travel too. The team key keeps helper sync on the same team. */
export const SETTING_KEYS = ['velo-standards', 'practice.settings', 'roster-order', 'depth-view', 'testDay.ballLb', 'schedule.settings', 'sync.teamKey'];

const ON = 'cloud.on';
const PHOTOS = 'cloud.photos';
const OUTBOX = 'cloud.outbox';
const LAST = 'cloud.lastPull';
const SENT_SETTINGS = 'cloud.sentSettings';
const SAVED_AT = 'cloud.savedAt';

export const cloudOn = () => localStorage.getItem(ON) === '1';
export const photosOn = () => localStorage.getItem(PHOTOS) !== '0';
export const lastSaved = () => localStorage.getItem(SAVED_AT);

type Outbox = Record<string, number>; // "kind|id" -> change counter
const readOutbox = (): Outbox => { try { return JSON.parse(localStorage.getItem(OUTBOX) ?? '{}'); } catch { return {}; } };
const writeOutbox = (o: Outbox) => localStorage.setItem(OUTBOX, JSON.stringify(o));
export const pendingCount = () => Object.keys(readOutbox()).length;

let applying = false;
let listeners: Array<() => void> = [];
export function onCloudChange(fn: () => void): () => void { listeners.push(fn); return () => { listeners = listeners.filter((x) => x !== fn); }; }
const notify = () => listeners.forEach((fn) => fn());

function mark(kind: Kind, id: unknown) {
  if (applying || !cloudOn() || id === undefined || id === null) return;
  const o = readOutbox();
  const k = `${kind}|${typeof id === 'number' ? `n:${id}` : `s:${String(id)}`}`;
  o[k] = (o[k] ?? 0) + 1;
  writeOutbox(o);
  notify();
}

/** Watches every saved table; each add, change or delete goes on the outbox. Call once per database. */
export function watch(db: LabDB): void {
  for (const kind of KINDS) {
    const t = (db as unknown as Record<Kind, Table<unknown, unknown>>)[kind];
    t.hook('creating', function (primKey) { this.onsuccess = (key) => mark(kind, key ?? primKey); });
    t.hook('updating', (_mods, primKey) => { mark(kind, primKey); });
    t.hook('deleting', (primKey) => { mark(kind, primKey); });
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
  for (const kind of KINDS) {
    for (const key of await table(db, kind).toCollection().primaryKeys()) {
      const k = `${kind}|${typeof key === 'number' ? `n:${key}` : `s:${String(key)}`}`;
      o[k] = (o[k] ?? 0) + 1;
    }
  }
  writeOutbox(o);
  localStorage.removeItem(SENT_SETTINGS);
}

async function teamId(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb.rpc('coach_team');
  if (error || !data) throw new Error('This login is not a coach login.');
  return data as string;
}

/** One round trip: send what changed here, then bring in what changed elsewhere. Safe to run again and again. */
export async function syncCloud(db: LabDB, sb: SupabaseClient): Promise<CloudResult> {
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

  // Settings: sent when they change.
  const settings: Record<string, string> = {};
  for (const k of SETTING_KEYS) { const v = localStorage.getItem(k); if (v !== null) settings[k] = v; }
  const stamp = JSON.stringify(settings);
  if (stamp !== localStorage.getItem(SENT_SETTINGS) && Object.keys(settings).length) {
    const { error } = await sb.from('coach_records').upsert({ team_id: team, kind: 'settings', rid: 's:phone', data: settings, deleted: false }, { onConflict: 'team_id,kind,rid' });
    if (error) throw new Error(error.message);
    localStorage.setItem(SENT_SETTINGS, stamp);
    out.sent++;
  }

  // 2. Receive everything saved since the last time, oldest first. Anything still waiting to send here wins.
  let since = localStorage.getItem(LAST) ?? '1970-01-01T00:00:00Z';
  for (;;) {
    const { data, error } = await sb.from('coach_records').select('kind, rid, data, deleted, updated_at').eq('team_id', team).gt('updated_at', since).order('updated_at').limit(500);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<{ kind: string; rid: string; data: Record<string, unknown> | null; deleted: boolean; updated_at: string }>;
    if (!rows.length) break;
    const waiting = readOutbox();
    applying = true;
    try {
      await db.transaction('rw', KINDS.map((k) => table(db, k)), async () => {
        for (const r of rows) {
          if (r.kind === 'settings') continue;
          const kind = r.kind as Kind;
          if (!KINDS.includes(kind) || waiting[`${kind}|${r.rid}`]) continue;
          const t = table(db, kind);
          const id = parseRid(r.rid);
          if (r.deleted || !r.data) await t.delete(id);
          else await t.put(fromServer(kind, r.data, await t.get(id)));
          out.received++;
        }
      });
    } finally {
      applying = false;
    }
    for (const r of rows) {
      if (r.kind !== 'settings' || !r.data) continue;
      for (const [k, v] of Object.entries(r.data)) if (SETTING_KEYS.includes(k) && typeof v === 'string' && !localStorage.getItem(k)) localStorage.setItem(k, v);
      window.dispatchEvent(new Event('velo-standards'));
    }
    since = rows[rows.length - 1].updated_at;
    localStorage.setItem(LAST, since);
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
}
