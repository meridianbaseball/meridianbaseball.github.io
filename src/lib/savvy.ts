// Baseball Savvy: the team's knowledge test. A few questions a day from memory, then the whole test until he passes.
// The questions and the key live only on the server, behind logins. None of them belong in this code or its tests: the code is public.
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoredFsrs } from '../types';
import { fromStored, toStored } from './memory';
import { boiseDate } from './bullpen';
import { must } from './playerApp';
import { weekday } from './schedule';
import { shuffle } from './signs';

export interface Question { id: string; n: number; q: string; choices: string[]; answer: number | null; written: string; note: string; live: boolean; v: number }
export type QuestionDraft = Omit<Question, 'id' | 'v' | 'n'>;
export interface Answered { player_id: string; question_id: string; v: number; card: StoredFsrs | null; due: string | null; ok: boolean; at: string }
/** Finished rounds, counted by the server. best is a percent; passed_at is the first test he passed. */
export interface SavvyTotals { player_id: string; days: number; days_week: number; today: boolean; tests: number; best: number | null; passed_at: string | null; last_at: string | null; test_days: number; test_days_week: number; test_today: boolean }
/** One line of the daily list: days he took the test, never a score. */
export interface BoardRow { name: string; coach: boolean; week: number; all: number; today: boolean; me: boolean }
export interface SavvySettings { shared: boolean; pass_pct: number }

/** Questions in one day's practice. Short enough to do every day; the whole set comes around in about a week. */
export const PER_DAY = 10;
export const PASS_MARKS = [80, 90, 100];
const PAGE = 1000;
// Whole days only, like the signs: a question he got today comes back another day.
const scheduler = fsrs({ enable_fuzz: true, request_retention: 0.9, enable_short_term: false });

/** Every day but Sunday, like the signs test. */
export const testDay = (now: Date): boolean => weekday(boiseDate(now)) !== 0;
/** Test days so far this week. Today is in only once he has done it, so nobody looks behind in the morning. */
export const daysSoFar = (now: Date, doneToday: boolean): number => { const d = weekday(boiseDate(now)); return d === 0 ? 6 : d - 1 + (doneToday ? 1 : 0); };

export const letter = (i: number): string => String.fromCharCode(65 + i);
/** On the test: in use, with a right choice the app can mark. Written ones are practice only. */
export const onTest = (q: Question): boolean => q.live && q.answer !== null;
/** Fewest right answers that pass. */
export const needed = (total: number, pct: number): number => Math.ceil((total * pct) / 100);

export const last = (q: Question, rows: readonly Answered[]): Answered | null => rows.find((r) => r.question_id === q.id && r.v === q.v) ?? null;

/** Today's questions: the ones whose day has come, missed ones first, then new ones, then whatever is due soonest. */
export function todays(questions: readonly Question[], rows: readonly Answered[], now: Date, max = PER_DAY): Question[] {
  const all = shuffle(questions.filter((q) => q.live)).map((q) => ({ q, r: last(q, rows) }));
  const rank = (r: Answered | null) => (!r ? 2 : r.due && new Date(r.due) > now ? 3 : r.ok ? 1 : 0);
  return all.sort((a, b) => rank(a.r) - rank(b.r) || (rank(a.r) === 3 ? a.r!.due!.localeCompare(b.r!.due!) : 0)).slice(0, max).map((x) => x.q);
}

export function answer(q: Question, playerId: string, old: Answered | null, ok: boolean, now: Date): Answered {
  const next = scheduler.next(old?.card ? fromStored(old.card) : createEmptyCard(now), now, ok ? Rating.Good : Rating.Again).card;
  return { player_id: playerId, question_id: q.id, v: q.v, card: toStored(next), due: next.due.toISOString(), ok, at: now.toISOString() };
}

// ---------------------------------------------------------------------------
// Server

export async function loadQuestions(sb: SupabaseClient): Promise<Question[]> {
  return (must(await sb.from('savvy_questions').select('id, n, q, choices, answer, written, note, live, v').order('n')) ?? []) as Question[];
}
export async function loadSettings(sb: SupabaseClient): Promise<SavvySettings | null> {
  return must(await sb.from('savvy_settings').select('shared, pass_pct').maybeSingle()) as SavvySettings | null;
}
export async function loadAnswers(sb: SupabaseClient, playerId?: string): Promise<Answered[]> {
  // The server hands back 1,000 rows at most, and a whole team has more.
  const out: Answered[] = [];
  for (;;) {
    let q = sb.from('savvy_practice').select('player_id, question_id, v, card, due, ok, at');
    if (playerId) q = q.eq('player_id', playerId);
    const page = (must(await q.order('player_id').order('question_id').range(out.length, out.length + PAGE - 1)) ?? []) as Answered[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}
export async function loadSavvyTotals(sb: SupabaseClient, playerId?: string): Promise<SavvyTotals[]> {
  const q = sb.from('savvy_totals').select('player_id, days, days_week, today, tests, best, passed_at, last_at, test_days, test_days_week, test_today');
  return (must(await (playerId ? q.eq('player_id', playerId) : q)) ?? []) as SavvyTotals[];
}
/** Everyone, most days first. me marks a coach's own row, since his coach login isn't a player's. */
export async function loadSavvyBoard(sb: SupabaseClient, me: string): Promise<BoardRow[]> {
  return (must(await sb.rpc('savvy_board', { p_me: me })) ?? []) as BoardRow[];
}
/** A finished practice or test. Returns whether the server counts it as a pass. */
export async function saveSavvy(sb: SupabaseClient, playerId: string, test: boolean, rows: Answered[], correct: number, total: number): Promise<boolean> {
  // The round goes last, so a try that failed partway can be sent again without counting twice.
  must(await sb.from('savvy_practice').upsert(rows, { onConflict: 'player_id,question_id' }));
  const r = must(await sb.from('savvy_rounds').insert({ player_id: playerId, test, correct, total }).select('passed').single()) as { passed: boolean };
  return r.passed;
}
export async function saveSettings(sb: SupabaseClient, s: SavvySettings): Promise<void> {
  const team_id = must(await sb.rpc('coach_team')) as string;
  must(await sb.from('savvy_settings').upsert({ team_id, ...s }, { onConflict: 'team_id' }));
}
export async function saveQuestion(sb: SupabaseClient, old: Question | null, d: QuestionDraft, n: number): Promise<void> {
  const row = { ...d, q: d.q.trim(), choices: d.choices.map((c) => c.trim()), written: d.choices.length ? '' : d.written.trim(), note: d.note.trim() };
  if (!old) {
    must(await sb.from('savvy_questions').insert({ team_id: must(await sb.rpc('coach_team')) as string, n, ...row }));
    return;
  }
  const key = (x: QuestionDraft) => JSON.stringify([x.q, x.choices, x.answer, x.written]);
  must(await sb.from('savvy_questions').update({ ...row, v: old.v + (key(row) === key(old) ? 0 : 1) }).eq('id', old.id));
}
