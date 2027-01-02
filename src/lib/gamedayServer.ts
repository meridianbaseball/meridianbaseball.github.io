// What Gameday needs about each player, in one shape, from the records on this phone.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import type { Athlete, CheckIn, Concern, IntakeRecord, OtherThrows, PitchRecord } from '../types';
import type { DepthChart } from './depth';
import type { ArmInfo } from './gameday';
import { must } from './playerApp';
import { isPitcher, playsField } from './positions';
import { plusDays } from './schedule';
import { entriesFrom, holdFrom } from './soreness';
import { shortName } from './sync';

/** Days of throwing that can matter: 14 for the build-up, and up to a week of looking ahead. */
const DAYS = 15;

export interface GdPlayer { id: string; name: string; pitcher: boolean; field: boolean; positions: string[] }
export interface TeamArms {
  players: GdPlayer[];
  depth: DepthChart | null;
  pitches: Array<Pick<PitchRecord, 'athleteId' | 'date'>>;
  other: Array<Pick<OtherThrows, 'athleteId' | 'date' | 'kind' | 'count' | 'note' | 'remoteId'>>;
  arms: Map<string, ArmInfo>;
}

type SlimAthlete = Pick<Athlete, 'id' | 'firstName' | 'preferredName' | 'lastName' | 'positions' | 'staff' | 'archived'>;
interface Raw { athletes: SlimAthlete[]; depth: DepthChart | null; pitches: TeamArms['pitches']; other: TeamArms['other']; checkins: CheckIn[]; concerns: Concern[]; intakes: IntakeRecord[]; trainer: ReadonlySet<string> }

function build(r: Raw): TeamArms {
  const players = r.athletes.filter((a) => !a.archived && !a.staff)
    .map((a) => ({ id: a.id, name: shortName(a), pitcher: isPitcher(a), field: playsField(a), positions: a.positions ?? [] }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const arms = new Map(players.filter((p) => p.pitcher).map((p) => [p.id, {
    entries: entriesFrom(r.checkins.filter((c) => c.athleteId === p.id)),
    hold: holdFrom(r.concerns.filter((c) => c.athleteId === p.id)),
    trainer: r.trainer.has(p.id),
    intakes: r.intakes.filter((i) => i.athleteId === p.id),
  }]));
  return { players, depth: r.depth, pitches: r.pitches, other: r.other, arms };
}

export async function phoneTeamArms(db: LabDB, today: string, trainer: ReadonlySet<string>): Promise<TeamArms> {
  const from = plusDays(today, -DAYS);
  const [athletes, depth, pitches, other, checkins, concerns, intakes] = await Promise.all([
    db.athletes.toArray(), db.depth.get('main'), db.pitches.where('date').aboveOrEqual(from).toArray(), db.otherThrows.where('date').aboveOrEqual(from).toArray(),
    db.checkins.where('date').aboveOrEqual(from).toArray(), db.concerns.toArray(), db.intakes.toArray(),
  ]);
  return build({ athletes, depth: depth ?? null, pitches, other, checkins, concerns, intakes, trainer });
}

/** Players the athletic trainer has on their own program. */
export async function onTrainerProgram(sb: SupabaseClient): Promise<Set<string>> {
  const rows = must(await sb.from('players').select('local_id, trainer_program').eq('active', true)) as Array<{ local_id: string; trainer_program: string[] | null }>;
  return new Set(rows.filter((r) => r.trainer_program?.length).map((r) => r.local_id));
}
