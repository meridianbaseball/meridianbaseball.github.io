// Player app server: player logins, their own arm check-ins, focus points and bullpen summaries.
// Same Supabase project as helper sync. Row-level security decides who sees what:
// the pitching coach sees his team; a player sees only himself.
import { GAME_REMOTE } from './gameday';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import { saveTrack } from './track';
import { saveWorking } from './working';
import { saveArsenal } from './pitches';
import { isPitcher } from './positions';
import { mergeParts, sameParts } from './parts';
import type { Arsenal, Athlete, Parts, PitchRecord, PitchSession, TestDay, Track, Working } from '../types';
import { boiseDate, pool, saveCheckIn } from './bullpen';
import { best } from './testDay';
import { SYNC_PUBLIC_KEY, SYNC_URL, ensureTeamKey } from './sync';
import { gamePlanFor, type GamePlan } from './gamePlan';
import { throwLabel, type ThrowLog } from './logs';
import { dataUrlToBlob, numberFor } from './cloud';
import { SIGNED_OUT, coachMe, isOwner, setCoachMe, type CoachMe } from './me';
import { holdFrom, type Hold } from './soreness';
import type { SharedSchedule } from './schedule';

export const LOGIN_DOMAIN = 'accounts.meridian-pitching-lab.app';

export interface RemotePlayer {
  id: string;
  local_id: string;
  first_name: string;
  last_name: string;
  username: string;
  arm_permission: boolean;
  /** Who gave the parent OK and when. by 'app' = a parent typed a name in the player app; 'coach' = recorded by hand. */
  parent_ok_name?: string | null;
  parent_ok_at?: string | null;
  parent_ok_by?: 'app' | 'coach' | null;
  /** A parent's OK for pitching video. Kept apart from the first OK, which didn't mention video. */
  video_ok_name?: string | null;
  video_ok_at?: string | null;
  /** A one-way note from the coaches, shown at the top of his app. */
  coach_note?: string;
  coach_note_at?: string | null;
  /** When he last checked his name and sent his own photo (after the parent OK). */
  profile_at?: string | null;
  focus: string[];
  /** His main focus, picked by a coach. */
  track?: Track | null;
  /** The one thing he is working on, its cue and his drill. */
  working_on?: Working | null;
  /** What he throws and wants to learn. */
  arsenal?: Arsenal | null;
  /** Where he plays. Missing or empty: a pitcher. */
  positions?: string[];
  /** Hitting, fielding and mental: one thing and a cue each. */
  parts?: Parts | null;
  /** Open hold, and when a coach last recorded that he was cleared. */
  arm_hold?: Hold | null;
  trainer_program: string[];
  trainer_note: string;
  game_plan?: GamePlan | null;
  /** A coach's own profile: listed under Coaches in the coach view, not with the pitchers. */
  staff?: boolean;
  active: boolean;
}
export interface RemoteCheckin { id: string; player_id: string; day: string; arm_scale: number | null; areas: string[]; flag: '' | 'pain' | 'restriction'; created_at: string }
export interface Login { username: string; password: string; player_id?: string }

/** What a player sees about one bullpen. Counts with their denominators, never a score. */
export interface BullpenSummary {
  date: string;
  /** The card is still open: numbers can still change. */
  live: boolean;
  thrown: number;
  scored: number;
  targets: number;
  zone: number;
  reads: number;
  meanMph: number | null;
  highMph: number | null;
  effort: string;
  types: Array<{ type: string; thrown: number; scored: number; targets: number; zone: number; reads: number; highMph: number | null; /** Left out with no radar, and on bullpens sent before Jan 2027. */ meanMph?: number }>;
  motions: Array<{ motion: string; thrown: number; scored: number; targets: number; zone: number }>;
}

/** "Jane D., Dec 30 in the app", "recorded by you Dec 30", or "not yet". */
export function parentOkLine(p: Pick<RemotePlayer, 'arm_permission' | 'parent_ok_name' | 'parent_ok_at' | 'parent_ok_by'>): string {
  if (!p.arm_permission) return 'not yet';
  const day = p.parent_ok_at ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/Boise', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(p.parent_ok_at)) : '';
  if (p.parent_ok_by === 'app') return `${p.parent_ok_name ?? 'a parent'}, in the app${day ? ` ${day}` : ''}`;
  return `recorded by a coach${day ? ` ${day}` : ''}`;
}

export function usernameToEmail(name: string): string {
  return `${name.trim().toLowerCase()}@${LOGIN_DOMAIN}`;
}

// Separate sign-in storage for the coach app and the player app, so one phone can hold both.
const clients = new Map<string, SupabaseClient>();
export function client(kind: 'coach' | 'player'): SupabaseClient {
  let c = clients.get(kind);
  if (!c) {
    c = createClient(SYNC_URL, SYNC_PUBLIC_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: `mpl-${kind}` } });
    clients.set(kind, c);
  }
  return c;
}
export function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export async function callAccounts(sb: SupabaseClient | null, body: Record<string, unknown>): Promise<Login> {
  const headers: Record<string, string> = { apikey: SYNC_PUBLIC_KEY, 'Content-Type': 'application/json' };
  if (sb) {
    const { data } = await sb.auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch(`${SYNC_URL}/functions/v1/accounts`, { method: 'POST', headers, body: JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? `Server error (${res.status})`);
  return out as Login;
}

// ---------------------------------------------------------------------------
// Pitching coach's phone

const COACH_LOGIN = 'playerApp.coachLogin';

export function playerAppOn(): boolean {
  return !!localStorage.getItem(COACH_LOGIN) || !!coachMe();
}
export function coachLogin(): Login | null {
  try { return JSON.parse(localStorage.getItem(COACH_LOGIN) ?? 'null'); } catch { return null; }
}

/** Signs the coach's phone in, creating the one pitching-coach login the first time. */
export async function ensureCoach(): Promise<SupabaseClient> {
  const sb = client('coach');
  const { data, error: gone } = await sb.auth.getSession();
  if (data.session) return sb;
  let login = coachLogin();
  if (!login && coachMe()) {
    // No signal is not the same as signed out.
    if (navigator.onLine && gone?.name !== 'AuthRetryableFetchError') window.dispatchEvent(new Event(SIGNED_OUT));
    throw new Error('Sign in again.');
  }
  if (!login) {
    login = await callAccounts(null, { action: 'bootstrap_coach', team_key: await ensureTeamKey() });
    localStorage.setItem(COACH_LOGIN, JSON.stringify(login));
    window.dispatchEvent(new Event('player-app-on'));
  }
  const { error } = await sb.auth.signInWithPassword({ email: usernameToEmail(login.username), password: login.password });
  if (error) {
    if (!isOwner() && /invalid/i.test(error.message)) window.dispatchEvent(new Event(SIGNED_OUT));
    throw new Error(error.message);
  }
  return sb;
}

/** Notes on this phone which coach it belongs to. Null when the login is not one of the team's coaches. */
export async function rememberCoach(sb: SupabaseClient): Promise<CoachMe | null> {
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;
  const row = must(await sb.from('coaches').select('user_id, name, is_owner').eq('user_id', data.session.user.id).maybeSingle()) as CoachMe | null;
  if (row) setCoachMe({ user_id: row.user_id, name: row.name ?? '', is_owner: !!row.is_owner });
  return row;
}

/** Coaches who signed in to the older coach view stay signed in: their sign-in moves over once. */
export function adoptOldSignIn(): boolean {
  const old = localStorage.getItem('mpl-staff');
  if (!old || localStorage.getItem('mpl-coach')) return false;
  localStorage.setItem('mpl-coach', old);
  localStorage.removeItem('mpl-staff');
  return true;
}

/** On a second phone: sign in with the coach login shown in Settings on the first. */
export async function coachSignIn(username: string, password: string): Promise<void> {
  const sb = client('coach');
  const { error } = await sb.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (error) throw new Error('That username and password don\u2019t match.');
  localStorage.setItem(COACH_LOGIN, JSON.stringify({ username: username.trim().toLowerCase(), password }));
  window.dispatchEvent(new Event('player-app-on'));
}

export async function listPlayers(): Promise<RemotePlayer[]> {
  const sb = await ensureCoach();
  return must(await sb.from('players').select('id, local_id, first_name, last_name, username, arm_permission, parent_ok_name, parent_ok_at, parent_ok_by, video_ok_name, video_ok_at, coach_note, coach_note_at, focus, trainer_program, trainer_note, active')) as RemotePlayer[];
}

export async function giveLogin(a: Pick<Athlete, 'id' | 'firstName' | 'preferredName' | 'lastName' | 'positions' | 'staff'>): Promise<Login> {
  const sb = await ensureCoach();
  const login = await callAccounts(sb, { action: 'create_player', local_id: a.id, first_name: (a.preferredName || a.firstName).trim(), last_name: a.lastName.trim() });
  // Before he first signs in, so a position player never opens on the pitchers' day. If it fails, the next sync sends it.
  if (a.positions?.length) await sb.from('players').update({ positions: a.positions }).eq('local_id', a.id);
  // A coach is an adult, so his profile never waits on a parent.
  if (a.staff) must(await sb.from('players').update({ staff: true, arm_permission: true }).eq('local_id', a.id));
  return login;
}
export async function newPassword(playerId: string): Promise<Login> {
  return callAccounts(await ensureCoach(), { action: 'reset_password', player_id: playerId });
}
export async function removeLogin(playerId: string): Promise<void> {
  const sb = await ensureCoach();
  await (await import('./clipCloud')).removeClipsOfPlayer(sb, playerId);
  await callAccounts(sb, { action: 'delete_player', player_id: playerId });
}
/** The coaches' note to one pitcher. Empty takes it off his app. */
export async function setCoachNote(sb: SupabaseClient, playerId: string, text: string): Promise<void> {
  must(await sb.from('players').update({ coach_note: text.slice(0, 600), coach_note_at: text ? new Date().toISOString() : null }).eq('id', playerId));
}

export async function setArmPermission(playerId: string, on: boolean): Promise<void> {
  const sb = await ensureCoach();
  const stamp = on ? { parent_ok_by: 'coach', parent_ok_at: new Date().toISOString(), parent_ok_name: null } : { parent_ok_by: null, parent_ok_at: null, parent_ok_name: null };
  must(await sb.from('players').update({ arm_permission: on, ...stamp }).eq('id', playerId));
}

/** A parent's OK for video that came by text or on paper. Taking it back stops new clips; the ones there stay until a coach deletes them. */
export async function setVideoOk(playerId: string, on: boolean): Promise<void> {
  must(await (await ensureCoach()).from('players').update({ video_ok_at: on ? new Date().toISOString() : null, video_ok_name: null }).eq('id', playerId));
}

/** The athletic trainer's exercises for him, one per line. An empty list puts him back on the regular plan. */
export async function setTrainerProgram(sb: SupabaseClient, playerId: string, lines: string[], note: string): Promise<void> {
  const program = lines.map((l) => l.trim()).filter(Boolean).slice(0, 20);
  must(await sb.from('players').update({ trainer_program: program, trainer_note: program.length ? note.trim() : '' }).eq('id', playerId));
}

export function playerLink(base = window.location.href): string {
  return new URL('./plan.html', base.split('#')[0]).href;
}

export function loginMessage(name: string, login: Login, base?: string): string {
  return `${name}, here's your Meridian Baseball app.\n${playerLink(base)}\nUsername: ${login.username}\nPassword: ${login.password}\nOn iPhone, tap Share, then Add to Home Screen.`;
}

/** One pitcher's day: every card that day pooled, built from the coach's own records. */
export function summarizeDay(cards: PitchSession[], rows: PitchRecord[]): BullpenSummary {
  const s = cards[0];
  const all = pool(cards.map((c) => rows.filter((r) => r.sessionId === c.id)).filter((x) => x.length));
  const groupBy = (key: (r: PitchRecord) => string) => {
    const m = new Map<string, PitchRecord[]>();
    for (const r of rows) { const k = key(r); if (k) m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m.entries()].map(([k, v]) => [k, pool(cards.map((c) => v.filter((r) => r.sessionId === c.id)).filter((x) => x.length))] as const);
  };
  return {
    date: s.date,
    live: cards.some((c) => c.status !== 'finished'),
    thrown: all.thrown, scored: all.scored, targets: all.targets, zone: all.zone,
    reads: all.reads, meanMph: all.meanMph === null ? null : Math.round(all.meanMph * 10) / 10, highMph: all.highMph,
    effort: [...new Set(cards.map((c) => c.setup.effort).filter(Boolean))].join(', '),
    types: groupBy((r) => r.pitchType).map(([type, x]) => ({ type, thrown: x.thrown, scored: x.scored, targets: x.targets, zone: x.zone, reads: x.reads, highMph: x.highMph, ...(x.meanMph === null ? {} : { meanMph: Math.round(x.meanMph * 10) / 10 }) })),
    motions: groupBy((r) => r.start ?? '').map(([motion, x]) => ({ motion, thrown: x.thrown, scored: x.scored, targets: x.targets, zone: x.zone })),
  };
}

const SENT = 'playerApp.sent';
function sentMap(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SENT) ?? '{}'); } catch { return {}; }
}

function shiftDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface SyncResult { checkins: number; bullpens: number; focus: number; plans: number; throws: number; tests: number; profiles: number }

/** What a player sees from one test day: his best results and the ball weight. Never his height.
 * His body weight goes only to his own login, to turn his lift goals into pounds; the app never shows it or sets a goal for it. */
export interface TestSummary { day: string; ballLb: number | null; jumpIn: number | null; mbThrowSide: number | null; mbGloveSide: number | null; strideMph: number | null; sideIn?: number | null; pushFt?: number | null; chinUps?: number | null; bodyLb?: number | null }

export function testSummary(t: TestDay): TestSummary {
  // The newer tests are sent only when he has them, so older test days read the same as before.
  const extra: Partial<TestSummary> = {};
  for (const k of ['sideIn', 'pushFt', 'chinUps'] as const) { const v = best(t[k]); if (v !== null) extra[k] = v; }
  return { day: t.date, ballLb: t.ballLb, jumpIn: best(t.jumpIn), mbThrowSide: best(t.mbThrowSide), mbGloveSide: best(t.mbGloveSide), strideMph: best(t.strideMph), bodyLb: t.weightLb, ...extra };
}

/**
 * One round trip: brings players' new check-ins onto this phone (they then show in Practice like any check-in),
 * sends finished bullpens and changed focus points to the players who have logins. Safe to run again and again.
 */
export async function syncPlayers(db: LabDB): Promise<SyncResult> {
  const sb = await ensureCoach();
  const players = (must(await sb.from('players').select('id, local_id, focus, active, staff, arm_permission, profile_at, track, working_on, arsenal, positions, parts')) as Array<Pick<RemotePlayer, 'id' | 'local_id' | 'focus' | 'active' | 'staff' | 'arm_permission' | 'profile_at' | 'track' | 'working_on' | 'arsenal' | 'positions' | 'parts'>>);
  const byId = new Map(players.map((p) => [p.id, p]));
  const byLocal = new Map(players.map((p) => [p.local_id, p]));
  const today = boiseDate();
  const out: SyncResult = { checkins: 0, bullpens: 0, focus: 0, plans: 0, throws: 0, tests: 0, profiles: 0 };

  // Players' check-ins from the last three days.
  const rows = must(await sb.from('player_checkins').select('*').gte('day', shiftDays(today, -3)).order('created_at')) as RemoteCheckin[];
  for (const r of rows) {
    const p = byId.get(r.player_id);
    if (!p) continue;
    const seen = await db.checkins.where('athleteId').equals(p.local_id).filter((c) => c.remoteId === r.id).count();
    if (seen) continue;
    await saveCheckIn(db, { athleteId: p.local_id, date: r.day, armScale: r.arm_scale, areas: r.areas ?? [], flag: r.flag ?? '', note: 'From his phone', remoteId: r.id }, r.created_at);
    out.checkins++;
  }

  // Players' own throwing logs from the last 14 days, so his place in the throwing program counts throwing at home.
  // A bullpen or game he logs counts as an outing unless that day was charted here (then the chart counts).
  const logged = must(await sb.from('player_throws').select('*').gte('day', shiftDays(today, -14))) as ThrowLog[];
  for (const t of logged) {
    const p = byId.get(t.player_id);
    if (!p) continue;
    const seen = await db.otherThrows.where('athleteId').equals(p.local_id).filter((o) => o.remoteId === t.id).count();
    if (seen) continue;
    const charted = await db.pitches.where('athleteId').equals(p.local_id).filter((x) => x.date === t.day).count();
    // A game a coach counted on Gameday is already in his records.
    const counted = t.kind === 'game' && await db.otherThrows.where('athleteId').equals(p.local_id).filter((o) => o.date === t.day && !!o.remoteId?.startsWith(GAME_REMOTE)).count();
    const outing = (t.kind === 'bullpen' || t.kind === 'game') && !!t.throws && !charted && !counted;
    await db.otherThrows.put({
      id: numberFor(t.id, t.created_at), athleteId: p.local_id, date: t.day, kind: outing ? 'outing' : t.kind === 'other' ? 'other' : 'catch', count: outing ? t.throws! : (t.throws ?? 0),
      note: `From his phone: ${throwLabel(t.kind)}${t.minutes ? `, ${t.minutes} min` : ''}${t.effort ? `, ${t.effort}%` : ''}`, at: t.created_at, remoteId: t.id,
    });
    out.throws++;
  }
  // A log he removed on his phone comes off here too.
  const live = new Set(logged.map((t) => t.id));
  const gone = await db.otherThrows.where('date').aboveOrEqual(shiftDays(today, -14)).filter((o) => !!o.remoteId && !o.remoteId.startsWith(GAME_REMOTE) && !live.has(o.remoteId)).primaryKeys();
  if (gone.length) { await db.otherThrows.bulkDelete(gone); out.throws += gone.length; }

  // Bullpens from the last 60 days, one summary per pitcher per day pooled across every card (live, helper, paper),
  // open cards included, so a pitcher sees his numbers as soon as he throws.
  const sent = sentMap();
  const sessions = await db.sessions.where('date').aboveOrEqual(shiftDays(today, -60)).filter((s) => byLocal.has(s.athleteId)).toArray();
  const days = new Map<string, PitchSession[]>();
  for (const s of sessions) days.set(`${s.athleteId}|${s.date}`, [...(days.get(`${s.athleteId}|${s.date}`) ?? []), s]);
  for (const [key, list] of days) {
    const pitches = (await Promise.all(list.map((s) => db.pitches.where('sessionId').equals(s.id).toArray()))).flat();
    if (!pitches.length) continue;
    const summary = summarizeDay(list, pitches);
    const stamp = JSON.stringify(summary);
    if (sent[`d:${key}`] === stamp) continue;
    const p = byLocal.get(list[0].athleteId)!;
    must(await sb.from('player_bullpens').upsert({ id: `${p.id}:${list[0].date}`, player_id: p.id, day: list[0].date, summary, updated_at: new Date().toISOString() }));
    sent[`d:${key}`] = stamp;
    out.bullpens++;
  }

  // Test day bests and body weight (never height). Sent when they change; a test day deleted here comes off his phone.
  const tests = await db.tests.filter((t) => byLocal.has(t.athleteId)).toArray();
  const liveTests = new Set<string>();
  for (const t of tests) {
    const p = byLocal.get(t.athleteId)!;
    const sum = testSummary(t);
    if (sum.jumpIn === null && sum.mbThrowSide === null && sum.mbGloveSide === null && sum.strideMph === null && !sum.sideIn && !sum.pushFt && !sum.chinUps && !sum.bodyLb) continue;
    const id = `${p.id}:${t.date}`;
    liveTests.add(id);
    const stamp = JSON.stringify(sum);
    if (sent[`t:${id}`] === stamp) continue;
    must(await sb.from('player_tests').upsert({ id, player_id: p.id, day: t.date, results: sum, updated_at: new Date().toISOString() }));
    sent[`t:${id}`] = stamp;
    out.tests++;
  }
  for (const key of Object.keys(sent).filter((k) => k.startsWith('t:') && !liveTests.has(k.slice(2)))) {
    must(await sb.from('player_tests').delete().eq('id', key.slice(2)));
    delete sent[key];
    out.tests++;
  }

  // A player's own name check and photo, taken onto his record once per time he sends them. The coach can change both after.
  for (const p of players) {
    if (!p.profile_at || sent[`pf:${p.id}`] === p.profile_at) continue;
    const a = await db.athletes.get(p.local_id);
    if (!a) continue;
    // Another coach's phone may have taken it already, and a coach may have corrected his name since.
    if (!isOwner() && a.updatedAt && Date.parse(a.updatedAt) >= Date.parse(p.profile_at)) { sent[`pf:${p.id}`] = p.profile_at; continue; }
    const row = must(await sb.from('players').select('first_name, last_name, photo').eq('id', p.id).maybeSingle()) as { first_name: string; last_name: string; photo: string | null } | null;
    if (!row) continue;
    const photo = dataUrlToBlob(row.photo);
    await db.athletes.update(a.id, { firstName: row.first_name, lastName: row.last_name, ...(photo ? { photo } : {}), updatedAt: new Date().toISOString() });
    sent[`pf:${p.id}`] = p.profile_at;
    out.profiles++;
  }

  // Focus points typed on this phone.
  const athletes = await db.athletes.bulkGet([...byLocal.keys()]);
  for (const a of athletes) {
    if (!a) continue;
    const p = byLocal.get(a.id)!;
    if (!!a.staff !== !!p.staff) must(await sb.from('players').update({ staff: !!a.staff }).eq('id', p.id));
    // The parent OK lives on the server; this phone keeps a copy so saving to the server knows whose photo may go.
    if (!!a.parentOk !== !!p.arm_permission) await db.athletes.update(a.id, { parentOk: !!p.arm_permission });
    // Where he starts in the throwing program, once a coach has set it.
    // Another coach may have answered from the coach view: the newest answer wins, both ways.
    if (p.track?.at && p.track.at > (a.track?.at ?? '')) {
      a.track = p.track;
      await saveTrack(db, a.id, p.track);
      sent[`k:${p.id}`] = JSON.stringify(p.track);
    }
    const track = a.track ? JSON.stringify(a.track) : null;
    if (track && sent[`k:${p.id}`] !== track) {
      must(await sb.from('players').update({ track: a.track }).eq('id', p.id));
      sent[`k:${p.id}`] = track;
      out.focus++;
    }
    // What he is working on: any coach can change it from the coach view, and the newest change wins, both ways.
    const [mine, theirs] = [a.working?.at ?? '', p.working_on?.at ?? ''];
    if (theirs > mine) await saveWorking(db, a.id, p.working_on!);
    else if (mine > theirs) {
      must(await sb.from('players').update({ working_on: a.working }).eq('id', p.id));
      out.focus++;
    }
    // The pitches he throws: he picks them in his app or a coach does, and the newest change wins, both ways.
    const [ours, his] = [a.arsenal?.at ?? '', p.arsenal?.at ?? ''];
    if (his > ours) await saveArsenal(db, a.id, p.arsenal!);
    else if (ours > his) {
      must(await sb.from('players').update({ arsenal: a.arsenal }).eq('id', p.id));
      out.focus++;
    }
    // Where he plays goes up from this phone. Hitting, fielding and mental: the newest of each part wins, both ways.
    const spots = a.positions?.length ? a.positions : ['P'];
    if (JSON.stringify(spots) !== JSON.stringify(p.positions?.length ? p.positions : ['P'])) must(await sb.from('players').update({ positions: spots }).eq('id', p.id));
    if (!sameParts(a.parts, p.parts)) {
      const parts = mergeParts(a.parts, p.parts);
      if (!sameParts(parts, a.parts)) await db.athletes.where('id').equals(a.id).modify((x) => { x.parts = mergeParts(x.parts, parts); x.updatedAt = new Date().toISOString(); });
      if (!sameParts(parts, p.parts)) { must(await sb.from('players').update({ parts }).eq('id', p.id)); out.focus++; }
    }
    // An open hold, or the day he was cleared, so his plan waits or eases him back into throwing.
    const hold = holdFrom(await db.concerns.where('athleteId').equals(a.id).toArray());
    const holdStamp = JSON.stringify(hold);
    if (sent[`h:${p.id}`] !== holdStamp && (hold.open || hold.cleared || sent[`h:${p.id}`])) {
      must(await sb.from('players').update({ arm_hold: hold }).eq('id', p.id));
      sent[`h:${p.id}`] = holdStamp;
      out.plans++;
    }
    const focus = (a.focus ?? []).map((f) => f.trim()).filter(Boolean).slice(0, 2);
    if (JSON.stringify(focus) === JSON.stringify(p.focus ?? [])) continue;
    must(await sb.from('players').update({ focus }).eq('id', p.id));
    out.focus++;
  }

  // Each pitcher's rest spacing, after his check-ins above are in. Sent only when it changes.
  const depth = await db.depth.get('main');
  for (const a of athletes) {
    if (!a || !isPitcher(a)) continue;
    const p = byLocal.get(a.id)!;
    const plan = await gamePlanFor(db, a, today, depth);
    const stamp = JSON.stringify(plan);
    if (sent[`g:${p.id}`] === stamp) continue;
    must(await sb.from('players').update({ game_plan: plan }).eq('id', p.id));
    sent[`g:${p.id}`] = stamp;
    out.plans++;
  }

  localStorage.setItem(SENT, JSON.stringify(sent));
  localStorage.setItem('playerApp.lastSync', new Date().toISOString());
  return out;
}

// ---------------------------------------------------------------------------
// Player's phone

export interface Me { player: RemotePlayer }

/** The shared schedule as this login sees it: a player or a coach of the team. Null until the coach shares one. */
export async function teamSchedule(kind: 'player' | 'coach'): Promise<SharedSchedule | null> {
  const row = must(await client(kind).from('team_schedule').select('data').maybeSingle()) as { data: SharedSchedule } | null;
  return row?.data ?? null;
}

export const player = {
  async me(): Promise<RemotePlayer | null> {
    const sb = client('player');
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    const row = must(await sb.from('players').select('id, local_id, first_name, last_name, username, arm_permission, parent_ok_at, video_ok_at, staff, profile_at, coach_note, coach_note_at, focus, track, working_on, arsenal, arm_hold, trainer_program, trainer_note, game_plan, positions, parts, active').eq('user_id', data.session.user.id).maybeSingle());
    if (!row) return null;
    const r = row as RemotePlayer;
    return { ...r, focus: r.focus ?? [], trainer_program: r.trainer_program ?? [], trainer_note: r.trainer_note ?? '' };
  },
  async signIn(username: string, password: string): Promise<void> {
    const { error } = await client('player').auth.signInWithPassword({ email: usernameToEmail(username), password });
    if (error) throw new Error(/invalid/i.test(error.message) ? 'That username and password don\u2019t match.' : error.message);
  },
  async signOut(): Promise<void> {
    await client('player').auth.signOut();
  },
  /** After the parent OK: his name as he spells it and his own face photo (a small JPEG data URL), for the coaches. */
  async setProfile(firstName: string, lastName: string, photo: string | null): Promise<void> {
    const { error } = await client('player').rpc('set_my_profile', { first_name: firstName, last_name: lastName, photo });
    if (error) throw new Error(/Check your name|photo didn|OK comes first/.test(error.message) ? error.message.replace(/''/g, '\u2019') + '.' : 'That didn\u2019t save. Try again.');
  },
  /** A parent's OK, typed on his phone. Turns on his arm check-in. */
  async parentOk(parentName: string): Promise<void> {
    const { error } = await client('player').rpc('give_parent_ok', { parent_name: parentName });
    if (error) throw new Error(/full name/i.test(error.message) ? 'Type your full name.' : 'That didn\u2019t save. Try again.');
  },
  /** A parent's OK for pitching video. */
  async videoOk(parentName: string): Promise<void> {
    const { error } = await client('player').rpc('give_video_ok', { parent_name: parentName });
    if (error) throw new Error(/full name/i.test(error.message) ? 'Type your full name.' : 'That didn\u2019t save. Try again.');
  },
  async checkins(playerId: string, since: string): Promise<RemoteCheckin[]> {
    return must(await client('player').from('player_checkins').select('*').eq('player_id', playerId).gte('day', since).order('created_at')) as RemoteCheckin[];
  },
  async checkIn(c: { player_id: string; day: string; arm_scale: number | null; areas: string[]; flag: '' | 'pain' | 'restriction' }): Promise<void> {
    must(await client('player').from('player_checkins').insert(c));
  },
  async bullpens(playerId: string): Promise<BullpenSummary[]> {
    const rows = must(await client('player').from('player_bullpens').select('summary, day').eq('player_id', playerId).order('day', { ascending: false }).limit(40)) as Array<{ summary: BullpenSummary }>;
    return rows.map((r) => r.summary);
  },
  async tests(playerId: string): Promise<TestSummary[]> {
    const rows = must(await client('player').from('player_tests').select('results, day').eq('player_id', playerId).order('day')) as Array<{ results: TestSummary }>;
    return rows.map((r) => r.results);
  },
};
