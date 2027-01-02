import { useEffect, useState } from 'react';
import { teamSchedule } from '../lib/playerApp';
import { awayLine, timeLine, type Away, type SchedEvent, type SharedSchedule } from '../lib/schedule';

type Shown = SharedSchedule['events'][number];
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
export const KIND_LABEL: Record<SchedEvent['kind'], string> = { open: 'Open throwing', lesson: 'Pitching group', practice: 'Practice', game: 'Game', date: 'Date' };

/** Loads the shared schedule and keeps the last copy on the phone, so it opens with no signal. */
export function useTeamSchedule(kind: 'player' | 'coach'): { data: SharedSchedule | null; loading: boolean } {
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

/** Days with everything on them, by month. */
export function ScheduleDays({ events, away, today }: { events: Shown[]; away: Array<Omit<Away, 'id'>>; today: string }) {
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
                        <span className="sched-top"><strong>{e.title}</strong>{e.mine ? <span className="pill warn">Your time</span> : e.level !== 'All' ? <span className="pill">{e.level}</span> : e.who === 'team' ? <span className="pill">Whole team</span> : null}</span>
                        <span className="hint">{[timeLine(e), e.place].filter(Boolean).join(' · ')}</span>
                        {(e.blocks ?? []).length > 0 ? (
                          <details className="sched-more"><summary>{e.plan || 'The plan'}</summary><ol>{e.blocks!.map((b, i) => <li key={i}><strong>{b.min} min {b.title}</strong> {b.detail}</li>)}</ol></details>
                        ) : e.plan && <span className="sched-plan">{e.plan}</span>}
                      </>
                    );
                    return (
                      <div key={e.id} className={`sched-item k-${e.kind}`}>
                        <div className="sched-tap">{inner}</div>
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

/** Player app: read only. */
export function TeamSchedule({ data, loading, today }: { data: SharedSchedule | null; loading: boolean; today: string }) {
  const [show, setShow] = useState<'all' | 'game' | 'practice'>('all');
  if (!data) return <p className="hint">{loading ? 'Loading\u2026' : 'The schedule shows up here once your coaches share it.'}</p>;
  const out = data.away.filter((a) => a.to >= today);
  const events = data.events.filter((e) => show === 'all' || (show === 'game' ? e.kind === 'game' : e.kind !== 'game' && e.kind !== 'date'));
  return (
    <>
      {(data.myGroups ?? []).length > 0 && <section className="panel" aria-label="Your groups"><h2>Your groups</h2>{data.myGroups!.map((g) => <p key={g.title}><strong>{g.title}</strong>{g.lead && `, ${g.lead}`}</p>)}</section>}
      {out.length > 0 && <section className="panel"><h2>Coaches out</h2>{out.map((a) => <p key={a.who + a.from} className="away-line">{awayLine(a)}</p>)}</section>}
      <div className="chips types" role="group" aria-label="Show">
        {([['all', 'All'], ['game', 'Games'], ['practice', 'Practice']] as const).map(([v, label]) => <button key={v} className={`chip ${v === show ? 'on' : ''}`} aria-pressed={v === show} onClick={() => setShow(v)}>{label}</button>)}
      </div>
      <ScheduleDays events={events} away={data.away} today={today} />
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
      <span>{next.mine ? 'Your time: ' : ''}{next.kind === 'game' ? `${next.level} ${next.title}` : next.title}</span>
      {next.kind === 'practice' && next.who === 'team' && (data?.myGroups ?? []).map((g) => <span key={g.title}>{g.title}</span>)}
    </button>
  );
}
