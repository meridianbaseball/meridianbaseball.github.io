import { isPitcher } from '../lib/positions';
import { useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { boiseDate } from '../lib/bullpen';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { useScheduleStore, type ScheduleStore } from '../lib/scheduleStore';
import { onTeam, type SchedLevel } from '../lib/schedule';
import { SchedulePlanner } from '../components/SchedulePlanner';
import { AttendanceCoach } from '../components/Attendance';
import { shortName } from '../lib/sync';
import { syncPitchers, type RosterName } from '../lib/groups';
import { navigate } from '../components/common';

export function SchedulePage() {
  return (
    <div>
      <header className="page-head"><h1>Schedule</h1></header>
      <CoachSchedule />
    </div>
  );
}

/** The shared schedule, or the one-time switch that turns it on. With a team, only that team's part. */
export function CoachSchedule({ team }: { team?: SchedLevel }) {
  const [on, setOn] = useState(playerAppOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (on) return <Planner team={team} />;
  return (
    <section className="panel">
      <p>Turn on the coach login once, so every coach works on the same schedule.</p>
      <button className="btn primary big" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { await ensureCoach(); setOn(true); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      }}>{busy ? 'Turning on\u2026' : 'Turn on'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

function Planner({ team }: { team?: SchedLevel }) {
  const store = useScheduleStore(ensureCoach);
  useBringOver(store);
  return (
    <>
      <AttendanceCoach events={team ? store.events.filter((e) => onTeam(e, team)) : store.events} ids={store.settings.ids} today={boiseDate()} getClient={ensureCoach} />
      <SchedulePlanner store={store} today={boiseDate()} getClient={ensureCoach} team={team} />
      {!team && <button className="btn big" onClick={() => navigate('/coaches')}>Add or manage coaches</button>}
    </>
  );
}

/** Keeps the pitcher list matching the roster. A schedule started on this phone before coaches shared one goes up once, if the shared one is still empty. */
function useBringOver(store: ScheduleStore) {
  const done = useRef(false);
  useEffect(() => {
    if (!store.ready || done.current) return;
    done.current = true;
    void (async () => {
      const next = syncPitchers(store.settings, await roster());
      if (store.events.length || store.away.length) {
        if (!next) return;
        const { renamed, ...list } = next;
        const moved = store.events.filter((e) => e.players?.some((p) => renamed[p])).map((e) => ({ id: e.id, kind: 'event' as const, data: { ...e, players: e.players!.map((p) => renamed[p] ?? p) } }));
        await store.save([{ id: 'settings', kind: 'settings', data: { ...store.settings, ...list } }, ...moved]);
        return;
      }
      const [events, away] = [await db.schedule.toArray(), await db.away.toArray()];
      if (!events.length && !away.length && !next) return;
      let settings = {};
      try { settings = JSON.parse(localStorage.getItem('schedule.settings') ?? '{}'); } catch { /* start fresh */ }
      // Untouched built days are left out: building again gives them their full plans.
      await store.save([
        { id: 'settings', kind: 'settings', data: { ...settings, ...store.settings, ...(next && { pitchers: next.pitchers, ids: next.ids }) } },
        ...away.map((a) => ({ id: a.id, kind: 'away' as const, data: a })),
        ...events.filter((e) => !e.built).map((e) => ({ id: e.id, kind: 'event' as const, data: e })),
      ]);
    })();
  }, [store]);
}

/** Pitchers on this phone as first name and last initial, with coaches, position players and archived ones marked gone. */
async function roster(): Promise<RosterName[]> {
  return (await db.athletes.toArray()).map((a) => ({ id: a.id, name: shortName(a), gone: !!a.archived || !!a.staff || !isPitcher(a) }));
}
