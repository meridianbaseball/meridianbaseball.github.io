import { useEffect, useState, type ReactNode } from 'react';
import { teamSchedule } from '../lib/playerApp';
import { awayLine, timeLine, type Away, type SchedEvent, type SharedSchedule } from '../lib/schedule';

type Shown = SharedSchedule['events'][number];
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
export const KIND_LABEL: Record<SchedEvent['kind'], string> = { open: 'Offseason', practice: 'Practice', game: 'Game', date: 'Date' };

/** Loads the shared schedule and keeps the last copy on the phone, so it opens with no signal. */
export function useTeamSchedule(kind: 'player' | 'staff'): { data: SharedSchedule | null; loading: boolean } {
  const KEY = `schedule.copy.${kind}`;
  const [data, setData] = useState<SharedSchedule | null>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    const load = () => teamSchedule(kind).then((d) => {
      if (!live) return;
      setData(d);
      if (d) localStorage.setItem(KEY, JSON.stringify(d)); else localStorage.removeItem(KEY);
    }, () => undefined).finally(() => { if (live) setLoading(false); });
    void load();
    const on = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', on);
    return () => { live = false; document.removeEventListener('visibilitychange', on); };
  }, [kind, KEY]);
  return { data, loading };
}

/** Days with everything on them, by month. The coach's phone passes `extra` to add its own lines and buttons. */
export function ScheduleDays({ events, away, today, onPick, extra }: { events: Shown[]; away: Array<Omit<Away, 'id'>>; today: string; onPick?: (id: string) => void; extra?: (id: string) => ReactNode }) {
  const [past, setPast] = useState(false);
  const shown = events.filter((e) => past || e.date >= today);
  const older = events.length - events.filter((e) => e.date >= today).length;
  const months = [...new Set(shown.map((e) => e.date.slice(0, 7)))];
  return (
    <>
      {older > 0 && <button className="btn ghost" onClick={() => setPast(!past)}>{past ? 'Hide past days' : `Show past days (${older})`}</button>}
      {months.map((m) => (
        <section key={m} className="sched-month">
          <h2>{fmt(`${m}-15`, { month: 'long', year: 'numeric' })}</h2>
          {[...new Set(shown.filter((e) => e.date.startsWith(m)).map((e) => e.date))].map((d) => {
            const outToday = away.filter((a) => d >= a.from && d <= a.to);
            return (
              <div key={d} className={`sched-day ${d === today ? 'now' : ''}`}>
                <div className="sched-date"><span>{fmt(d, { weekday: 'short' })}</span><strong>{at(d).getUTCDate()}</strong></div>
                <div className="sched-items">
                  {shown.filter((e) => e.date === d).map((e) => {
                    const inner = (
                      <>
                        <span className="sched-top"><strong>{e.title}</strong>{e.level !== 'All' && <span className="pill">{e.level}</span>}</span>
                        <span className="hint">{[timeLine(e), e.place].filter(Boolean).join(' · ')}</span>
                        {e.plan && <span className="sched-plan">{e.plan}</span>}
                      </>
                    );
                    return (
                      <div key={e.id} className={`sched-item k-${e.kind}`}>
                        {onPick ? <button className="sched-tap" onClick={() => onPick(e.id)}>{inner}</button> : <div className="sched-tap">{inner}</div>}
                        {extra?.(e.id)}
                      </div>
                    );
                  })}
                  {outToday.map((a) => <p key={a.who + a.from} className="sched-out">{a.who} out{a.freeBefore ? ` after ${timeLine({ start: a.freeBefore, end: '', kind: 'open' })}` : ''}</p>)}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}

/** Player app and coach view: read only. */
export function TeamSchedule({ data, loading, today }: { data: SharedSchedule | null; loading: boolean; today: string }) {
  if (!data) return <p className="hint">{loading ? 'Loading\u2026' : 'The schedule shows up here once Coach Rouse shares it.'}</p>;
  const out = data.away.filter((a) => a.to >= today);
  return (
    <>
      {out.length > 0 && <section className="panel"><h2>Coaches out</h2>{out.map((a) => <p key={a.who + a.from} className="away-line">{awayLine(a)}</p>)}</section>}
      <ScheduleDays events={data.events} away={data.away} today={today} />
    </>
  );
}

/** One line on Today: the next thing on the schedule. */
export function NextUp({ data, today, onOpen }: { data: SharedSchedule | null; today: string; onOpen: () => void }) {
  const next = data?.events.find((e) => e.kind !== 'date' && e.date >= today);
  if (!next) return null;
  const when = next.date === today ? 'Today' : fmt(next.date, { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <button className="panel next-up" onClick={onOpen}>
      <span className="hint">Next up</span>
      <strong>{when}{next.start ? `, ${timeLine({ ...next, end: '' })}` : ''}</strong>
      <span>{next.kind === 'game' ? `${next.level} ${next.title}` : next.title}</span>
    </button>
  );
}
