import { AttendanceCoach } from '../components/Attendance';
import { boiseDate } from '../lib/bullpen';
import { ensureCoach } from '../lib/playerApp';
import { DEPTH_TEAMS } from '../lib/depth';
import { allIds, onTeam } from '../lib/schedule';
import { rollToday } from '../lib/attendance';
import { WithSchedule } from './Schedule';

/** Roll for any session, and who keeps coming. With a team, only that team's sessions. */
export function AttendancePage({ team: pick }: { team: string | null }) {
  const team = DEPTH_TEAMS.find((t) => t === pick);
  return (
    <div>
      <header className="page-head"><h1>{team ? `${team} attendance` : 'Attendance'}</h1></header>
      <WithSchedule>{(store) => <AttendanceCoach events={team ? store.events.filter((e) => onTeam(e, team)) : store.events} ids={allIds(store.settings)} today={boiseDate()} getClient={ensureCoach} onStart={store.ready ? async () => { const e = rollToday(boiseDate(), team); await store.save([{ id: e.id, kind: 'event', data: e }]); } : undefined} />}</WithSchedule>
    </div>
  );
}
