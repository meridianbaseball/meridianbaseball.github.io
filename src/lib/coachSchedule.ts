// The shared team schedule on the coach phone: team throwing days and two-player turns, read once per visit.
// Nothing when the coach login is off; then the usual Wednesday and Saturday practice days are used.
import { useEffect, useState } from 'react';
import { ensureCoach, playerAppOn } from './playerApp';
import type { SchedEvent } from './schedule';

const KEY = 'schedule.copy.coachEvents';

export function useCoachEvents(): SchedEvent[] {
  const [events, setEvents] = useState<SchedEvent[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } });
  useEffect(() => {
    if (!playerAppOn()) return;
    let live = true;
    void (async () => {
      try {
        const sb = await ensureCoach();
        const { data, error } = await sb.from('schedule_items').select('data').eq('kind', 'event').limit(1000);
        if (error || !live) return;
        const list = (data ?? []).map((r) => (r as { data: SchedEvent }).data).filter((e) => e && e.date);
        setEvents(list);
        localStorage.setItem(KEY, JSON.stringify(list));
      } catch { /* keep the last copy */ }
    })();
    return () => { live = false; };
  }, []);
  return events;
}

/** Team throwing days: open throwing sessions with bullpens in the plan, the same rule the player app uses. */
export function throwDates(events: readonly SchedEvent[]): Set<string> | null {
  const d = new Set(events.filter((e) => e.kind === 'open' && /bullpen/i.test(e.plan)).map((e) => e.date));
  return d.size ? d : null;
}

/** The pitching groups a coach put him in, by date. */
export function turnsFor(events: readonly SchedEvent[], name: string): Map<string, SchedEvent> {
  const m = new Map<string, SchedEvent>();
  for (const e of events) if (e.part !== 'hit' && (e.players ?? []).includes(name)) m.set(e.date, e);
  return m;
}
