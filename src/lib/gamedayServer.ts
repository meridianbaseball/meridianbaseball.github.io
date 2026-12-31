// What Gameday needs about each player, in one shape, from the pitching coach's phone or from its saved copy on the server.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import type { Athlete, CheckIn, Concern, IntakeRecord, OtherThrows, PitchRecord } from '../types';
import type { DepthChart } from './depth';
import type { ArmInfo } from './gameday';
import { throwLabel, type ThrowLog } from './logs';
import { must, type RemoteCheckin } from './playerApp';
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

export async function fetchTeamArms(sb: SupabaseClient, today: string): Promise<TeamArms> {
  const from = plusDays(today, -DAYS);
  // The server hands back at most 1,000 rows at a time.
  async function rows<T>(kind: string, columns: string, since: boolean): Promise<T[]> {
    const out: T[] = [];
    for (let at = 0; ; at += 1000) {
      let q = sb.from('coach_records').select(columns).eq('kind', kind).eq('deleted', false);
      if (since) q = q.gte('data->>date', from);
      const got = must(await q.order('rid').range(at, at + 999)) as unknown as T[];
      out.push(...got);
      if (got.length < 1000) return out;
    }
  }
  const whole = async <T,>(kind: string, since: boolean) => (await rows<{ data: T }>(kind, 'data', since)).map((r) => r.data);
  const [athletes, depth, pitches, other, checkins, concerns, intakes, players, fresh, throws] = await Promise.all([
    rows<SlimAthlete>('athletes', 'id:data->>id, firstName:data->>firstName, preferredName:data->>preferredName, lastName:data->>lastName, positions:data->positions, staff:data->staff, archived:data->archived', false),
    whole<DepthChart>('depth', false),
    rows<{ athleteId: string; date: string }>('pitches', 'athleteId:data->>athleteId, date:data->>date', true),
    whole<OtherThrows>('otherThrows', true),
    whole<CheckIn>('checkins', true),
    whole<Concern>('concerns', false),
    whole<IntakeRecord>('intakes', false),
    sb.from('players').select('id, local_id, trainer_program').eq('active', true).then((x) => must(x) as Array<{ id: string; local_id: string; trainer_program: string[] | null }>),
    sb.from('player_checkins').select('*').gte('day', from).order('created_at').limit(1000).then((x) => must(x) as RemoteCheckin[]),
    sb.from('player_throws').select('*').gte('day', from).limit(1000).then((x) => must(x) as ThrowLog[]),
  ]);
  // What players sent since the pitching coach's phone last picked it up.
  const local = new Map(players.map((p) => [p.id, p.local_id]));
  const seenChecks = new Set(checkins.map((c) => c.remoteId));
  for (const c of fresh) {
    const who = local.get(c.player_id);
    if (who && !seenChecks.has(c.id)) checkins.push({ athleteId: who, date: c.day, at: c.created_at, armScale: c.arm_scale, areas: c.areas ?? [], flag: c.flag, note: '', remoteId: c.id });
  }
  const seenThrows = new Set(other.map((o) => o.remoteId));
  const charted = new Set(pitches.map((p) => `${p.athleteId}|${p.date}`));
  for (const t of throws) {
    const who = local.get(t.player_id);
    if (!who || seenThrows.has(t.id) || (t.kind !== 'bullpen' && t.kind !== 'game') || !t.throws || charted.has(`${who}|${t.day}`)) continue;
    other.push({ athleteId: who, date: t.day, kind: 'outing', count: t.throws, note: `From his phone: ${throwLabel(t.kind)}`, at: t.created_at, remoteId: t.id });
  }
  return build({ athletes, depth: depth[0] ?? null, pitches, other, checkins, concerns, intakes, trainer: new Set(players.filter((p) => p.trainer_program?.length).map((p) => p.local_id)) });
}
