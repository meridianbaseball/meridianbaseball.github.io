// Game day: how many pitches each pitcher has left, and the lineup. Plain rules, no score and no AI.
// Two numbers, and the smaller one counts:
//   Idaho: the state sheet (pitchRules.ts), from his GAME pitches. The sheet does not say whether bullpens count, so they never lower this one.
//   Arm: the most he has thrown off a mound in one day in the last 14 days, plus one step, minus today's and yesterday's pitches.
// Soreness, a hold, the athletic trainer's program or required rest means not available, whatever the count says.
// The arm number is our staff's rule of thumb (Claude's draft), not a tested value and not an injury predictor.
import type { IntakeRecord, OtherThrows, PitchRecord } from '../types';
import { intakeHold } from './bullpen';
import type { DepthChart, DepthTeam } from './depth';
import { REST, TWO_DAY, dayLimit, periodOn, type GameTeam } from './pitchRules';
import { stepUp } from './readiness';
import { GAMES, byTime, plusDays, type SchedEvent } from './schedule';
import { armStateOn, type Entry, type Hold } from './soreness';

export interface Game { key: string; date: string; level: DepthTeam; title: string; start: string }
/** A pitcher's pitches in one game, entered by a coach. */
export interface Count { game: string; date: string; level: DepthTeam; who: string; n: number }

/** Every game on the schedule. With no games there yet, the ones posted on MaxPreps. The key survives a rebuilt schedule. */
export function gamesFrom(events: readonly SchedEvent[]): Game[] {
  const own = events.filter((e) => e.kind === 'game').sort(byTime)
    .map((e) => ({ date: e.date, start: e.start, title: e.title, level: (e.level === 'All' ? 'Varsity' : e.level) as DepthTeam }));
  const list = own.length ? own : GAMES.map(([date, start, opp, home, , level]) => ({ date, start, title: `${home ? 'vs' : 'at'} ${opp}`, level: (level === 'All' ? 'Varsity' : level) as DepthTeam }));
  const seen = new Map<string, number>();
  return list.map((g) => {
    const base = `${g.date}|${g.level}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...g, key: n > 1 ? `${base}|${n}` : base };
  });
}
/** Today's game, or the next one, or the last one of the season. */
export const defaultGame = (games: readonly Game[], today: string): Game | null => games.find((g) => g.date >= today) ?? games.at(-1) ?? null;

export const teamOf = (l: DepthTeam): GameTeam => (l === 'Varsity' ? 'Varsity' : 'Sub-varsity');

// ---------------------------------------------------------------------------
// What he has thrown

/** One day's game pitches. A null level is a game he logged himself, where nobody said which team. */
export interface GameDay { n: number; levels: Array<DepthTeam | null> }
export interface Thrown { games: Map<string, GameDay>; /** Bullpens, live hitters and simulated games by day. */ mound: Map<string, number> }

const GAME_NOTE = /^(from his phone: )?game\b/i;
/** The mark on a game count copied into his throwing record, so his road to the season counts it too. */
export const GAME_REMOTE = 'game:';

export function thrownBy(who: string, counts: readonly Count[], pitches: ReadonlyArray<Pick<PitchRecord, 'athleteId' | 'date'>>, other: ReadonlyArray<Pick<OtherThrows, 'athleteId' | 'date' | 'kind' | 'count' | 'note' | 'remoteId'>>): Thrown {
  const games = new Map<string, GameDay>();
  const mound = new Map<string, number>();
  const game = (d: string, n: number, level: DepthTeam | null) => { const x = games.get(d) ?? { n: 0, levels: [] }; games.set(d, { n: x.n + n, levels: [...x.levels, level] }); };
  for (const c of counts) if (c.who === who && c.n > 0) game(c.date, c.n, c.level);
  // A day a coach counted is the coach's number; the same game logged by the player or added by hand is not added again.
  const counted = new Set(games.keys());
  for (const o of other) {
    if (o.athleteId !== who || o.kind !== 'outing' || !o.count || o.remoteId?.startsWith(GAME_REMOTE)) continue;
    if (GAME_NOTE.test(o.note)) { if (!counted.has(o.date)) game(o.date, o.count, null); } else mound.set(o.date, (mound.get(o.date) ?? 0) + o.count);
  }
  for (const p of pitches) if (p.athleteId === who) mound.set(p.date, (mound.get(p.date) ?? 0) + 1);
  return { games, mound };
}

// ---------------------------------------------------------------------------
// Idaho's rules

const restFor = (n: number, team: GameTeam, date: string): number => {
  const bands = REST[periodOn(date)][team];
  return n > bands[0].to ? bands[0].days : bands.find((b) => n >= b.from)?.days ?? 0;
};
const TEAMS: GameTeam[] = ['Varsity', 'Sub-varsity'];

/** Which chart sets his rest after a day. Both levels within a few days: the sheet says varsity. Level not known: both, and the longer rest wins. */
function chartsFor(games: ReadonlyMap<string, GameDay>, day: string): GameTeam[] {
  const near = [...games].filter(([d]) => d >= plusDays(day, -4) && d <= plusDays(day, 4)).flatMap(([, g]) => g.levels);
  const known = new Set(near.filter((l) => l !== null).map((l) => teamOf(l!)));
  if (known.size === 2) return ['Varsity'];
  return games.get(day)!.levels.includes(null) ? TEAMS : [...known];
}

/** Why the state says he can't pitch on a date, or null. Looks only at days before it. */
export function stateRest(games: ReadonlyMap<string, GameDay>, date: string): string | null {
  for (let k = 1; k <= 4; k++) {
    const day = plusDays(date, -k);
    const g = games.get(day);
    if (!g) continue;
    const charts = chartsFor(games, day);
    const need = Math.max(...charts.map((t) => restFor(g.n, t, day)));
    if (k <= need) return `${g.n} pitches ${short(day)}: ${need} day${need === 1 ? '' : 's'} of rest`;
    const before = games.get(plusDays(day, -1));
    const two = g.n + (before?.n ?? 0);
    if (before && k <= 2 && two >= Math.min(...charts.map((t) => TWO_DAY[t]))) return `${two} pitches over two days: 2 days of rest`;
  }
  return games.has(plusDays(date, -1)) && games.has(plusDays(date, -2)) ? 'Pitched the last two days: never three in a row' : null;
}

/** The first date from `from` on that the state allows, if he throws nothing in between. */
export function backOn(games: ReadonlyMap<string, GameDay>, from: string): string {
  let d = from;
  for (let i = 0; i < 8 && stateRest(games, d); i++) d = plusDays(d, 1);
  return d;
}

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

// ---------------------------------------------------------------------------
// Available today

export interface ArmInfo {
  entries: readonly Entry[];
  hold: Hold;
  /** The athletic trainer has him on his own program. */
  trainer: boolean;
  intakes: readonly IntakeRecord[];
}
export interface Line { label: string; value: string }
export interface Available {
  /** ready: a number. no: not today. ask: nothing on record, so there is no honest number. */
  state: 'ready' | 'no' | 'ask';
  left: number;
  why: string;
  /** Pitches in this game so far. */
  now: number;
  idaho: number;
  arm: number | null;
  lines: Line[];
  /** No arm check-in yet on a game day. */
  noCheckIn: boolean;
  /** What stopping now, or later, means for his next days. */
  next: string[];
}

export function available(input: { who: string; game: Game; today: string; counts: readonly Count[]; thrown: Thrown; arm: ArmInfo }): Available {
  const { who, game, today, counts, thrown, arm } = input;
  const { games, mound } = thrown;
  const { date } = game;
  const team = teamOf(game.level);
  const now = counts.find((c) => c.game === game.key && c.who === who)?.n ?? 0;
  const yday = plusDays(date, -1);
  const gToday = games.get(date)?.n ?? 0;
  const gYday = games.get(yday)?.n ?? 0;

  // Idaho
  const rest = stateRest(games, date);
  const max = dayLimit(team, periodOn(date));
  const twoLeft = gYday ? TWO_DAY[team] - gYday - gToday : Infinity;
  const idaho = rest ? 0 : Math.max(0, Math.min(max - gToday, twoLeft));

  // Arm
  const all = (d: string) => (games.get(d)?.n ?? 0) + (mound.get(d) ?? 0);
  let built = 0;
  let builtOn = '';
  for (let k = 14; k >= 1; k--) { const d = plusDays(date, -k); if (all(d) >= built && all(d) > 0) { built = all(d); builtOn = d; } }
  const goal = built ? stepUp(built) : null;
  const armLeft = goal === null ? null : Math.max(0, goal - all(yday) - all(date));

  // Bullpens rest on the same chart, as our rule.
  let penRest = '';
  for (let k = 3; k >= 1 && !rest; k--) {
    const d = plusDays(date, -k);
    if (mound.get(d) && k <= restFor(all(d), team, d)) penRest = `${all(d)} pitches ${short(d)}, bullpen included. Our rule rests it like a game`;
  }

  const lines: Line[] = [{ label: `Idaho ${game.level} limit`, value: `${max} a day` }];
  if (gYday) lines.push({ label: 'Two-day limit', value: `${TWO_DAY[team]}, threw ${gYday} the day before` });
  if (goal !== null) lines.push({ label: 'Most in a day, last 14 days', value: `${built} on ${short(builtOn)}` }, { label: 'One step up from that', value: String(goal) });
  if (all(yday)) lines.push({ label: 'Threw the day before', value: `${all(yday)}` });
  if (all(date)) lines.push({ label: 'Thrown that day', value: `${all(date)}${mound.get(date) ? `, ${mound.get(date)} not in a game` : ''}` });

  const next: string[] = [];
  if (gToday) {
    const d = backOn(games, plusDays(date, 1));
    next.push(d === plusDays(date, 1) ? 'If he is done, he can pitch the next day.' : `If he is done, he can pitch again ${short(d)}.`);
  }
  if (!rest && !gYday) {
    const chart = chartsFor(new Map([...games, [date, { n: Math.max(1, gToday), levels: [...(games.get(date)?.levels ?? []), game.level] }]]), date)[0];
    for (const b of [...REST[periodOn(date)][chart]].reverse()) {
      if (b.to > gToday && b.from <= gToday + idaho) next.push(`${b.from} to ${Math.min(b.to, gToday + idaho)} for the day: ${b.days ? `${b.days} day${b.days === 1 ? '' : 's'} of rest` : 'no rest needed'}.`);
    }
  }

  const base = { now, idaho, arm: armLeft, lines, noCheckIn: date === today && !arm.entries.some((e) => e.date === today), next };
  const no = (why: string): Available => ({ ...base, state: 'no', left: 0, why });

  // His arm first. The reason never says how sore he is.
  const s = armStateOn(arm.entries, arm.hold, today, date);
  if (s.stage === 'stop' || s.stage === 'around' || arm.trainer || intakeHold([...arm.intakes])) return no('Athletic trainer first');
  if (s.stage !== 'full') return no(s.stage === 'back' ? 'Easing back into throwing' : 'Sore arm, no mound');
  if (rest) return no(`${rest}. Can pitch ${short(backOn(games, date))}`);
  if (idaho === 0) return no('At the Idaho limit');
  if (penRest) return no(penRest);
  if (armLeft === null) return { ...base, state: 'ask', left: 0, why: `Nothing thrown on record in 14 days. Idaho allows ${idaho}` };
  if (armLeft === 0) return no('Reached what his arm is built up to');
  const left = Math.min(idaho, armLeft);
  return { ...base, state: 'ready', left, why: idaho < armLeft ? 'Idaho limit' : `Biggest day ${built}, plus ${goal! - built}${all(yday) ? ', less yesterday' : ''}` };
}

// ---------------------------------------------------------------------------
// The lineup

export const FIELD = ['LF', 'CF', 'RF', 'SS', '2B', '3B', '1B', 'P', 'C', 'DH'] as const;
export type Spot = (typeof FIELD)[number];
export const SPOT_NAME: Record<Spot | 'starter' | 'closer', string> = {
  P: 'Pitching now', C: 'Catcher', '1B': 'First base', '2B': 'Second base', '3B': 'Third base', SS: 'Shortstop', LF: 'Left field', CF: 'Center field', RF: 'Right field', DH: 'Designated hitter',
  starter: 'Starting pitcher', closer: 'Closer',
};
/** id is empty for a name a coach typed. */
export interface Man { id: string; name: string }
export interface Lineup { game: string; date: string; level: DepthTeam; spots: Partial<Record<Spot, Man>>; starter: Man | null; /** undefined: whoever closes on the depth chart. */ closer?: Man | null }
export const emptyLineup = (g: Game): Lineup => ({ game: g.key, date: g.date, level: g.level, spots: {}, starter: null });
const same = (a: Man | null | undefined, b: Man) => !!a && (a.id || b.id ? a.id === b.id : a.name === b.name);

/** Puts someone in a spot. A player holds one place in the field, so his old one opens. The DH can also be playing the field.
 * Picking the starter also puts him on the mound until someone relieves him. */
export function setSpot(l: Lineup, where: Spot | 'starter' | 'closer', man: Man | null): Lineup {
  const spots = { ...l.spots };
  const field = (s: Spot) => {
    if (man && s !== 'DH') for (const k of FIELD) if (k !== 'DH' && same(spots[k], man)) delete spots[k];
    if (man) spots[s] = man; else delete spots[s];
  };
  if (where === 'closer') return { ...l, closer: man };
  if (where === 'starter') {
    if (!spots.P || (l.starter && same(spots.P, l.starter))) field('P');
    return { ...l, spots, starter: man };
  }
  field(where);
  return { ...l, spots, starter: where === 'P' && man && !l.starter ? man : l.starter };
}

/** The last lineup for this level before this game: the fielders carry over, the pitchers do not. */
export function lastLineup(all: readonly Lineup[], g: Game): Lineup | null {
  const l = all.filter((x) => x.level === g.level && x.game !== g.key && (x.date < g.date || (x.date === g.date && x.game < g.key)) && Object.keys(x.spots).some((s) => s !== 'P'))
    .sort((a, b) => a.date.localeCompare(b.date) || a.game.localeCompare(b.game)).at(-1);
  if (!l) return null;
  const { P: _, ...spots } = l.spots;
  return { ...emptyLineup(g), spots };
}

/** His place on the depth chart, as a short word. */
export function roleOf(chart: DepthChart | null | undefined, id: string): { team: DepthTeam; role: 'Starter' | 'Closer' | 'Reliever' } | null {
  for (const team of ['Varsity', 'JV', 'Freshman'] as const) {
    const t = chart?.teams?.[team];
    if (t?.starters?.includes(id)) return { team, role: 'Starter' };
    if (t?.closers?.includes(id)) return { team, role: 'Closer' };
    if (t?.relievers?.includes(id)) return { team, role: 'Reliever' };
  }
  return null;
}
