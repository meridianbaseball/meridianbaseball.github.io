// One pitcher, at a glance: his week (the same plan his app shows), his strength goals, then his records.
// Editing his details is one tap away. Nothing here is a clearance; pain and holds always come first.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, displayName } from '../db';
import { Photo, navigate } from '../components/common';
import { BullpenHistory } from '../components/BullpenHistory';
import { PlayerAppPanel } from '../components/PlayerApp';
import { TestHistory } from './TestDay';
import { ReadinessBar, loadOne, onThrowDays } from './Readiness';
import { boiseDate, prettyDate } from '../lib/bullpen';
import { gradeFromGradYear, GRADES } from '../lib/grade';
import { goalsFor } from '../lib/strengthGoals';
import { throwDates, turnsFor, useCoachEvents } from '../lib/coachSchedule';
import { clock } from '../lib/schedule';
import { shortName } from '../lib/sync';
import { ROLE_LABEL, planForRole, schedule } from '../plan/cycle';
import { feelFromCheckIn, type Feel } from '../plan/plans';
import { PlanView } from '../plan/PlanPage';

export function PitcherPage({ id }: { id: string }) {
  const today = boiseDate();
  const events = useCoachEvents();
  const [pick, setPick] = useState(0);
  const data = useLiveQuery(async () => {
    const a = await db.athletes.get(id);
    if (!a) return null;
    const [sessions, checkins, concerns, tests, depth] = await Promise.all([
      db.sessions.where('athleteId').equals(id).toArray(),
      db.checkins.where('athleteId').equals(id).toArray(),
      db.concerns.where('athleteId').equals(id).toArray(),
      db.tests.where('athleteId').equals(id).toArray(),
      db.depth.get('main'),
    ]);
    const lastBullpen = sessions.map((s) => s.date).filter((d) => d < today).sort().pop() ?? null;
    const todays = checkins.filter((c) => c.date === today && c.timing !== 'after').sort((x, y) => x.at.localeCompare(y.at)).pop() ?? null;
    const hold = concerns.some((c) => c.blocking && !c.resolvedAt);
    const painToday = !!todays && (todays.flag === 'pain' || todays.flag === 'restriction' || todays.armFeel === 'pain' || todays.restriction === 'yes');
    const feel: Feel = hold || painToday ? 'pain' : todays ? feelFromCheckIn(todays.armScale ?? null, '') : 'good';
    const weighed = tests.filter((t) => t.weightLb).sort((x, y) => y.date.localeCompare(x.date))[0] ?? null;
    const arm = checkins.filter((c) => typeof c.armScale === 'number' || c.flag).sort((x, y) => y.at.localeCompare(x.at));
    const ready = await loadOne(a, today, depth);
    return { a, lastBullpen, todays, hold, feel, weighed, arm, ready };
  }, [id, today]);

  if (data === undefined) return <p className="hint">Loading.</p>;
  if (data === null) return <p className="empty">Pitcher not found. <a href="#/roster">Back to roster</a></p>;
  const { a, lastBullpen, todays, hold, feel, weighed, arm, ready } = data;
  const dates = throwDates(events);
  const turns = turnsFor(events, shortName(a));
  const days = schedule(today, lastBullpen, undefined, 7, dates);
  const sel = days[Math.min(pick, days.length - 1)];
  const dayFeel: Feel = pick === 0 ? feel : 'good';
  const plan = planForRole(dayFeel, sel.role);
  const turn = turns.get(sel.date);
  const grade = gradeFromGradYear(a.gradYear);
  const gradeLabel = GRADES.find(([n]) => n === grade)?.[1];
  const r = onThrowDays(ready.r, dates);
  const label = (d: string, i: number) => (i === 0 ? 'Today' : new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }));

  return (
    <div>
      <header className="page-head">
        <button className="btn ghost" onClick={() => navigate('/roster')}>Roster</button>
        <button className="btn" onClick={() => navigate(`/athlete/${encodeURIComponent(id)}/edit`)}>Edit</button>
      </header>
      <div className="row pitcher-head">
        <Photo athlete={a} size={64} />
        <div>
          <h1>{displayName(a)}</h1>
          <p className="hint">{[gradeLabel, a.level !== gradeLabel ? a.level : '', a.throws === 'L' ? 'Left' : a.throws === 'R' ? 'Right' : '', a.jersey ? `#${a.jersey}` : ''].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {a.staff && <p className="tag">Coach profile: kept out of the roster, rankings and depth chart</p>}

      <section aria-label="His week">
        <h2>His week</h2>
        <p className="hint">The same plan his app shows him: arm care and workouts by day, built from the team schedule.</p>
        <div className="cycle" role="tablist" aria-label="His week">
          {days.map((d, i) => (
            <button key={d.date} role="tab" aria-selected={i === pick} className={`cycle-day ${i === pick ? 'on' : ''} role-${d.role}`} onClick={() => setPick(i)}>
              <span className="cycle-when">{label(d.date, i)}</span>
              <span className="cycle-what">{ROLE_LABEL[d.role]}</span>
            </button>
          ))}
        </div>
        <p className="hint">
          {pick > 0 ? 'If his arm feels good that day.'
            : hold ? 'Open hold: no throwing until it is cleared.'
              : todays ? `Checked in today${typeof todays.armScale === 'number' ? `: ${todays.armScale} of 10` : ''}.`
                : 'No check-in yet today, so this is the plan for an arm that feels good.'}
        </p>
        {turn && dayFeel !== 'pain' && <p className="panel throw-line"><strong>Two at a time{turn.start ? ` at ${clock(turn.start)}` : ''}{turn.lead ? ` with ${turn.lead}` : ''}.</strong></p>}
        <PlanView plan={plan} feel={dayFeel} day={null} onReset={() => setPick(0)} resetLabel="Back to today" hideReset quiet />
      </section>

      <section className="panel private">
        <h2>Strength goals</h2>
        {weighed?.weightLb ? (
          <>
            <p className="hint">From his {weighed.weightLb} lb on {prettyDate(weighed.date)}: each level&rsquo;s ratio times his body weight. Squat and trap bar are estimated maxes. Same lifts for everyone; the strength coach places him at a level and signs off on form before he moves up. Draft levels, coach only.</p>
            <table className="table goals">
              <thead><tr><th>Level</th><th>Squat</th><th>Trap bar</th><th>Chin-ups</th><th>Push-ups</th></tr></thead>
              <tbody>
                {goalsFor(weighed.weightLb).map((g) => (
                  <tr key={g.level.n}><td><strong>{g.level.n} {g.level.name}</strong><div className="hint">{g.level.trainingAge}</div></td><td>{g.squat}</td><td>{g.trapBar}</td><td>{g.chinUps}</td><td>{g.pushUps}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p>His goals show here once Test day has his body weight. <a href={`#/tests?p=${encodeURIComponent(id)}`}>Enter it on Test day</a></p>
        )}
      </section>

      <PlayerAppPanel athlete={a} />
      <BullpenHistory athleteId={id} />

      {arm.length > 0 && (
        <section className="panel private">
          <h2>Arm check-ins</h2>
          <p className="hint">His own 0 to 10 number, newest first. For spotting trends with him, not a clearance or a diagnosis.</p>
          <table className="table arm-history">
            <tbody>
              {arm.slice(0, 30).map((c) => (
                <tr key={c.id}>
                  <td>{prettyDate(c.date)}</td>
                  <td><strong>{c.armScale ?? '\u2013'}</strong> <span className="armbar" style={{ width: `${(c.armScale ?? 0) * 8}px` }} /></td>
                  <td>{[...(c.areas ?? []), c.flag === 'pain' ? 'pain reported' : c.flag === 'restriction' ? 'restriction' : ''].filter(Boolean).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <TestHistory athleteId={id} />

      {!a.staff && (
        <section className="panel">
          <h2>Game readiness <span className={`rstate ${r.state}`}>{r.headline}</span></h2>
          <ReadinessBar r={r} team={ready.team} />
          <p>Built to <strong>{r.built}</strong> of {r.target} pitches.{r.next ? ` Next outing: ${r.next.pitches} pitches, ${prettyDate(r.next.date)} at the earliest.` : ''}</p>
          <p><a href={`#/readiness/${encodeURIComponent(id)}`}>Details and add throwing</a></p>
        </section>
      )}
    </div>
  );
}
