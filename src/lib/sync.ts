// Automatic helper sync. The server holds only a player code, pitch calls and speeds for each helper card.
// Names travel only inside the helper link after the #, which browsers never send to a server.
import type { LabDB } from '../db';
import type { Athlete } from '../types';
import { isPitcher } from './positions';
import { boiseDate, playerCode } from './bullpen';
import { decodeCards, encodeCard, findByCode, liveCard, loadCards, mirrorCard, mirrorOwnCard, saveCards, toRecords, type HelperCard, type LiveCard } from './helper';

export const SYNC_URL = 'https://ritprpmqbobdtbqcoxme.supabase.co';
// Publishable key: safe in a public app. The tables are reachable only through key-checked functions.
export const SYNC_PUBLIC_KEY = 'sb_publishable_grm6h28DS2WVANTKr-prdA_eoV5RwaO';

async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SYNC_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SYNC_PUBLIC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Sync failed (${res.status})`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

// ---------------------------------------------------------------------------
// Head coach's phone

const TEAM = 'sync.teamKey';
const LAST = 'sync.lastPull';

export function teamKey(): string | null {
  return localStorage.getItem(TEAM);
}

export async function ensureTeamKey(): Promise<string> {
  const k = teamKey();
  if (k) return k;
  const created = await rpc<string>('create_team', {});
  if (!created || typeof created !== 'string') throw new Error('Could not turn on helper sync.');
  localStorage.setItem(TEAM, created);
  return created;
}

function b64url(s: string): string {
  return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string): string {
  const p = s.replace(/-/g, '+').replace(/_/g, '/');
  return decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))));
}

/** First name and last initial, the most a helper ever sees. */
export function shortName(a: Pick<Athlete, 'firstName' | 'preferredName' | 'lastName'>): string {
  const first = (a.preferredName || a.firstName).trim();
  const initial = a.lastName.trim().charAt(0);
  return initial ? `${first} ${initial}.` : first;
}

export function shortRoster(athletes: Athlete[]): Array<[string, string]> {
  return athletes
    .filter((a) => !a.archived && (a.staff || isPitcher(a)))
    .sort((x, y) => (x.preferredName || x.firstName).localeCompare(y.preferredName || y.firstName))
    .map((a) => [playerCode(a.id), shortName(a)]);
}

/** What a helper sees above the card while he charts: the one thing and its cue. Not in the link, only in the list the server keeps. */
export type HelperName = [code: string, name: string, what?: string, cue?: string];
export function helperList(athletes: Athlete[]): HelperName[] {
  const by = new Map(athletes.map((a) => [playerCode(a.id), a.working]));
  return shortRoster(athletes).map(([code, name]) => { const w = by.get(code); return w?.what ? [code, name, w.what, w.cue] : [code, name]; });
}

export function helperLink(base: string, key: string, athletes: Athlete[]): string {
  return `${base}#/helper?t=${key}&r=${b64url(JSON.stringify(shortRoster(athletes)))}`;
}

const ROSTER_SENT = 'sync.rosterSent';

/** Keeps the helpers' name list current: first name, last initial and what he is working on, with each code. Sends only when it changes. */
export async function pushRoster(db: LabDB): Promise<boolean> {
  const key = teamKey();
  if (!key) return false;
  const roster = helperList(await db.athletes.toArray());
  // A phone still bringing the roster in must not empty the helpers' list.
  if (!roster.length) return false;
  const json = JSON.stringify(roster);
  if (localStorage.getItem(ROSTER_SENT) === json) return false;
  await rpc('push_roster', { team_key: key, roster });
  localStorage.setItem(ROSTER_SENT, json);
  return true;
}

export interface PullResult {
  cards: number;
  updated: number;
  unknown: string[];
}

/** Brings every helper card from the last two days onto this phone. Safe to run again and again. */
export async function pullHelperCards(db: LabDB): Promise<PullResult> {
  const key = teamKey();
  if (!key) return { cards: 0, updated: 0, unknown: [] };
  const today = boiseDate();
  const since = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) - 2)).toISOString().slice(0, 10);
  const rows = await rpc<Array<{ id: string; card: HelperCard }>>('pull_cards', { team_key: key, since });
  const athletes = await db.athletes.toArray();
  let updated = 0;
  const unknown: string[] = [];
  for (const row of rows ?? []) {
    if (row.id.startsWith(LIVE)) continue; // a coach phone's copy for the helpers, not a helper's card
    let card: HelperCard;
    try {
      // Re-read through the same strict parser used for pasted cards.
      [card] = decodeCards(encodeCard({ ...row.card, id: row.id }));
    } catch {
      continue;
    }
    const athleteId = findByCode(card.code, athletes);
    if (!athleteId) {
      unknown.push(card.code);
      continue;
    }
    if (await mirrorCard(db, card, athleteId)) updated++;
  }
  localStorage.setItem(LAST, new Date().toISOString());
  return { cards: rows?.length ?? 0, updated, unknown };
}

/** Server card id for the copy of a pitcher's card that helpers read. */
export const LIVE = 'live:';
const LIVE_SENT = 'sync.liveSent';

/**
 * Sends today's bullpen cards to the helpers, so a helper who takes over a pitcher sees what the coaches already
 * charted and picks up at the next pitch. Player code and pitches only (type, call, mph, windup or stretch, time):
 * no name, no arm feel, no notes. Sends only cards that changed.
 */
export async function pushLive(db: LabDB): Promise<number> {
  const key = teamKey();
  if (!key) return 0;
  const today = boiseDate();
  let sent: Record<string, string> = {};
  try { sent = JSON.parse(localStorage.getItem(LIVE_SENT) ?? '{}'); } catch { sent = {}; }
  const sessions = (await db.sessions.where('date').equals(today).toArray()).filter((x) => x.id.startsWith('chart:'));
  let n = 0;
  const next: Record<string, string> = {};
  for (const s of sessions) {
    const pitches = await db.pitches.where('sessionId').equals(s.id).toArray();
    const code = playerCode(s.athleteId);
    const card = liveCard(s, pitches);
    const json = JSON.stringify(card);
    next[code] = json;
    if (sent[code] === json) continue;
    // The code goes in its own column, not in the card, so a phone that has not updated yet skips this card.
    await rpc('push_card', { team_key: key, card_id: `${LIVE}${code}:${today}`, code, card_date: today, card });
    n++;
  }
  localStorage.setItem(LIVE_SENT, JSON.stringify(next));
  return n;
}

export function lastPull(): string | null {
  return localStorage.getItem(LAST);
}

// ---------------------------------------------------------------------------
// Helper's phone

const HT = 'helper.team';
const HR = 'helper.roster';

/** Reads the team key and short roster from the helper link, once, and keeps them on this phone. */
export function readHelperLink(query: string): void {
  const p = new URLSearchParams(query);
  const t = p.get('t');
  const r = p.get('r');
  if (t && /^[0-9a-f]{48}$/.test(t)) localStorage.setItem(HT, t);
  if (r) {
    try {
      const roster = JSON.parse(unb64url(r));
      if (Array.isArray(roster)) localStorage.setItem(HR, JSON.stringify(roster.filter((x) => Array.isArray(x) && /^P-[0-9A-Z]{3}$/.test(x[0]))));
    } catch {
      // A damaged link just means typing codes by hand.
    }
  }
}

export function helperTeam(): string | null {
  return localStorage.getItem(HT);
}

export function helperRoster(): HelperName[] {
  try {
    return JSON.parse(localStorage.getItem(HR) ?? '[]');
  } catch {
    return [];
  }
}

/** On a helper's phone: fetches the current name list from the pitching coach. */
export async function pullRoster(): Promise<boolean> {
  const key = helperTeam();
  if (!key) return false;
  const r = await rpc<unknown>('pull_roster', { team_key: key });
  if (!Array.isArray(r)) return false;
  const clean = r.filter((x) => Array.isArray(x) && typeof x[1] === 'string' && /^P-[0-9A-Z]{3}$/.test(x[0]));
  if (!clean.length) return false;
  const next = JSON.stringify(clean);
  if (next === localStorage.getItem(HR)) return false;
  localStorage.setItem(HR, next);
  return true;
}

const HL = 'helper.live';

/** On a helper's phone: the pitcher cards the coaches' phones sent today, by player code. */
export function helperLive(): Record<string, LiveCard> {
  try {
    const v = JSON.parse(localStorage.getItem(HL) ?? '{}');
    return v && v.date === boiseDate() ? v.cards : {};
  } catch {
    return {};
  }
}

/** On a helper's phone: brings in today's pitcher cards. Returns true when anything changed. */
export async function pullLive(): Promise<boolean> {
  const key = helperTeam();
  if (!key) return false;
  const today = boiseDate();
  const rows = await rpc<Array<{ id: string; code: string; card: LiveCard }>>('pull_cards', { team_key: key, since: today });
  const cards: Record<string, LiveCard> = {};
  for (const r of rows ?? []) {
    if (!r.id.startsWith(LIVE) || !/^P-[0-9A-Z]{3}$/.test(r.code) || r.card?.date !== today || !Array.isArray(r.card.pitches)) continue;
    cards[r.code] = r.card;
  }
  const next = JSON.stringify({ date: today, cards });
  if (next === localStorage.getItem(HL)) return false;
  localStorage.setItem(HL, next);
  return true;
}

let pushing = false;

/** Sends every card that changed since its last successful send. Cards wait on the phone without signal. */
export async function pushPending(): Promise<number> {
  const key = helperTeam();
  if (!key || pushing) return 0;
  pushing = true;
  let sent = 0;
  try {
    for (const c of loadCards().filter((x) => x.dirty)) {
      const version = c.version ?? 0;
      const { dirty: _d, version: _v, sentAt: _s, ...payload } = c;
      try {
        await rpc('push_card', { team_key: key, card_id: c.id, code: c.code, card_date: c.date, card: payload });
      } catch {
        break; // offline or server trouble: try again later
      }
      // Only clear the flag if nothing changed while sending.
      const now = loadCards();
      saveCards(now.map((x) => (x.id === c.id && (x.version ?? 0) === version ? { ...x, dirty: false, sentAt: new Date().toISOString() } : x)));
      sent++;
    }
  } finally {
    pushing = false;
  }
  return sent;
}


// ---------------------------------------------------------------------------
// Rebuild after this phone lost its data (for example the home screen icon was deleted).
// Reads the team's name list and helper cards from the server with the team key from a helper link.
// Only adds: a pitcher already on this phone is left alone, and a bullpen already here is never replaced.

/** The team key inside a helper link (or the key on its own). */
export function teamKeyFromText(text: string): string | null {
  const m = /(?:[?&]t=)?\b([0-9a-f]{48})\b/.exec(text.trim());
  return m ? m[1] : null;
}

/** An athlete id whose player code is exactly `code`, so helper cards and future helper links still match him. */
export function idForCode(code: string): string {
  for (let n = 0; n < 5_000_000; n++) {
    const id = `restored-${n.toString(36)}`;
    if (playerCode(id) === code) return id;
  }
  throw new Error(`No id found for ${code}`);
}

/** "Avery R." into first name and last initial. */
export function splitShortName(s: string): { firstName: string; lastName: string } {
  const m = /^(.*\S)\s+([A-Za-z])\.?$/.exec(s.trim());
  return m ? { firstName: m[1], lastName: m[2].toUpperCase() } : { firstName: s.trim(), lastName: '' };
}

export interface RebuildResult { pitchersAdded: number; pitchersKept: number; bullpensAdded: number; bullpensKept: number; pitches: number; unknownCodes: number; relinked: boolean }

export async function rebuildFromServer(db: LabDB, key: string, call: <T>(fn: string, body: Record<string, unknown>) => Promise<T> = rpc): Promise<RebuildResult> {
  const out: RebuildResult = { pitchersAdded: 0, pitchersKept: 0, bullpensAdded: 0, bullpensKept: 0, pitches: 0, unknownCodes: 0, relinked: false };
  let roster: unknown;
  let rows: Array<{ id: string; card: HelperCard }>;
  try {
    roster = await call<unknown>('pull_roster', { team_key: key });
    rows = await call<Array<{ id: string; card: HelperCard }>>('pull_cards', { team_key: key, since: '2020-01-01' });
  } catch {
    throw new Error('That link didn\u2019t match a team, or there is no connection. Check the link and try again.');
  }
  if (!Array.isArray(roster) && !rows?.length) throw new Error('Nothing found for that link. Check that it is the helper link you sent.');
  const now = new Date().toISOString();
  const existing = await db.athletes.toArray();
  for (const entry of Array.isArray(roster) ? roster : []) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || typeof entry[1] !== 'string' || !/^P-[0-9A-Z]{3}$/.test(entry[0])) continue;
    if (findByCode(entry[0], existing)) { out.pitchersKept++; continue; }
    const id = idForCode(entry[0]);
    const { firstName, lastName } = splitShortName(entry[1]);
    const a: Athlete = {
      id, firstName, lastName, preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: '', positions: ['P'],
      photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: false, archived: false, createdAt: now, updatedAt: now,
    };
    await db.athletes.add(a);
    existing.push(a);
    out.pitchersAdded++;
  }
  const unknown = new Set<string>();
  for (const row of rows ?? []) {
    let card: HelperCard;
    try {
      [card] = decodeCards(encodeCard({ ...row.card, id: row.id }));
    } catch {
      continue;
    }
    const athleteId = findByCode(card.code, existing);
    if (!athleteId) { unknown.add(card.code); continue; }
    const { session } = toRecords(card, athleteId);
    if (await db.sessions.get(session.id)) { out.bullpensKept++; continue; }
    // Rebuilt bullpens keep their own card, as they were first saved.
    await mirrorOwnCard(db, card, athleteId);
    out.bullpensAdded++;
    out.pitches += card.pitches.length;
  }
  out.unknownCodes = unknown.size;
  if (!teamKey()) { localStorage.setItem(TEAM, key); out.relinked = true; }
  return out;
}
