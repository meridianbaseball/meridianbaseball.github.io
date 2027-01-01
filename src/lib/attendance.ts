// Who came. Official practices have a count out of a count. Sessions before the season are voluntary (IDHSAA 17-2: "Students cannot be
// required to attend out-of-season practices"), so those only say who came, never who didn't, and only coaches see them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from './playerApp';
import { isPitcher } from './positions';
import { FIRST_PRACTICE, whoOf, type SchedEvent, type SharedSchedule } from './schedule';

export type Status = 'here' | 'excused' | 'out';
export interface Mark { player_id: string; event_id: string; day: string; kind: 'open' | 'lesson' | 'practice'; status: Status; by_coach: boolean }
export interface Mate { id: string; local_id: string; first_name: string; last_name: string; positions?: string[] | null }
export interface CameRow { name: string; came: number; of: number; me: boolean }

const PAGE = 1000;
export const official = (e: { kind: string; date: string }): boolean => e.kind === 'practice' && e.date >= FIRST_PRACTICE;
const isSession = (kind: string): kind is Mark['kind'] => kind === 'practice' || kind === 'open' || kind === 'lesson';

/** Sessions a coach can take roll for: today's and earlier, newest first. */
export const sessions = (events: readonly SchedEvent[], today: string): SchedEvent[] =>
  events.filter((e) => isSession(e.kind) && e.date <= today).sort((a, b) => b.date.localeCompare(a.date) || a.start.localeCompare(b.start));

/** Who a session is for. `ids` is the schedule's own list of picked names and roster ids. */
export function expected(e: SchedEvent, people: readonly Mate[], ids: Record<string, string> = {}): Mate[] {
  const who = whoOf(e);
  if (who === 'team' || e.kind === 'open') return [...people];
  if (who === 'pitchers') return people.filter((p) => isPitcher(p));
  const picked = new Set((e.players ?? []).map((n) => ids[n]));
  return people.filter((p) => picked.has(p.local_id));
}

/** Best attendance first. Excused days are left out of both numbers. */
export function tally(people: readonly Mate[], marks: readonly Mark[], team: boolean): Array<{ p: Mate; came: number; of: number }> {
  const rows = people.map((p) => {
    const mine = marks.filter((m) => m.player_id === p.id && official({ kind: m.kind, date: m.day }) === team);
    return { p, came: mine.filter((m) => m.status === 'here').length, of: mine.filter((m) => m.status !== 'excused').length };
  });
  const rate = (r: { came: number; of: number }) => (r.of ? r.came / r.of : -1);
  return rows.sort((a, b) => (team ? rate(b) - rate(a) : 0) || b.came - a.came || a.p.first_name.localeCompare(b.p.first_name));
}

export async function loadMarks(sb: SupabaseClient): Promise<Mark[]> {
  const out: Mark[] = [];
  for (;;) {
    const page = (must(await sb.from('attendance').select('player_id, event_id, day, kind, status, by_coach').order('player_id').order('event_id').range(out.length, out.length + PAGE - 1)) ?? []) as Mark[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}
export async function saveMarks(sb: SupabaseClient, rows: Mark[]): Promise<void> {
  if (rows.length) must(await sb.from('attendance').upsert(rows, { onConflict: 'player_id,event_id' }));
}
export async function clearMark(sb: SupabaseClient, playerId: string, eventId: string): Promise<void> {
  must(await sb.from('attendance').delete().eq('player_id', playerId).eq('event_id', eventId));
}

/** Today's sessions on his own copy of the schedule. */
export const mySessions = (s: SharedSchedule | null, today: string) => (s?.events ?? []).filter((e) => e.date === today && isSession(e.kind) && (e.kind !== 'lesson' || e.mine));
export async function myMarks(sb: SupabaseClient, playerId: string, day: string): Promise<string[]> {
  return ((must(await sb.from('attendance').select('event_id').eq('player_id', playerId).eq('day', day)) ?? []) as Array<{ event_id: string }>).map((x) => x.event_id);
}
export async function checkMeIn(sb: SupabaseClient, playerId: string, e: { id: string; date: string; kind: string }): Promise<void> {
  must(await sb.from('attendance').insert({ player_id: playerId, event_id: e.id, day: e.date, kind: e.kind, status: 'here' }));
}
export async function loadCame(sb: SupabaseClient): Promise<CameRow[]> {
  return (must(await sb.rpc('attendance_board')) ?? []) as CameRow[];
}
