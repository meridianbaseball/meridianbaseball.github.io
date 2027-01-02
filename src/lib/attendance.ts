// Who came. Official practices have a count out of a count. Sessions before the season are voluntary (IDHSAA 17-2: "Students cannot be
// required to attend out-of-season practices"), so those only say who came, never who didn't, and only coaches see them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { boiseDate } from './bullpen';
import { must } from './playerApp';
import { isPitcher, playsField } from './positions';
import { GRADES, gradeFromGradYear } from './grade';
import { FIRST_PRACTICE, clock, isGroup, kindFor, minutesOf, whoOf, type SchedEvent, type SchedLevel, type SharedSchedule } from './schedule';
import type { Athlete, PitchSession } from '../types';

export type Status = 'here' | 'excused' | 'out';
/** who: his roster id, so a player counts the same with or without a login. */
export interface Mark { who: string; event_id: string; day: string; kind: 'open' | 'lesson' | 'practice'; status: Status; by_coach: boolean }
export type Mate = Pick<Athlete, 'id' | 'firstName' | 'lastName' | 'preferredName' | 'level' | 'positions'> & { gradYear?: number | null };
export interface CameRow { name: string; came: number; of: number; me: boolean }

const PAGE = 1000;
export const official = (e: { kind: string; date: string }): boolean => e.kind === 'practice' && e.date >= FIRST_PRACTICE;
const isSession = (kind: string): kind is Mark['kind'] => kind === 'practice' || kind === 'open' || kind === 'lesson';

type Slot = Pick<SchedEvent, 'id' | 'date' | 'kind' | 'who' | 'start' | 'end' | 'level'>;
const overlap = (a: Slot, b: Slot) => !a.start || !b.start || !a.end || !b.end || (a.start < b.end && b.start < a.end);
/** A group inside a team practice is part of that practice, so it has no roll of its own and nobody is counted twice. */
const insidePractice = (e: Slot, all: readonly Slot[]) => official(e) && isGroup(e) && all.some((p) => p.date === e.date && p.kind === 'practice' && whoOf(p) === 'team' && (p.level === 'All' || overlap(e, p)));

/** Sessions a coach can take roll for: today's and earlier, newest first. */
export const sessions = (events: readonly SchedEvent[], today: string): SchedEvent[] =>
  events.filter((e) => isSession(e.kind) && e.date <= today && !insidePractice(e, events)).sort((a, b) => b.date.localeCompare(a.date) || a.start.localeCompare(b.start));

/** Roll on a day with nothing planned. One id per day and team, so two coaches tapping at once share one roll. */
export function rollToday(today: string, level: SchedLevel = 'All'): SchedEvent {
  const kind = kindFor('team', 0, today);
  return { id: `roll-${today}-${level}`, date: today, start: '', end: '', kind, title: kind === 'practice' ? 'Team practice' : 'Open workout', place: '', level, plan: '', coachNote: '', groupMin: 0, who: 'team', built: false, updatedAt: new Date().toISOString() };
}

const EARLY = 30;
/** The session to open on: today's latest one that has started or is about to, else today's first, else the last one held. `list` is from sessions(). */
export function sessionNow(list: readonly SchedEvent[], today: string, time: string): SchedEvent | undefined {
  const t = minutesOf(time) ?? 0;
  const day = list.filter((e) => e.date === today);
  return day.filter((e) => (minutesOf(e.start) ?? 0) - EARLY <= t).at(-1) ?? day[0] ?? list[0];
}

/** Who a session is for. `ids` is the schedule's own list of picked names and roster ids. */
export function expected(e: SchedEvent, people: readonly Mate[], ids: Record<string, string> = {}): Mate[] {
  const who = whoOf(e);
  if (e.kind === 'open') return [...people];
  if (who === 'picked') { const picked = new Set((e.players ?? []).map((n) => ids[n])); return people.filter((p) => picked.has(p.id)); }
  return people.filter((p) => (e.level === 'All' || p.level === e.level) && (who === 'team' || isPitcher(p)));
}

/** Best attendance first. Excused days are left out of both numbers. */
export function tally(people: readonly Mate[], marks: readonly Mark[], team: boolean): Array<{ p: Mate; came: number; of: number }> {
  const rows = people.map((p) => {
    const mine = marks.filter((m) => m.who === p.id && official({ kind: m.kind, date: m.day }) === team);
    return { p, came: mine.filter((m) => m.status === 'here').length, of: mine.filter((m) => m.status !== 'excused').length };
  });
  const rate = (r: { came: number; of: number }) => (r.of ? r.came / r.of : -1);
  return rows.sort((a, b) => (team ? rate(b) - rate(a) : 0) || b.came - a.came || a.p.firstName.localeCompare(b.p.firstName));
}

export type By = 'team' | 'grade' | 'side';
/** Players sorted into teams, grades, or pitchers and position players. A two-way player is in both of the last two. Empty groups are left out. */
export function groupsBy(people: readonly Mate[], by: By): Array<{ name: string; people: Mate[] }> {
  const grade = (p: Mate) => gradeFromGradYear(p.gradYear ?? null);
  const known = new Set<number>(GRADES.map(([n]) => n));
  const all: Array<[string, (p: Mate) => boolean]> = by === 'team' ? [...(['Varsity', 'JV', 'Freshman'] as const).map((t): [string, (p: Mate) => boolean] => [t, (p) => p.level === t]), ['No team yet', (p) => !p.level]]
    : by === 'grade' ? [...GRADES.map(([n, label]): [string, (p: Mate) => boolean] => [label, (p) => grade(p) === n]), ['No grade set', (p) => !known.has(grade(p) ?? -1)]]
    : [['Pitchers', isPitcher], ['Position players', playsField]];
  return all.map(([name, is]) => ({ name, people: people.filter(is) })).filter((g) => g.people.length);
}

/** One day's count. `of` is everyone marked here or out, and stays 0 for a voluntary session, which has no absences. */
export interface Day { id: string; day: string; came: number; of: number }
/** Sessions somebody came to, newest first, counting only `people`. Two-player lessons are left out of voluntary days: only two could come.
 *  A session meant for other players is left out too, unless one of these came anyway. */
export function dayCounts(people: readonly Mate[], marks: readonly Mark[], team: boolean, events: readonly SchedEvent[] = [], ids: Record<string, string> = {}): Day[] {
  const mine = new Set(people.map((p) => p.id));
  const out = new Map<string, Day>();
  const held = new Set(marks.filter((m) => m.status === 'here').map((m) => m.event_id));
  for (const m of marks) {
    if (!held.has(m.event_id) || m.kind === 'lesson' || official({ kind: m.kind, date: m.day }) !== team) continue;
    const d = out.get(m.event_id) ?? { id: m.event_id, day: m.day, came: 0, of: 0 };
    out.set(m.event_id, d);
    if (!mine.has(m.who)) continue;
    if (m.status === 'here') d.came++;
    if (team && m.status !== 'excused') d.of++;
  }
  const forThem = (d: Day) => { if (d.came || d.of) return true; if (team) return false; const e = events.find((x) => x.id === d.id); return !e || expected(e, people, ids).length > 0; };
  return [...out.values()].filter(forThem).sort((a, b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id));
}
/** One group in a line. Voluntary: how many usually come. Team practices: days made out of days that counted. */
export function groupLine(size: number, days: readonly Day[], team: boolean): string {
  if (!days.length) return 'None yet';
  const came = days.reduce((n, d) => n + d.came, 0);
  if (!team) { const avg = Math.round((came / days.length) * 10) / 10; return `${avg} of ${size} a day`; }
  const of = days.reduce((n, d) => n + d.of, 0);
  return of ? `${Math.round((came / of) * 100)}% (${came} of ${of})` : 'None yet';
}

export const markFor = (e: SchedEvent, who: string, status: Status): Mark => ({ who, event_id: e.id, day: e.date, kind: e.kind as Mark['kind'], status, by_coach: true });

export const boiseTime = (d: Date = new Date()): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Boise', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

/** Did a coach chart him at this session? Anything a coach put in for him that day is proof he was there, so nobody has to mark it again.
 *  With more than one session that day, only something entered during one of them counts for it. */
export interface Seen { who: string; day: string; /** When it was entered live, "HH:MM" in Boise. Empty when only the day is known. */ time: string }
export function seenAt(e: SchedEvent, who: string, seen: readonly Seen[], list: readonly SchedEvent[]): boolean {
  const his = seen.filter((s) => s.who === who && s.day === e.date);
  if (!his.length) return false;
  if (list.filter((x) => x.date === e.date).length === 1) return true;
  const from = minutesOf(e.start), to = minutesOf(e.end);
  return from !== null && to !== null && his.some((s) => { const t = minutesOf(s.time); return t !== null && t >= from && t < to; });
}
/** entered: arm check-ins and throwing. Ones from a player's own phone are left out, since he can send those from home. */
export function seenFrom(cards: readonly PitchSession[], thrown: ReadonlySet<string>, tests: ReadonlyArray<{ athleteId: string; date: string }>, entered: ReadonlyArray<{ athleteId: string; date: string; at: string; remoteId?: string }> = []): Seen[] {
  return [
    ...cards.filter((c) => thrown.has(c.id)).map((c) => ({ who: c.athleteId, day: c.date, time: c.source === 'live' || c.source === 'helper' ? boiseTime(new Date(c.startedAt)) : '' })),
    ...entered.filter((x) => !x.remoteId).map((x) => ({ who: x.athleteId, day: x.date, time: boiseDate(new Date(x.at)) === x.date ? boiseTime(new Date(x.at)) : '' })),
    ...tests.map((t) => ({ who: t.athleteId, day: t.date, time: '' })),
  ];
}
/** Marks to add for players a coach already charted. Anyone with a mark keeps it. */
export function autoHere(list: readonly SchedEvent[], people: readonly Mate[], ids: Record<string, string>, marks: readonly Mark[], seen: readonly Seen[]): Mark[] {
  const have = new Set(marks.map((m) => `${m.who}|${m.event_id}`));
  const days = new Set(seen.map((s) => s.day));
  return list.filter((e) => days.has(e.date)).flatMap((e) => expected(e, people, ids).filter((p) => !have.has(`${p.id}|${e.id}`) && seenAt(e, p.id, seen, list)).map((p) => markFor(e, p.id, 'here')));
}

const COLS = 'event_id, day, kind, status';
type Raw = Omit<Mark, 'who' | 'by_coach'>;
async function pages<T>(get: (from: number, to: number) => PromiseLike<unknown>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const page = (must(await (get(out.length, out.length + PAGE - 1) as PromiseLike<never>)) ?? []) as T[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}
/** Roster id to login, for everyone who has one. */
const logins = async (sb: SupabaseClient) => new Map((must(await sb.from('players').select('id, local_id')) as Array<{ id: string; local_id: string }>).map((p) => [p.local_id, p.id]));

/** Everyone's marks. Players without a login are kept in their own table until they get one. */
export async function loadMarks(sb: SupabaseClient): Promise<Mark[]> {
  const [login, a, b] = await Promise.all([
    logins(sb),
    pages<Raw & { player_id: string; by_coach: boolean }>((x, y) => sb.from('attendance').select(`player_id, by_coach, ${COLS}`).order('player_id').order('event_id').range(x, y)),
    pages<Raw & { local_id: string }>((x, y) => sb.from('attendance_no_login').select(`local_id, ${COLS}`).order('local_id').order('event_id').range(x, y)),
  ]);
  const roster = new Map([...login].map(([local, id]) => [id, local]));
  return [
    ...a.filter((m) => roster.has(m.player_id)).map(({ player_id, ...m }) => ({ ...m, who: roster.get(player_id)! })),
    ...b.map(({ local_id, ...m }) => ({ ...m, who: local_id, by_coach: true })),
  ];
}
export async function saveMarks(sb: SupabaseClient, rows: Mark[], keep = false): Promise<void> {
  if (!rows.length) return;
  const login = await logins(sb);
  const on = rows.filter((m) => login.has(m.who)).map(({ who, ...m }) => ({ ...m, player_id: login.get(who)! }));
  const off = rows.filter((m) => !login.has(m.who)).map(({ who, by_coach: _, ...m }) => ({ ...m, local_id: who }));
  if (on.length) must(await sb.from('attendance').upsert(on, { onConflict: 'player_id,event_id', ignoreDuplicates: keep }));
  if (off.length) must(await sb.from('attendance_no_login').upsert(off, { onConflict: 'team_id,local_id,event_id', ignoreDuplicates: keep }));
}
export async function clearMark(sb: SupabaseClient, who: string, eventId: string): Promise<void> {
  const id = (await logins(sb)).get(who);
  must(await (id ? sb.from('attendance').delete().eq('player_id', id) : sb.from('attendance_no_login').delete().eq('local_id', who)).eq('event_id', eventId));
}

/** Today's sessions on his own copy of the schedule. */
export const mySessions = (s: SharedSchedule | null, today: string) => (s?.events ?? []).filter((e) => e.date === today && isSession(e.kind) && (e.kind !== 'lesson' || e.mine) && !insidePractice(e, s!.events));
/** The button shows from half an hour before a session to half an hour after, so nobody checks in from home that morning.
 *  An object carries the time it opens. A session with no time set is open all day. */
export function checkInOpen(e: Pick<SchedEvent, 'start' | 'end'>, time: string): 'open' | 'over' | { opens: string } {
  const from = minutesOf(e.start), t = minutesOf(time);
  if (from === null || t === null) return 'open';
  const opens = Math.max(0, from - EARLY);
  if (t < opens) return { opens: clock(`${Math.floor(opens / 60)}:${String(opens % 60).padStart(2, '0')}`) };
  return t <= (minutesOf(e.end) ?? from + 180) + EARLY ? 'open' : 'over';
}
export async function myMarks(sb: SupabaseClient, playerId: string, day: string): Promise<string[]> {
  return ((must(await sb.from('attendance').select('event_id').eq('player_id', playerId).eq('day', day)) ?? []) as Array<{ event_id: string }>).map((x) => x.event_id);
}
export async function checkMeIn(sb: SupabaseClient, playerId: string, e: { id: string; date: string; kind: string }): Promise<void> {
  must(await sb.from('attendance').insert({ player_id: playerId, event_id: e.id, day: e.date, kind: e.kind, status: 'here' }));
}
export async function loadCame(sb: SupabaseClient): Promise<CameRow[]> {
  return (must(await sb.rpc('attendance_board')) ?? []) as CameRow[];
}
