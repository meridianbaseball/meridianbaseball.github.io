import { useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { boiseDate } from '../lib/bullpen';
import { callAccounts, ensureCoach, playerAppOn } from '../lib/playerApp';
import { useScheduleStore, type ScheduleStore } from '../lib/scheduleStore';
import { SchedulePlanner } from '../components/SchedulePlanner';
import { shortName } from '../lib/sync';
import { coachInvite } from '../lib/coachInvite';

export function SchedulePage() {
  const [on, setOn] = useState(playerAppOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div>
      <header className="page-head"><h1>Schedule</h1></header>
      {on ? <Planner /> : (
        <section className="panel">
          <p>Turn on the coach login once, so every coach works on the same schedule.</p>
          <button className="btn primary big" disabled={busy} onClick={async () => {
            setBusy(true); setError('');
            try { await ensureCoach(); setOn(true); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
          }}>{busy ? 'Turning on\u2026' : 'Turn on'}</button>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      )}
    </div>
  );
}

function Planner() {
  const store = useScheduleStore(ensureCoach);
  useBringOver(store);
  return (
    <>
      <p><a className="btn ghost" href="#/coaches">Add or manage coaches</a></p>
      <SchedulePlanner store={store} today={boiseDate()} getClient={ensureCoach} />
    </>
  );
}

/** A schedule started on this phone before coaches shared one goes up once, if the shared one is still empty. */
function useBringOver(store: ScheduleStore) {
  const done = useRef(false);
  useEffect(() => {
    if (!store.ready || done.current) return;
    done.current = true;
    void (async () => {
      const known = store.settings.pitchers.length ? store.settings.pitchers : await pitcherNames();
      if (store.events.length || store.away.length) {
        if (known.length && !store.settings.pitchers.length) await store.save([{ id: 'settings', kind: 'settings', data: { ...store.settings, pitchers: known } }]);
        return;
      }
      const [events, away] = [await db.schedule.toArray(), await db.away.toArray()];
      if (!events.length && !away.length && !known.length) return;
      let settings = {};
      try { settings = JSON.parse(localStorage.getItem('schedule.settings') ?? '{}'); } catch { /* start fresh */ }
      // Untouched built days are left out: building again gives them their full plans.
      await store.save([
        { id: 'settings', kind: 'settings', data: { ...settings, pitchers: known } },
        ...away.map((a) => ({ id: a.id, kind: 'away' as const, data: a })),
        ...events.filter((e) => !e.built).map((e) => ({ id: e.id, kind: 'event' as const, data: e })),
      ]);
    })();
  }, [store]);
}

/** Pitchers on this phone as first name and last initial, for taking turns. A second Sam R. becomes Sam R. 2. */
async function pitcherNames(): Promise<string[]> {
  const seen = new Map<string, number>();
  return (await db.athletes.toArray()).filter((a) => !a.archived && !a.staff).map(shortName).sort((a, b) => a.localeCompare(b)).map((n) => {
    const k = (seen.get(n) ?? 0) + 1;
    seen.set(n, k);
    return k > 1 ? `${n} ${k}` : n;
  });
}

