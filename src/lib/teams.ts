// Who is on varsity, JV and freshman. A coach puts each player on a team; nothing here decides for him.
import type { LabDB } from '../db';
import type { Athlete, Level } from '../types';
import { findSpot, type DepthChart, type DepthTeam } from './depth';
import { isPitcher } from './positions';

const byName = (x: Athlete, y: Athlete) => x.lastName.localeCompare(y.lastName) || x.firstName.localeCompare(y.firstName);
export const rosterOf = (all: Athlete[]) => all.filter((a) => !a.archived && !a.staff).sort(byName);
export const teamPlayers = (all: Athlete[], team: DepthTeam) => rosterOf(all).filter((a) => a.level === team);

/** Pitchers with no team yet who sit on this team's depth chart. */
export const fromDepth = (all: Athlete[], chart: DepthChart | undefined, team: DepthTeam) =>
  (chart ? rosterOf(all).filter((a) => !a.level && isPitcher(a) && findSpot(chart, a.id)?.team === team) : []);

/** Changes only the team, so nothing else another screen saved is written over. */
export async function setTeam(db: LabDB, ids: string[], level: Level): Promise<void> {
  const updatedAt = new Date().toISOString();
  await db.transaction('rw', db.athletes, async () => { for (const id of ids) await db.athletes.update(id, { level, updatedAt }); });
}
