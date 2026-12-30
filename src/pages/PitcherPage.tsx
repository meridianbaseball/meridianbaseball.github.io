// One pitcher, at a glance: his week (the same plan his app shows), his strength goals, then his records.
// Editing his details is one tap away. Nothing here is a clearance; pain and holds always come first.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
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
import { ROLE_LABEL, ROLE_SHORT, planForRole, schedule } from '../plan/cycle';
import { feelFromCheckIn, type Feel } from '../plan/plans';
import { PlanView } from '../plan/PlanPage';
import { armHealth } from '../lib/armHealth';
import { best } from '../lib/testDay';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { logs, type ArmCareLog } from '../lib/logs';
import { addDays } from '../plan/cycle';
import { penLine, rampFromRecords } from '../lib/ramp';
import { RampPanel } from '../components/RampPanel';
import { VideoContext, useVideos } from '../plan/videos';

const FASTBALL = /^(FB|Fastball|4-seam|2-seam)$/i;
/** Pitcher-seasons with every input before Meridian's own formula is fit (strength doc, "Building Meridian's own line"). */
export const LINE_NEEDS = 40;

/** What he ticked off in the player app, the last 7 days. Empty when the coach login is off or he has no login. */
function useDoneDays(athleteId: string, today: string): ArmCareLog[] | null {
  const [rows, setRows] = useState<ArmCareLog[] | null>(null);
  useEffect(() => {
    if (!playerAppOn()) return;
    let live = true;
    void (async () => {
      try {
        const sb = await ensureCoach();
        const { data } = await sb.from('players').select('id').eq('local_id', athleteId).maybeSingle();
        if (!data || !live) return;
        const r = await logs(sb).armCare([(data as { id: string }).id], addDays(today, -6));
        if (live) setRows(r);
      } catch { /* leave it out */ }
    })();
    return () => { live = false; };
  }, [athleteId, today]);
  return rows;
}

export function PitcherPage({ id }: { id: string }) {
  const today = boiseDate();
  const events = useCoachEvents();
  const doneDays = useDoneDays(id, today);
  const videos = useVideos(playerAppOn() ? ensureCoach : null);
  const [pick, setPick] = useState(0);
  const [playerView, setPlayerView] = useState(false);
  const data = useLiveQuery(async () => {
    const a = await db.athletes.get(id);
    if (!a) return null;
    const [sessions, checkins, concerns, tests, depth, pitches, allTests, allPitches, other] = await Promise.all([
      db.sessions.where('athleteId').equals(id).toArray(),
      db.checkins.where('athleteId').equals(id).toArray(),
      db.concerns.where('athleteId').equals(id).toArray(),
      db.tests.where('athleteId').equals(id).toArray(),
      db.depth.get('main'),
      db.pitches.where('athleteId').equals(id).toArray(),
      db.tests.toArray(),
      db.pitches.filter((x) => typeof x.mph === 'number' && FASTBALL.test(x.pitchType ?? '')).toArray(),
      db.otherThrows.where('athleteId').equals(id).toArray(),
    ]);
    const road = rampFromRecords(today, { sessions, other, checkins, concerns });
    const health = armHealth(checkins, concerns, today);
    const lastTest = (k: 'weightLb' | 'jump' | 'mb') => tests.filter((t) => (k === 'weightLb' ? t.weightLb : best(k === 'jump' ? t.jumpIn : t.mbThrowSide) !== null)).sort((x, y) => y.date.localeCompare(x.date))[0] ?? null;
    const topFb = pitches.filter((x) => typeof x.mph === 'number' && FASTBALL.test(x.pitchType ?? '')).reduce((m, x) => Math.max(m, x.mph as number), 0) || null;
    const wTest = lastTest('weightLb'); const jTest = lastTest('jump'); const mTest = lastTest('mb');
    const inputs = { weight: wTest?.weightLb ?? null, jump: jTest ? best(jTest.jumpIn) : null, mb: mTest ? best(mTest.mbThrowSide) : null, mbLb: mTest?.ballLb ?? null, topFb };
    const withFb = new Set(allPitches.map((x) => x.athleteId));
    const complete = new Set(allTests.filter((t) => t.weightLb && best(t.jumpIn) !== null && best(t.mbThrowSide) !== null && withFb.has(t.athleteId)).map((t) => t.athleteId)).size;
    const lastBullpen = sessions.map((s) => s.date).filter((d) => d < today).sort().pop() ?? null;
    const todays = checkins.filter((c) => c.date === today && c.timing !== 'after').sort((x, y) => x.at.localeCompare(y.at)).pop() ?? null;
    const hold = concerns.some((c) => c.blocking && !c.resolvedAt);
    const painToday = !!todays && (todays.flag === 'pain' || todays.flag === 'restriction' || todays.armFeel === 'pain' || todays.restriction === 'yes');
    const feel: Feel = hold || painToday ? 'pain' : todays ? feelFromCheckIn(todays.armScale ?? null, '') : 'good';
    const weighed = tests.filter((t) => t.weightLb).sort((x, y) => y.date.localeCompare(x.date))[0] ?? null;
    const arm = checkins.filter((c) => typeof c.armScale === 'number' || c.flag).sort((x, y) => y.at.localeCompare(x.at));
    const ready = await loadOne(a, today, depth);
    return { a, lastBullpen, todays, hold, feel, weighed, arm, ready, health, inputs, complete, road };
  }, [id, today]);

  if (data === undefined) return <p className="hint">Loading.</p>;
  if (data === null) return <p className="empty">Pitcher not found. <a href="#/roster">Back to roster</a></p>;
  const { a, lastBullpen, todays, hold, feel, weighed, arm, ready, health, inputs, complete, road } = data;
  const coach = !playerView;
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
  const label = (d: string, i: number) => (i === 0 ? 'Today' : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }));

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
      <div className="seg" role="group" aria-label="View">
        <button className={`seg-b ${coach ? 'on' : ''}`} aria-pressed={coach} onClick={() => setPlayerView(false)}>Coach view</button>
        <button className={`seg-b ${coach ? '' : 'on'}`} aria-pressed={!coach} onClick={() => setPlayerView(true)}>What he sees</button>
      </div>

      {!a.staff && <RampPanel r={road} topFb={inputs.topFb} />}

      <section aria-label="His week">
        <h2>His week</h2>
        <p className="hint">The same plan his app shows him: arm care and workouts by day, built from the team schedule.</p>
        <div className="cycle" role="tablist" aria-label="His week">
          {days.map((d, i) => (
            <button key={d.date} role="tab" aria-selected={i === pick} className={`cycle-day ${i === pick ? 'on' : ''} role-${d.role}`} onClick={() => setPick(i)}>
              <span className="cycle-when">{label(d.date, i)}</span>
              <span className="cycle-num">{Number(d.date.slice(8))}</span>
              <span className="cycle-what">{ROLE_SHORT[d.role]}</span>
            </button>
          ))}
        </div>
        <p className="hint">
          {pick > 0 ? 'If his arm feels good that day.'
            : hold ? 'Open hold: no throwing until it is cleared.'
              : todays ? `Checked in today${typeof todays.armScale === 'number' ? `: ${todays.armScale} of 10` : ''}.`
                : 'No check-in yet today, so this is the plan for an arm that feels good.'}
        </p>
        {sel.role === 'bullpen' && dayFeel !== 'pain' && penLine(road, sel.date) && <p className="panel throw-line"><strong>{penLine(road, sel.date)}</strong></p>}
        {turn && dayFeel !== 'pain' && <p className="panel throw-line"><strong>Two at a time{turn.start ? ` at ${clock(turn.start)}` : ''}{turn.lead ? ` with ${turn.lead}` : ''}.</strong></p>}
        <VideoContext.Provider value={videos}><PlanView plan={plan} feel={dayFeel} day={null} onReset={() => setPick(0)} resetLabel="Back to today" hideReset quiet /></VideoContext.Provider>
      </section>

      {coach && doneDays && (
        <section className="panel">
          <h2>Did he do it?</h2>
          <ol className="done-week">
            {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
              const r = doneDays.find((x) => x.day === d);
              const mark = !r ? '' : r.done === 'all' ? '\u2713' : r.done === 'some' ? '\u00bd' : '\u2013';
              return <li key={d} className={`done-${r?.done ?? 'blank'}`}><span className="hint">{new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' })}</span><strong>{mark}</strong></li>;
            })}
          </ol>
          <p className="hint">From his app, last 7 days: {doneDays.filter((x) => x.done === 'all').length} all done, {doneDays.filter((x) => x.done === 'some').length} part done, {7 - doneDays.length} not logged.</p>
        </section>
      )}

      {coach && <section className={`panel private arm-health arm-${health.status}`}>
        <h2>Arm health</h2>
        <p className="big-line"><strong>{health.todo}</strong></p>
        <p className="hint">
          {health.latest ? `Last check-in ${prettyDate(health.latest.date)}: ${health.latest.flag === 'pain' ? 'pain' : health.latest.flag === 'restriction' ? 'restriction' : `${health.latest.scale ?? '\u2013'} of 10`}. ` : ''}
          {health.usual !== null ? `His usual: ${health.usual}. ` : ''}
          {health.avg7 !== null ? `Last 7 days: average ${health.avg7} over ${health.checkins7} check-in day${health.checkins7 === 1 ? '' : 's'}. ` : ''}
          {health.areas.length ? `Where, last 2 weeks: ${health.areas.map(([x, n]) => `${x} ${n}`).join(', ')}.` : ''}
        </p>
        <p className="hint">His own 0 to 10, against himself. Draft rules for the athletic trainer to approve; never a clearance or a diagnosis.</p>
      </section>}

      {coach && <section className="panel private">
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
      </section>}

      {coach && <PlayerAppPanel athlete={a} />}
      <BullpenHistory athleteId={id} />

      {coach && arm.length > 0 && (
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

      {coach && <TestHistory athleteId={id} />}

      {coach && !a.staff && (
        <section className="panel expected-velo">
          <h2>Expected velocity</h2>
          <p><strong>Not shown yet.</strong> It comes from Meridian&rsquo;s own formula, fit on our pitchers once about {LINE_NEEDS} pitcher records have every input. {complete} of {LINE_NEEDS} so far.</p>
          <table className="table">
            <tbody>
              <tr><td>Body weight</td><td>{inputs.weight ? `${inputs.weight} lb` : 'Not yet'}</td></tr>
              <tr><td>Broad jump</td><td>{inputs.jump !== null ? `${inputs.jump} in` : 'Not yet'}</td></tr>
              <tr><td>Med ball, throwing side</td><td>{inputs.mb !== null ? `${inputs.mb} mph${inputs.mbLb ? `, ${inputs.mbLb} lb ball` : ''}` : 'Not yet'}</td></tr>
              <tr><td>Top fastball, radar</td><td>{inputs.topFb ? `${inputs.topFb} mph` : 'Not yet'}</td></tr>
            </tbody>
          </table>
          <p className="hint">Test day fills the first three; charted bullpens with the radar fill the last.</p>
        </section>
      )}

      {coach && !a.staff && (
        <section className="panel">
          <h2>Game readiness <span className={`rstate ${r.state}`}>{r.headline}</span></h2>
          <ReadinessBar r={r} team={ready.team} />
          <p>Built to <strong>{r.built}</strong> of {r.target} pitches{r.assumed ? ' (assumed: two 20-pitch bullpens a week)' : ''}.{r.next ? ` Next outing: ${r.next.pitches} pitches, ${prettyDate(r.next.date)} at the earliest.` : ''}</p>
          <p><a href={`#/readiness/${encodeURIComponent(id)}`}>Details and add throwing</a></p>
        </section>
      )}
    </div>
  );
}
