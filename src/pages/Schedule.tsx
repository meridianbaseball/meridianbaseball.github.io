import { isPitcher } from '../lib/positions';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { db } from '../db';
import { boiseDate } from '../lib/bullpen';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { useScheduleStore, type ScheduleStore } from '../lib/scheduleStore';
import type { SchedLevel } from '../lib/schedule';
import { SchedulePlanner } from '../components/SchedulePlanner';
import { shortName } from '../lib/sync';
import { syncPitchers, type RosterName } from '../lib/groups';
import { navigate } from '../components/common';
import { SignInHere } from '../components/SignInHere';

export function SchedulePage({ groups }: { groups?: string | null } = {}) {
  return (
    <div>
      <header className="page-head"><h1>Schedule</h1></header>
      <CoachSchedule groups={groups ?? undefined} />
    </div>
  );
}

/** The shared schedule, or the one-time switch that turns it on. With a team, only that team's part. */
export function CoachSchedule({ team, groups }: { team?: SchedLevel; groups?: string }) {
  return (
    <WithSchedule>{(store) => (
      <>
        <div className="add-row two-up"><button className="btn" onClick={() => navigate(team ? `/attendance?t=${team}` : '/attendance')}>Attendance</button><button className="btn" onClick={() => navigate(team ? `/groups?t=${team}` : '/groups')}>Groups</button></div>
        <SchedulePlanner store={store} today={boiseDate()} getClient={ensureCoach} team={team} groups={groups} />
        {!team && <button className="btn big" onClick={() => navigate('/coaches')}>Add or manage coaches</button>}
      </>
    )}</WithSchedule>
  );
}

/** Anything that works on the shared schedule: asks for the one-time coach login first. */
export function WithSchedule({ children }: { children: (store: ScheduleStore) => ReactNode }) {
  const [on, setOn] = useState(playerAppOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (on) return <Ready>{children}</Ready>;
  return (
    <>
    <SignInHere back={window.location.hash.slice(1) || '/schedule'} />
    <details className="more-rules"><summary>This team has never had a coach login</summary>
      <p className="hint">Only for a brand new team. It starts with nothing in it.</p>
      <button className="btn" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { await ensureCoach(); setOn(true); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      }}>{busy ? 'Turning on\u2026' : 'Turn on'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </details>
    </>
  );
}

function Ready({ children }: { children: (store: ScheduleStore) => ReactNode }) {
  const store = useScheduleStore(ensureCoach);
  useBringOver(store);
  return <>{children(store)}</>;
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
        { id: 'settings', kind: 'settings', data: { ...settings, ...store.settings, ...(next && { pitchers: next.pitchers, ids: next.ids, fieldIds: next.fieldIds }) } },
        ...away.map((a) => ({ id: a.id, kind: 'away' as const, data: a })),
        ...events.filter((e) => !e.built).map((e) => ({ id: e.id, kind: 'event' as const, data: e })),
      ]);
    })();
  }, [store]);
}

/** Pitchers on this phone as first name and last initial, with coaches and archived ones marked gone. Position players only get a name for groups. */
async function roster(): Promise<RosterName[]> {
  return (await db.athletes.toArray()).map((a) => ({ id: a.id, name: shortName(a), gone: !!a.archived || !!a.staff, field: !isPitcher(a) }));
}
