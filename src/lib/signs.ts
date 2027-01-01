// Team signs: what a coach saves, what a player practices, and which ones come up next. The signs live only on the server, behind
// logins. Nothing here is kept on the phone, and no real sign belongs in this code, its tests or its examples: the code is public.
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoredFsrs } from '../types';
import { fromStored, toStored } from './memory';
import { must } from './playerApp';
import { boiseDate } from './bullpen';
import { weekday } from './schedule';

export type MediaKind = 'video' | 'image';
export interface Media { path: string; kind: MediaKind }
export interface Sign { id: string; meaning: string; look: string; aid: string; media: Media[]; v: number; shared: boolean; created_at: string }
export interface Practice { player_id: string; sign_id: string; v: number; card: StoredFsrs | null; due: string | null; test_ok: boolean | null; tested_at: string | null; /** Days he got it right on a test since his last miss, and the first of them. */ right_days: number; right_from: string | null }
/** A coach ran the signs live with him. */
export interface LiveCheck { id: number; player_id: string; passed: boolean; at: string }
/** Finished rounds, counted by the server. practices, days and last_practice leave tests out. */
export interface Totals { player_id: string; practices: number; practices_week: number; days: number; days_week: number; tests: number; last_practice: string | null; /** Days he finished the test, Monday to Saturday. The week starts Monday. */ test_days: number; test_days_week: number; test_today: boolean }
/** What teammates see of each other: the team's score, and the days each took the test. Never anyone's own score. */
export interface Board { right: number | null; answers: number | null; players: Array<{ name: string; week: number; all: number; today: boolean; me: boolean; coach?: boolean }> }
export interface SignDraft { meaning: string; look: string; aid: string; keep: Media[]; add: Array<{ kind: MediaKind; blob: Blob }> }

export const MAX_MEDIA = 3;
export const MAX_BYTES = 25 * 1024 * 1024;
const BUCKET = 'signs';
const LINK_SECONDS = 3600;
const PAGE = 1000;

// Whole days only: a sign he got today comes back another day, not in ten minutes.
const scheduler = fsrs({ enable_fuzz: true, request_retention: 0.92, enable_short_term: false });

/** His record for a sign, unless the sign has changed since. */
export const current = (s: Sign, rows: readonly Practice[]): Practice | null => rows.find((p) => p.sign_id === s.id && p.v === s.v) ?? null;

/** Ready to practice: never done, changed since, or its day has come. */
export function dueSigns(signs: readonly Sign[], rows: readonly Practice[], now: Date): Sign[] {
  return signs.filter((s) => { const p = current(s, rows); return !p?.due || new Date(p.due) <= now; });
}

/** After an answer. A miss comes back soonest; each time he gets it, the wait grows. */
export function answered(s: Sign, playerId: string, old: Practice | null, ok: boolean, test: boolean, now: Date): Practice {
  const next = scheduler.next(old?.card ? fromStored(old.card) : createEmptyCard(now), now, ok ? Rating.Good : Rating.Again).card;
  const row = { player_id: playerId, sign_id: s.id, v: s.v, card: toStored(next), due: next.due.toISOString() };
  const [days, from] = [old?.right_days ?? 0, old?.right_from ?? null];
  // Practice is self-marked, so a miss there costs him nothing and he can be honest.
  if (!test) return { ...row, test_ok: old?.test_ok ?? null, tested_at: old?.tested_at ?? null, right_days: days, right_from: from };
  const at = now.toISOString();
  if (!ok) return { ...row, test_ok: false, tested_at: at, right_days: 0, right_from: null };
  const sameDay = days > 0 && !!old?.tested_at && boiseDate(new Date(old.tested_at)) === boiseDate(now);
  return { ...row, test_ok: true, tested_at: at, right_days: sameDay ? days : days + 1, right_from: from ?? at };
}

/** Sunday is off. */
export const isTestDay = (now: Date): boolean => weekday(boiseDate(now)) !== 0;
/** Test days so far this week, Monday to Saturday. Today is in only once he has done it, so nobody looks behind in the morning. */
export function daysSoFar(now: Date, doneToday: boolean): number {
  const d = weekday(boiseDate(now));
  return d === 0 ? 6 : d - 1 + (doneToday ? 1 : 0);
}
/** Today's test covers every sign. */
export const testedToday = (signs: readonly Sign[], rows: readonly Practice[], now: Date): boolean =>
  signs.length > 0 && signs.every((s) => { const at = current(s, rows)?.tested_at; return !!at && boiseDate(new Date(at)) === boiseDate(now); });

export const KNOW_DAYS = 3;
export const KNOW_SPAN = 7;
/** He knows it: right on tests on 3 different days, at least a week from first to last, no miss since. Starting numbers, not from a study. */
export function knows(p: Practice | null): boolean {
  if (!p?.test_ok || !p.tested_at || !p.right_from || p.right_days < KNOW_DAYS) return false;
  const day = (iso: string) => Date.parse(boiseDate(new Date(iso)));
  return (day(p.tested_at) - day(p.right_from)) / 86_400_000 >= KNOW_SPAN;
}
export const knownSigns = (signs: readonly Sign[], rows: readonly Practice[]): Sign[] => signs.filter((s) => knows(current(s, rows)));

export function shuffle<T>(list: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The right meaning and up to three others from the team's own signs, no meaning twice. */
export function choicesFor(s: Sign, all: readonly Sign[], rand: () => number = Math.random): string[] {
  const others: string[] = [];
  for (const x of shuffle(all, rand)) if (!same(x.meaning, s.meaning) && !others.some((m) => same(m, x.meaning))) others.push(x.meaning);
  return shuffle([s.meaning, ...others.slice(0, 3)], rand);
}
/** A test needs at least two different answers. */
export const canTest = (signs: readonly Sign[]): boolean => signs.some((s) => !same(s.meaning, signs[0].meaning));

/** One player's last answers on the signs as they are now. */
export function score(signs: readonly Sign[], rows: readonly Practice[]): { right: number; tested: number; missed: Sign[]; day: string | null } {
  const mine = signs.map((s) => ({ s, p: current(s, rows) })).filter((x) => x.p?.tested_at);
  return { right: mine.filter((x) => x.p!.test_ok).length, tested: mine.length, missed: mine.filter((x) => !x.p!.test_ok).map((x) => x.s), day: mine.map((x) => x.p!.tested_at!).sort().at(-1) ?? null };
}

/** The whole team's last test answers together. Only signs a player has been tested on count. */
export function teamScore(signs: readonly Sign[], rows: readonly Practice[], ids: readonly string[]): { right: number; answers: number; tested: number; perfect: number } {
  const all = ids.map((id) => score(signs, rows.filter((r) => r.player_id === id)));
  const sum = (f: (x: ReturnType<typeof score>) => number) => all.reduce((n, x) => n + f(x), 0);
  return { right: sum((x) => x.right), answers: sum((x) => x.tested), tested: sum((x) => (x.tested ? 1 : 0)), perfect: sum((x) => (signs.length > 0 && x.right === signs.length ? 1 : 0)) };
}

// ---------------------------------------------------------------------------
// Server

export async function loadSigns(sb: SupabaseClient): Promise<Sign[]> {
  return (must(await sb.from('team_signs').select('id, meaning, look, aid, media, v, shared, created_at').order('created_at')) ?? []) as Sign[];
}
export async function loadPractice(sb: SupabaseClient, playerId?: string): Promise<Practice[]> {
  // The server hands back 1,000 rows at most, and a whole team can have more.
  const out: Practice[] = [];
  for (;;) {
    let q = sb.from('sign_practice').select('player_id, sign_id, v, card, due, test_ok, tested_at, right_days, right_from');
    if (playerId) q = q.eq('player_id', playerId);
    const page = (must(await q.order('player_id').order('sign_id').range(out.length, out.length + PAGE - 1)) ?? []) as Practice[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}
/** Live checks, newest first. */
export async function loadChecks(sb: SupabaseClient, playerId?: string): Promise<LiveCheck[]> {
  const q = sb.from('sign_checks').select('id, player_id, passed, at').order('at', { ascending: false });
  return (must(await (playerId ? q.eq('player_id', playerId) : q)) ?? []) as LiveCheck[];
}
export async function saveCheck(sb: SupabaseClient, playerId: string, passed: boolean): Promise<void> {
  must(await sb.from('sign_checks').insert({ player_id: playerId, passed }));
}
export async function undoCheck(sb: SupabaseClient, id: number): Promise<void> {
  must(await sb.from('sign_checks').delete().eq('id', id));
}
/** A round he finished: every sign in it answered. Stopping partway doesn't count. */
export async function saveRound(sb: SupabaseClient, playerId: string, test: boolean, correct: number, total: number): Promise<void> {
  must(await sb.from('sign_rounds').insert({ player_id: playerId, test, correct, total }));
}
export async function loadTotals(sb: SupabaseClient, playerId?: string): Promise<Totals[]> {
  const q = sb.from('sign_round_totals').select('player_id, practices, practices_week, days, days_week, tests, last_practice, test_days, test_days_week, test_today');
  return (must(await (playerId ? q.eq('player_id', playerId) : q)) ?? []) as Totals[];
}
export async function savePractice(sb: SupabaseClient, p: Practice): Promise<void> {
  must(await sb.from('sign_practice').upsert({ ...p, updated_at: new Date().toISOString() }, { onConflict: 'player_id,sign_id' }));
}
export async function loadBoard(sb: SupabaseClient): Promise<Board | null> {
  return must(await sb.rpc('sign_board')) as Board | null;
}
/** Links to the private files that stop working after an hour. */
export async function linksFor(sb: SupabaseClient, signs: readonly Sign[]): Promise<Record<string, string>> {
  const paths = signs.flatMap((s) => s.media.map((m) => m.path));
  if (!paths.length) return {};
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

/** Files go up first, then the sign, so a sign never points at a file that isn't there. */
export async function saveSign(sb: SupabaseClient, old: Sign | null, d: SignDraft, shared: boolean): Promise<void> {
  const team = must(await sb.rpc('coach_team')) as string;
  const store = sb.storage.from(BUCKET);
  const added: Media[] = [];
  try {
    for (const f of d.add) {
      const type = f.kind === 'image' ? 'image/jpeg' : f.blob.type === 'video/quicktime' ? 'video/quicktime' : 'video/mp4';
      const path = `${team}/${crypto.randomUUID()}.${f.kind === 'image' ? 'jpg' : type === 'video/quicktime' ? 'mov' : 'mp4'}`;
      const { error } = await store.upload(path, f.blob, { contentType: type });
      if (error) throw new Error('That file didn\u2019t upload. Check your connection and try again.');
      added.push({ path, kind: f.kind });
    }
    const row = { meaning: d.meaning.trim(), look: d.look.trim(), aid: d.aid.trim(), media: [...d.keep, ...added] };
    // A new memory aid alone doesn't reset anyone's practice.
    const changed = !!old && (row.meaning !== old.meaning || row.look !== old.look || JSON.stringify(row.media) !== JSON.stringify(old.media));
    if (old) must(await sb.from('team_signs').update({ ...row, v: old.v + (changed ? 1 : 0) }).eq('id', old.id));
    else must(await sb.from('team_signs').insert({ team_id: team, ...row, shared }));
  } catch (e) {
    if (added.length) await store.remove(added.map((m) => m.path)).catch(() => undefined);
    throw e;
  }
  const gone = (old?.media ?? []).filter((m) => !d.keep.some((k) => k.path === m.path)).map((m) => m.path);
  if (gone.length) await store.remove(gone).catch(() => undefined);
}
export async function deleteSign(sb: SupabaseClient, s: Sign): Promise<void> {
  must(await sb.from('team_signs').delete().eq('id', s.id));
  if (s.media.length) await sb.storage.from(BUCKET).remove(s.media.map((m) => m.path)).catch(() => undefined);
}
/** Shows every sign to the team's players, or hides them all. */
export async function setShared(sb: SupabaseClient, shared: boolean): Promise<void> {
  const team = must(await sb.rpc('coach_team')) as string;
  must(await sb.from('team_signs').update({ shared }).eq('team_id', team));
}
