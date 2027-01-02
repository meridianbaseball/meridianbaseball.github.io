// Standing hitting groups and pitching groups: a coach picks how many, and who is in each. One set for each side and team,
// so varsity and JV can each have their own. Players are kept by roster id, never by name.
import type { SchedLevel } from './schedule';

export type Side = 'hit' | 'pitch';
/** name: empty means "Group 1", "Group 2" by its place. */
export interface Squad { name: string; lead: string; ids: string[] }
export type Squads = Record<string, Squad[]>;
export const MAX_SQUADS = 10;

export const SIDES: Array<[Side, string]> = [['hit', 'Hitting'], ['pitch', 'Pitching']];
export const sideWord = (s: Side) => (s === 'hit' ? 'Hitting' : 'Pitching');
export const squadKey = (side: Side, team: SchedLevel) => `${side}-${team}`;
export const sideOf = (key: string): Side => (key.startsWith('hit') ? 'hit' : 'pitch');
export const teamOf = (key: string) => key.slice(key.indexOf('-') + 1) as SchedLevel;

/** "Group 2", or the name a coach gave it. */
export const squadName = (g: Pick<Squad, 'name'>, i: number) => g.name.trim() || `Group ${i + 1}`;
/** What it is called on the schedule and on his phone: "Hitting group 2", "Hitting: Early". */
export const squadTitle = (side: Side, g: Pick<Squad, 'name'>, i: number) => (g.name.trim() ? `${sideWord(side)}: ${g.name.trim()}` : `${sideWord(side)} group ${i + 1}`);

/** More groups start empty. Fewer takes them off the end, and those players are in no group until a coach places them. */
export function setCount(groups: readonly Squad[], n: number): Squad[] {
  const size = Math.max(0, Math.min(MAX_SQUADS, n));
  return Array.from({ length: size }, (_, i) => groups[i] ?? { name: '', lead: '', ids: [] });
}
/** Puts him in one group and out of the rest. Picking the group he is in takes him out. */
export function place(groups: readonly Squad[], id: string, at: number): Squad[] {
  const had = groups[at]?.ids.includes(id);
  return groups.map((g, i) => ({ ...g, ids: [...g.ids.filter((x) => x !== id), ...(i === at && !had ? [id] : [])] }));
}
/** Gives everyone without a group to whichever group is smallest. Nobody already placed moves. `known` is who is on the roster now. */
export function dealRest(groups: readonly Squad[], players: readonly string[], known: ReadonlySet<string>): Squad[] {
  const out = groups.map((g) => ({ ...g, ids: g.ids.filter((id) => known.has(id)) }));
  if (!out.length) return out;
  const placed = new Set(out.flatMap((g) => g.ids));
  for (const id of players) if (!placed.has(id)) out.reduce((a, b) => (b.ids.length < a.ids.length ? b : a)).ids.push(id);
  return out;
}
