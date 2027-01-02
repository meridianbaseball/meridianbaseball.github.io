// Adding games and practices to the schedule: repeats, player groups that fit the rules, and games pasted as text.
// Plain rules, no AI. Rules checked Dec 31, 2026 in the IDHSAA 2026-27 book: 17-2-2 (two players at a time) and 17-2-3 (the rule book's "open gym", shown as Open workout).
import { squadTitle, type Squad } from './squads';
import {
  FIRST_PRACTICE, GAMES, NO_SCHOOL, STATE_END, addMinutes, kindFor, minutesOf, plusDays, turnCount, weekday, whoOf,
  type SchedEvent, type SchedKind, type SchedLevel, type Who,
} from './schedule';

export const newId = () => `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function autoTitle(who: Who, kind: SchedKind, part?: 'hit'): string {
  if (who === 'picked' && part) return kind === 'open' ? 'Open hitting' : 'Hitting group';
  if (who === 'picked') return kind === 'open' ? 'Open throwing' : 'Pitching group';
  if (kind === 'open') return who === 'team' ? 'Open workout' : 'Open throwing';
  return who === 'team' ? 'Team practice' : 'Pitchers practice';
}

/** What the rules let coaches do, in one line. */
export function ruleLine(who: Who, players: number, date: string, part?: 'hit'): string {
  if (!date || date > STATE_END) return '';
  if (date >= FIRST_PRACTICE) return NO_SCHOOL[date] ? 'No school that day, so your AD and the district both need to OK it.' : 'Full coaching, up to 3 hours a day for each player.';
  if (who === 'picked' && players <= 2) return 'One or two players: teach all you want, with nobody else there.';
  if (who === 'picked' && part) return 'Three or more before Feb 26 is an open workout. Coaches only watch, any student can come, and nobody has to.';
  if (who === 'picked') return 'Three or more before Feb 26 is open throwing. Coaches only watch, any student can come, and nobody has to.';
  return 'Before Feb 26 this is open throwing. Coaches only watch, any student can come, and nobody has to.';
}

/** The first day, then every chosen weekday through the last date. Sundays only if it is the first day. */
export function repeatDates(from: string, days: number[], until: string, skip: ReadonlySet<string> = new Set()): string[] {
  const out = [from];
  for (let d = plusDays(from, 1); d <= until && out.length < 120; d = plusDays(d, 1)) {
    if (weekday(d) !== 0 && days.includes(weekday(d)) && !skip.has(d)) out.push(d);
  }
  return out;
}
/** Days this team plays, so repeats can miss them. Everyone practicing together goes by varsity. */
export const gameDays = (events: SchedEvent[], level: SchedLevel) => new Set(events.filter((e) => e.kind === 'game' && e.level === (level === 'All' ? 'Varsity' : level)).map((e) => e.date));

/** One practice on each date. The kind follows the date, so repeats can run past Feb 26. */
export function practiceDays(e: SchedEvent, dates: string[]): SchedEvent[] {
  const series = dates.length > 1 ? newId() : e.series;
  return dates.map((date, i) => {
    const who = whoOf(e);
    const kind = kindFor(who, e.players?.length ?? 0, date);
    return { ...e, id: i ? newId() : e.id, date, who, kind, series, title: e.title.trim() || autoTitle(who, kind, e.part), players: who === 'picked' ? e.players ?? [] : [], part: who === 'picked' ? e.part : undefined };
  });
}

export interface GroupPlan { dates: string[]; start: string; minutes: number; groups: number; size: number; place: string; lead: string; plan: string; part?: 'hit';
  /** Standing groups, with players as names here. They go in as they are, in order, instead of being dealt out. */
  fixed?: Array<Omit<Squad, 'ids'> & { players: string[] }>;
  /** Every group at the same time instead of one after another. */
  together?: boolean }
/** Back-to-back groups. Whoever has been in the fewest groups goes first, and nobody is in two on one day. */
export function makeGroups(g: GroupPlan, events: SchedEvent[], from: string[]): SchedEvent[] {
  const count = turnCount(events.filter((e) => e.part === g.part).map((e) => ({ ...e, part: undefined })), from);
  const last = new Map(from.map((p) => [p, events.filter((e) => e.part === g.part && e.players?.includes(p) && e.date < g.dates[0]).map((e) => e.date).sort().at(-1) ?? '']));
  const series = g.dates.length > 1 ? newId() : undefined;
  const out: SchedEvent[] = [];
  for (const date of g.dates) {
    const busy = new Set(events.filter((e) => e.date === date && e.part === g.part).flatMap((e) => e.players ?? []));
    const line = from.filter((p) => !busy.has(p)).sort((a, b) => count.get(a)! - count.get(b)! || last.get(a)!.localeCompare(last.get(b)!) || from.indexOf(a) - from.indexOf(b));
    for (let i = 0, slot = 0; i < (g.fixed?.length ?? g.groups); i++) {
      const set = g.fixed?.[i];
      const players = set ? [...set.players] : line.splice(0, g.size);
      if (!players.length) { if (set) continue; break; }
      for (const p of players) { count.set(p, (count.get(p) ?? 0) + 1); last.set(p, date); }
      const kind = kindFor('picked', players.length, date);
      const start = g.start ? addMinutes(g.start, g.together ? 0 : slot++ * g.minutes) : '';
      out.push({
        id: newId(), date, start, end: start ? addMinutes(start, g.minutes) : '', kind, who: 'picked', players, title: set ? squadTitle(g.part ?? 'pitch', set, i) : autoTitle('picked', kind, g.part), ...(g.part && { part: g.part }), place: g.place, level: 'All',
        plan: g.plan.trim(), coachNote: '', groupMin: 0, blocks: [], lead: set?.lead || g.lead, series, built: false, updatedAt: new Date().toISOString(),
      });
    }
  }
  return out;
}

/** When the last thing with an end time is over that day, so groups can start after it. */
export const freeAfter = (events: SchedEvent[], date: string) => events.filter((e) => e.date === date && e.kind !== 'game' && e.end).map((e) => e.end).sort().at(-1) ?? '';

export const gameEvent = (g: { date: string; start: string; opp: string; home: boolean; level: SchedLevel; place?: string; note?: string }): SchedEvent => ({
  id: newId(), date: g.date, start: g.start, end: '', kind: 'game', title: `${g.home ? 'vs' : 'at'} ${g.opp.trim()}`, place: g.place?.trim() || (g.home ? 'Home' : 'Away'),
  level: g.level, plan: '', coachNote: g.note ?? '', groupMin: 0, built: false, updatedAt: new Date().toISOString(),
});
const sameGame = (a: SchedEvent, b: SchedEvent) => a.kind === 'game' && a.date === b.date && a.level === b.level && a.title.toLowerCase() === b.title.toLowerCase();
export const newGames = (found: SchedEvent[], have: SchedEvent[]) => found.filter((g, i) => ![...have, ...found.slice(0, i)].some((e) => sameGame(e, g)));
/** Meridian's posted games that are not on the schedule. A posted game a coach moved keeps its id, so it does not come back. */
export const postedMissing = (have: SchedEvent[]): SchedEvent[] => newGames(GAMES.map(([date, start, opp, home, conf, level]) => ({ ...gameEvent({ date, start, opp, home, level, note: conf ? 'Conference game' : '' }), id: `g-${date}-${level}` })), have)
  .filter((g) => !have.some((e) => e.id === g.id));

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const YEAR = FIRST_PRACTICE.slice(0, 4);
/** Reads one game a line: a date, a time, and vs or @ with the other team. Lines it can't read come back as they were. */
export function parseGames(text: string, level: SchedLevel): { games: SchedEvent[]; unread: string[] } {
  const games: SchedEvent[] = [];
  const unread: string[] = [];
  for (const raw of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    let s = ` ${raw.replace(/\t/g, ' ')} `;
    let date = '';
    const put = (y: string | undefined, m: number, d: number) => { date = `${!y ? YEAR : y.length === 2 ? `20${y}` : y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return ' '; };
    s = s.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, (_, y, m, d) => put(y, +m, +d));
    if (!date) s = s.replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/, (_, m, d, y) => put(y, +m, +d));
    if (!date) s = s.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s*(\d{4})\b)?/i, (_, m, d, y) => put(y, MON.indexOf(m.toLowerCase()) + 1, +d));
    let start = '';
    s = s.replace(/(?:\bat\s+|@\s*)?\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?(?:m\b\.?|(?=[\s,]))/i, (_, h, m, ap) => { start = `${String((+h % 12) + (ap.toLowerCase() === 'p' ? 12 : 0)).padStart(2, '0')}:${m ?? '00'}`; return ' '; });
    // No AM or PM: high school games at 1 to 9 are in the afternoon or evening.
    if (!start) s = s.replace(/(?:\bat\s+|@\s*)?\b(\d{1,2}):(\d{2})\b/i, (_, h, m) => { start = `${String(+h >= 1 && +h <= 9 ? +h + 12 : +h).padStart(2, '0')}:${m}`; return ' '; });
    s = s.replace(/^[\s(]*(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|sday|nesday|rsday|urday)?\b(?:[.,)]+|(?=\s+(?:@|at\s|vs?\b)))/i, ' ');
    const away = /(?:^|\s)(?:@|at\s)/i.test(s);
    const opp = s.replace(/(?:^|\s)(?:@|at\s|vs?\.?\s|versus\s)/gi, ' ').replace(/^[\s,;:|\u2013\u2014-]+|[\s,;:|\u2013\u2014-]+$/g, '').replace(/\s+/g, ' ');
    const real = date && new Date(`${date}T12:00:00Z`);
    const ok = real && !Number.isNaN(real.getTime()) && real.toISOString().slice(0, 10) === date && (!start || (minutesOf(start) ?? 9999) < 1440);
    if (!ok || !/[a-z]/i.test(opp)) { unread.push(raw); continue; }
    games.push(gameEvent({ date, start, opp: opp.slice(0, 60), home: !away, level }));
  }
  return { games, unread };
}

export interface RosterName { id: string; name: string; gone: boolean; /** Plays a position and doesn't pitch: gets a name for groups, but no pitching turns. */ field?: boolean }
/** Keeps the pitcher list matching the roster: new pitchers join, ones who left drop off, a changed name follows him.
 *  A pitcher a coach took off the list stays off. Null when nothing changed. */
export function syncPitchers(have: { pitchers: string[]; ids?: Record<string, string>; fieldIds?: Record<string, string> }, roster: RosterName[]): { pitchers: string[]; ids: Record<string, string>; fieldIds?: Record<string, string>; renamed: Record<string, string> } | null {
  if (!roster.length) return null;
  const ids: Record<string, string> = { ...have.ids };
  let pitchers = [...have.pitchers];
  const renamed: Record<string, string> = {};
  const fieldIds: Record<string, string> = {};
  const wasField = have.fieldIds ?? {};
  const nameOf = (id: string) => Object.keys(ids).find((n) => ids[n] === id);
  const base = (n: string) => n.replace(/ \d+$/, '');
  for (const r of roster.filter((x) => !x.field).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))) {
    let now = nameOf(r.id);
    if (!now && !have.ids) { now = pitchers.find((n) => base(n) === r.name && !ids[n]); if (now) ids[now] = r.id; }
    if (r.gone) {
      if (now) { pitchers = pitchers.filter((n) => n !== now); delete ids[now]; }
      continue;
    }
    if (now && base(now) === r.name) continue;
    let name = r.name;
    for (let k = 2; ids[name] || pitchers.includes(name); k++) name = `${r.name} ${k}`;
    ids[name] = r.id;
    if (now) { pitchers = pitchers.map((n) => (n === now ? name : n)); renamed[now] = name; delete ids[now]; } else pitchers.push(name);
  }
  const known = new Set(roster.filter((r) => !r.field).map((r) => r.id));
  for (const [n, id] of Object.entries(ids)) if (!known.has(id)) { pitchers = pitchers.filter((x) => x !== n); delete ids[n]; }
  // Position players second, so a pitcher never loses his name to one.
  const keeps = (r: RosterName) => Object.keys(wasField).find((n) => wasField[n] === r.id && base(n) === r.name);
  const field = roster.filter((r) => r.field && !r.gone).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  for (const r of field) { const n = keeps(r); if (n && !ids[n]) fieldIds[n] = r.id; }
  for (const r of field) {
    if (Object.values(fieldIds).includes(r.id)) continue;
    let name = r.name;
    for (let k = 2; ids[name] || fieldIds[name] || pitchers.includes(name); k++) name = `${r.name} ${k}`;
    fieldIds[name] = r.id;
  }
  // Someone who changed name, or went from pitcher to position player or back, keeps his groups.
  const now = Object.fromEntries(Object.entries({ ...fieldIds, ...ids }).map(([n, id]) => [id, n]));
  for (const [n, id] of Object.entries({ ...wasField, ...have.ids })) if (now[id] && now[id] !== n) renamed[n] = now[id];
  pitchers.sort((a, b) => a.localeCompare(b));
  const same = JSON.stringify([have.pitchers, Object.entries(have.ids ?? {}).sort(), Object.entries(wasField).sort()]) === JSON.stringify([pitchers, Object.entries(ids).sort(), Object.entries(fieldIds).sort()]) && !!have.ids;
  return same ? null : { pitchers, ids, ...((field.length || have.fieldIds) && { fieldIds }), renamed };
}
