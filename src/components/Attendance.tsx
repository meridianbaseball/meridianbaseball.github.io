// Attendance: he taps "I'm here", a coach takes roll, and once official practice starts everyone sees the list.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from '../lib/playerApp';
import { checkMeIn, clearMark, expected, loadCame, loadMarks, myMarks, mySessions, official, saveMarks, sessions, tally, type CameRow, type Mark, type Mate, type Status } from '../lib/attendance';
import { FIRST_PRACTICE, eventLabel, timeLine, type SchedEvent, type SharedSchedule } from '../lib/schedule';

type Get = () => Promise<SupabaseClient>;
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function AttendanceCoach({ events, ids, today, getClient }: { events: SchedEvent[]; ids?: Record<string, string>; today: string; getClient: Get }) {
  const [d, setD] = useState<{ people: Mate[]; marks: Mark[] } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');
  const [team, setTeam] = useState(today >= FIRST_PRACTICE);
  const load = useCallback(async () => {
    try {
      const sb = await getClient();
      const [people, marks] = await Promise.all([sb.from('players').select('id, local_id, first_name, last_name, positions, staff').eq('active', true).order('first_name').then(must), loadMarks(sb)]);
      setD({ people: (people as Array<Mate & { staff?: boolean }>).filter((p) => !p.staff), marks });
      setError('');
    } catch { setError('Attendance didn\u2019t load. Check your connection.'); }
  }, [getClient]);
  async function run(f: (sb: SupabaseClient) => Promise<void>) {
    setBusy(true);
    try { await f(await getClient()); await load(); } catch { setError('That didn\u2019t save. Try again.'); } finally { setBusy(false); }
  }
  const list = sessions(events, today);
  const e = list.find((x) => x.id === pick) ?? list[0];
  const chip = (on: boolean, label: string, go: () => void, name?: string) => <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} aria-label={name} disabled={busy} onClick={go}>{label}</button>;
  function body() {
    if (!d) return error ? null : <p className="hint">Loading&hellip;</p>;
    if (!d.people.length) return <p className="hint">Players show up here once they have logins.</p>;
    if (!e) return <p className="hint">Nothing on the schedule yet. Roll opens on the day of a practice.</p>;
    const roll = official(e);
    const who = expected(e, d.people, ids);
    const markOf = (p: Mate) => d.marks.find((m) => m.player_id === p.id && m.event_id === e.id);
    const row = (p: Mate, status: Status): Mark => ({ player_id: p.id, event_id: e.id, day: e.date, kind: e.kind as Mark['kind'], status, by_coach: true });
    const set = (p: Mate, status: Status) => void run((sb) => (markOf(p)?.status === status ? clearMark(sb, p.id, e.id) : saveMarks(sb, [row(p, status)])));
    const left = who.filter((p) => !markOf(p));
    const board = tally(d.people, d.marks, team);
    return (
      <>
        <label>Session<select value={e.id} onChange={(x) => setPick(x.target.value)}>{list.slice(0, 40).map((x) => <option key={x.id} value={x.id}>{dayName(x.date)}, {eventLabel(x)}{x.start ? ` ${timeLine({ ...x, end: '' })}` : ''}</option>)}</select></label>
        <p>{who.filter((p) => markOf(p)?.status === 'here').length} here</p>
        <ul className="log-list" aria-label="Roll">{who.map((p) => {
          const m = markOf(p);
          const name = `${p.first_name} ${p.last_name}`;
          return <li key={p.id}><span>{name}{m && !m.by_coach && <span className="hint"> checked himself in</span>}</span><span className="chips roll">{chip(m?.status === 'here', 'Here', () => set(p, 'here'), `${name} here`)}{roll && <>{chip(m?.status === 'excused', 'Excused', () => set(p, 'excused'), `${name} excused`)}{chip(m?.status === 'out', 'Out', () => set(p, 'out'), `${name} out`)}</>}</span></li>;
        })}</ul>
        {roll ? <>{e.level === 'All' && left.length > 0 && <button className="btn" disabled={busy} onClick={() => void run((sb) => saveMarks(sb, left.map((p) => row(p, 'out'))))}>Mark the other {left.length} out</button>}{e.level !== 'All' && <p className="hint">This is {e.level} only. Tap Out just for {e.level} players who missed it.</p>}<p className="hint">Hurt, sick, family or another school sport is Excused. It never counts against him, and no reason is saved.</p></>
          : <p className="hint">Nobody has to come to this one, so it only keeps who came.</p>}
        <h2>Who is coming</h2>
        <div className="chips" role="group" aria-label="Count">{chip(!team, 'Voluntary', () => setTeam(false))}{chip(team, 'Team practices', () => setTeam(true))}</div>
        <ol className="log-list" aria-label="Who is coming">{board.map(({ p, came, of }) => <li key={p.id}><span>{p.first_name} {p.last_name}</span><span>{team ? (of ? `${came} of ${of}` : 'None yet') : came}</span></li>)}</ol>
        <p className="hint">{team ? 'Players see this list too, from Feb 26 on.' : 'Coaches only.'}</p>
      </>
    );
  }
  return (
    <details className="panel fold attendance" onToggle={(x) => { if (x.currentTarget.open && !d) void load(); }}>
      <summary><span className="fold-title">Attendance</span></summary>
      <div className="fold-body">{error && <p className="error" role="alert">{error}</p>}{body()}</div>
    </details>
  );
}

/** On Today, on a day with a practice. */
export function ImHere({ sched, playerId, today, getClient }: { sched: SharedSchedule | null; playerId: string; today: string; getClient: Get }) {
  const mine = mySessions(sched, today);
  const some = mine.length > 0;
  const [done, setDone] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => setDone(await myMarks(await getClient(), playerId, today)), [getClient, playerId, today]);
  useEffect(() => { if (some) load().catch(() => setDone([])); }, [some, load]);
  if (!some || !done) return null;
  return (
    <section className="panel" aria-label="Check in">
      {mine.map((e) => done.includes(e.id) ? <p key={e.id}><strong>You&rsquo;re checked in:</strong> {eventLabel(e)}</p> : (
        <button key={e.id} className="btn big" onClick={() => {
          setError('');
          getClient().then((sb) => checkMeIn(sb, playerId, e)).then(() => setDone((x) => [...(x ?? []), e.id]), () => load().catch(() => undefined).then(() => setError('That didn\u2019t save. Try again, or tell a coach.')));
        }}>I&rsquo;m here: {eventLabel(e)}</button>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

/** On his Schedule tab, once official practices have a roll. */
export function CameBoard({ getClient }: { getClient: Get }) {
  const [rows, setRows] = useState<CameRow[]>([]);
  useEffect(() => { let live = true; getClient().then(loadCame).then((x) => { if (live) setRows(x); }, () => undefined); return () => { live = false; }; }, [getClient]);
  if (!rows.length) return null;
  return (
    <details className="panel fold"><summary><span className="fold-title">Who is coming to practice</span></summary>
      <div className="fold-body"><ol className="log-list">{rows.map((x, i) => <li key={i}><span>{x.me ? <strong>{x.name} (you)</strong> : x.name}</span><span>{x.came} of {x.of}</span></li>)}</ol><p className="hint">Excused days don&rsquo;t count.</p></div>
    </details>
  );
}
