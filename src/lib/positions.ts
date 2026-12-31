// Where a player plays, and what that opens up in the app. Pitching pages list pitchers only; a two-way player is in both lists.

export const POSITIONS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'IF', 'OF'] as const;
/** A position player whose spot nobody has set yet. Keeps him out of the pitching pages until a coach picks one. */
export const NOT_SET = 'TBD';

type Placed = { positions?: string[] | null };

/** Nothing on file counts as a pitcher: everyone added before position players existed is one. */
export const isPitcher = (a: Placed): boolean => !a.positions?.length || a.positions.includes('P');
export const playsField = (a: Placed): boolean => (a.positions ?? []).some((p) => p !== 'P');
/** "SS, 2B", without pitcher. */
export const fieldLabel = (a: Placed): string => {
  const list = (a.positions ?? []).filter((p) => p !== 'P');
  return !list.length ? '' : list.every((p) => p === NOT_SET) ? 'Position not set' : list.filter((p) => p !== NOT_SET).join(', ');
};
/** Adds or takes off one position, in the usual order. */
export function togglePosition(positions: readonly string[], p: string): string[] {
  const next = positions.includes(p) ? positions.filter((x) => x !== p) : [...positions.filter((x) => x !== NOT_SET || p === 'P'), p];
  const at = (x: string) => { const i = (POSITIONS as readonly string[]).indexOf(x); return i < 0 ? 99 : i; };
  return [...next].sort((x, y) => at(x) - at(y));
}
