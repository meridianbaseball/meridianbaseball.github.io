// Attendance: he taps "I'm here", anything a coach entered for him that day counts on its own, a coach taps the rest, and once official practice starts everyone sees the list.
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db, displayName } from '../db';
import { dayCounts, groupLine, groupsBy, type By, autoHere, boiseTime, checkInOpen, checkMeIn, clearMark, expected, loadCame, loadMarks, markFor, myMarks, mySessions, official, saveMarks, seenAt, seenFrom, sessionNow, sessions, tally, type CameRow, type Mark, type Mate, type Seen, type Status } from '../lib/attendance';
import { FIRST_PRACTICE, eventLabel, timeLine, type SchedEvent, type SharedSchedule } from '../lib/schedule';
import { useCoachEvents } from '../lib/coachSchedule';
import { boiseDate } from '../lib/bullpen';
import { playerAppOn } from '../lib/playerApp';
import { navigate } from './common';

type Get = () => Promise<SupabaseClient>;
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const label = (e: SchedEvent) => `${eventLabel(e)}${e.start ? ` ${timeLine({ ...e, end: '' })}` : ''}`;

/** Everyone on the roster, and the days a coach charted or tested each of them. */
function useRoster(): { people: Mate[]; seen: Seen[] } | undefined {
  return useLiveQuery(async () => {
    const [all, cards, pitches, tests, arm, checks, throws] = await Promise.all([db.athletes.toArray(), db.sessions.toArray(), db.pitches.toArray(), db.tests.toArray(), db.armTests.toArray(), db.checkins.toArray(), db.otherThrows.toArray()]);
    return {
      people: all.filter((a) => !a.archived && !a.staff).sort((a, b) => displayName(a).localeCompare(displayName(b))),
      seen: seenFrom(cards, new Set(pitches.map((p) => p.sessionId)), [...tests, ...arm], [...checks, ...throws]),
    };
  }, []);
}

export function AttendanceCoach({ events, ids = {}, today, getClient, onStart, time = boiseTime }: { /** Puts today on the schedule, for a day nobody planned. */ onStart?: () => Promise<void>; events: SchedEvent[]; ids?: Record<string, string>; today: string; getClient: Get; time?: () => string }) {
  const roster = useRoster();
  const [marks, setMarks] = useState<Mark[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState('');
  const [team, setTeam] = useState(today >= FIRST_PRACTICE);
  const [view, setView] = useState<'player' | By | 'day'>('player');
  const list = sessions(events, today);
  const auto = useRef({ list, ids, roster });
  auto.current = { list, ids, roster };
  const ready = !!roster;
  const load = useCallback(async () => {
    try {
      const sb = await getClient();
      let got = await loadMarks(sb);
      const now = auto.current;
      const add = now.roster ? autoHere(now.list, now.roster.people, now.ids, got, now.roster.seen) : [];
      if (add.length) { await saveMarks(sb, add, true); got = await loadMarks(sb); }
      setMarks(got);
      setError('');
    } catch { setError('Attendance didn\u2019t load. Check your connection.'); }
  }, [getClient]);
  // Players check themselves in while this is open, so it keeps itself fresh.
  useEffect(() => {
    if (!ready) return;
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 10000);
    return () => clearInterval(t);
  }, [ready, load, list.length]);
  async function run(f: (sb: SupabaseClient) => Promise<void>) {
    setBusy(true);
    try { await f(await getClient()); await load(); } catch { setError('That didn\u2019t save. Try again.'); } finally { setBusy(false); }
  }
  const e = list.find((x) => x.id === pick) ?? sessionNow(list, today, time());
  const startToday = onStart && !list.some((x) => x.date === today) && (
    <button className="btn primary big" disabled={busy} onClick={() => { setPick(''); setBusy(true); void onStart().finally(() => setBusy(false)); }}>Take roll for today</button>
  );
  const chip = (on: boolean, text: string, go: () => void, name?: string) => <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} aria-label={name} disabled={busy} onClick={go}>{text}</button>;
  if (!roster || !marks) return error ? <p className="error" role="alert">{error}</p> : <p className="hint">Loading&hellip;</p>;
  const { people, seen } = roster;
  if (!people.length) return <p className="hint">Add players on the Roster tab first.</p>;
  const days = dayCounts(people, marks, team, list, ids);
  const names = new Map(list.map((x) => [x.id, label(x)]));
  const rows = (of: Mate[]) => tally(of, marks, team).map(({ p, came, of: n }) => <li key={p.id}><span>{displayName(p)}</span><span>{team ? (n ? `${came} of ${n}` : 'None yet') : came}</span></li>);
  function roll() {
    if (!e) return <p className="hint">{startToday ? 'Nothing is on the schedule today. Tap to take roll anyway.' : 'Roll opens on the day of a practice. Nothing on the schedule has happened yet.'}</p>;
    const counts = official(e);
    const who = expected(e, people, ids);
    const markOf = (p: Mate) => marks!.find((m) => m.who === p.id && m.event_id === e.id);
    const set = (p: Mate, status: Status) => void run((sb) => (markOf(p)?.status === status ? clearMark(sb, p.id, e.id) : saveMarks(sb, [markFor(e, p.id, status)])));
    const all = (left: Mate[], status: Status) => void run((sb) => saveMarks(sb, left.map((p) => markFor(e, p.id, status)), true));
    const left = who.filter((p) => !markOf(p));
    const others = people.filter((p) => !who.includes(p));
    const extra = others.filter((p) => markOf(p));
    const noTeam = e.level !== 'All' ? people.filter((p) => !p.level).length : 0;
    const line = (p: Mate) => {
      const m = markOf(p);
      const name = displayName(p);
      const how = m?.status !== 'here' ? '' : !m.by_coach ? 'checked himself in' : seenAt(e, p.id, seen, list) ? 'in the app that day' : '';
      return <li key={p.id}><span>{name}{how && <span className="hint how">{how}</span>}</span><span className="chips roll">{chip(m?.status === 'here', 'Here', () => set(p, 'here'), `${name} here`)}{counts && <>{chip(m?.status === 'excused', 'Excused', () => set(p, 'excused'), `${name} excused`)}{chip(m?.status === 'out', 'Out', () => set(p, 'out'), `${name} out`)}</>}</span></li>;
    };
    const here = [...who, ...extra].filter((p) => markOf(p)?.status === 'here').length;
    return (
      <>
        <p className="roll-count"><strong>{here}</strong> here{left.length > 0 && <span className="hint"> {left.length} not marked</span>}</p>
        {left.length > 0 && <div className="add-row two-up">
          <button className="btn primary" disabled={busy} onClick={() => all(left, 'here')}>{left.length === who.length ? 'Everyone is here' : `Other ${left.length} here`}</button>
          {counts && <button className="btn" disabled={busy} onClick={() => all(left, 'out')}>{left.length === who.length ? 'Everyone is out' : `Other ${left.length} out`}</button>}
        </div>}
        {!who.length && <p className="hint">{e.level !== 'All' ? `Nobody is on ${e.level} yet. Pick players under More, Varsity, JV and freshman.` : 'Nobody is in this group.'}</p>}
        <ul className="log-list" aria-label="Roll">{[...who, ...extra].map(line)}</ul>
        {noTeam > 0 && who.length > 0 && <p className="hint">{noTeam} {noTeam === 1 ? 'player has' : 'players have'} no team picked, so {noTeam === 1 ? 'he is' : 'they are'} under Someone else came.</p>}
        {others.length > extra.length && <details className="more-rules"><summary>Someone else came</summary><ul className="log-list" aria-label="Others">{others.filter((p) => !markOf(p)).map((p) => <li key={p.id}><span>{displayName(p)}</span><span className="chips roll">{chip(false, 'Here', () => set(p, 'here'), `${displayName(p)} here`)}</span></li>)}</ul></details>}
        <p className="hint">{counts ? 'Hurt, sick, family or another school sport is Excused. It never counts against him, and no reason is saved.' : 'Nobody has to come to this one, so it only keeps who came.'}</p>
      </>
    );
  }
  return (
    <div className="attendance">
      {error && <p className="error" role="alert">{error}</p>}
      <section className="panel" aria-label="Roll call">
        <h2>Roll call</h2>
        {startToday}
        {e && <label>Session<select value={e.id} onChange={(x) => setPick(x.target.value)}>{list.slice(0, 60).map((x) => <option key={x.id} value={x.id}>{x.date === today ? 'Today' : dayName(x.date)}, {label(x)}</option>)}</select></label>}
        {roll()}
      </section>
      <section className="panel" aria-label="Totals">
        <h2>Who is coming</h2>
        <div className="chips" role="group" aria-label="Count">{chip(!team, 'Voluntary', () => setTeam(false))}{chip(team, 'Team practices', () => setTeam(true))}</div>
        <p>{days.length ? <><strong>{groupLine(people.length, days, team)}</strong> over {days.length} {team ? (days.length === 1 ? 'practice' : 'practices') : (days.length === 1 ? 'workout' : 'workouts')}</> : 'Nothing counted yet.'}</p>
        <div className="chips" role="group" aria-label="Break down by">{([['player', 'Player'], ['team', 'Team'], ['grade', 'Grade'], ['side', 'Position'], ['day', 'Day']] as const).map(([v, t]) => <span key={v}>{chip(view === v, t, () => setView(v), `By ${t.toLowerCase()}`)}</span>)}</div>
        {view === 'player' && <ol className="log-list" aria-label="Who is coming">{rows(people)}</ol>}
        {view === 'day' && <ul className="log-list" aria-label="By day">{days.map((d) => <li key={d.id}><span>{dayName(d.day)}{names.has(d.id) && <span className="hint how">{names.get(d.id)}</span>}</span><span>{team ? `${d.came} of ${d.of}` : `${d.came} came`}</span></li>)}</ul>}
        {view !== 'player' && view !== 'day' && groupsBy(people, view).map((g) => (
          <details key={`${view}${g.name}`} className="fold att-group"><summary><span>{g.name}</span><strong>{groupLine(g.people.length, dayCounts(g.people, marks, team, list, ids), team)}</strong></summary><ol className="log-list" aria-label={g.name}>{rows(g.people)}</ol></details>
        ))}
        {view === 'side' && <p className="hint">A two-way player counts in both.</p>}
        <p className="hint">{team ? 'Excused days don\u2019t count. Players with a login see the list by player too, from Feb 26 on.' : 'Coaches only. These days are voluntary, so this counts who came and never who missed.'}</p>
      </section>
    </div>
  );
}

/** On the Roster tab: one tap to roll. */
export function TodayRoll() {
  const today = boiseDate();
  const e = sessionNow(sessions(useCoachEvents(), today).filter((x) => x.date === today), today, boiseTime());
  if (!e) return playerAppOn() ? <p><button className="btn" onClick={() => navigate('/attendance')}>Attendance</button></p> : null;
  return <button className="panel next-up" onClick={() => navigate('/attendance')}><span className="hint">Today</span><strong>{label(e)}</strong><span>Roll call</span></button>;
}

/** On Today, on a day with a practice. */
export function ImHere({ sched, playerId, today, getClient, time = boiseTime }: { time?: () => string; sched: SharedSchedule | null; playerId: string; today: string; getClient: Get }) {
  const mine = mySessions(sched, today);
  const some = mine.length > 0;
  const [done, setDone] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  const load = useCallback(async () => setDone(await myMarks(await getClient(), playerId, today)), [getClient, playerId, today]);
  useEffect(() => { if (some) load().catch(() => setDone([])); }, [some, load]);
  if (!some || !done) return null;
  const now = time();
  const show = mine.filter((e) => done.includes(e.id) || checkInOpen(e, now) !== 'over');
  if (!show.length) return null;
  return (
    <section className="panel" aria-label="Check in">
      {show.map((e) => {
        if (done.includes(e.id)) return <p key={e.id}><strong>You&rsquo;re checked in:</strong> {eventLabel(e)}</p>;
        const open = checkInOpen(e, now);
        if (typeof open === 'object') return <p key={e.id} className="hint">{eventLabel(e)}: check in here from {open.opens}.</p>;
        return (
        <button key={e.id} className="btn big" onClick={() => {
          setError('');
          getClient().then((sb) => checkMeIn(sb, playerId, e)).then(() => setDone((x) => [...(x ?? []), e.id]), () => load().catch(() => undefined).then(() => setError('That didn\u2019t save. Try again, or tell a coach.')));
        }}>I&rsquo;m here: {eventLabel(e)}</button>
        );
      })}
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
