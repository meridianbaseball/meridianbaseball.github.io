// The pitching side of his card (PlayerPage has his name and the other parts): his week (the same plan his app shows), his lifts, then his records.
// Editing his details is one tap away. Nothing here is a clearance; pain and holds always come first.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../db';
import { Holds } from '../components/Holds';
import { CheckInForm } from '../components/practice';
import { BullpenHistory } from '../components/BullpenHistory';
import { PlayerAppPanel } from '../components/PlayerApp';
import { TestHistory } from './TestDay';
import { ArmStrengthHistory } from './ArmStrength';
import { boiseDate, prettyDate } from '../lib/bullpen';
import { throwDates, turnsFor, useCoachEvents } from '../lib/coachSchedule';
import { clock } from '../lib/schedule';
import { shortName } from '../lib/sync';
import { schedule } from '../plan/cycle';
import { type Feel } from '../plan/plans';
import { PlanView, dayPlan, roleIn, withPen, wordFor } from '../plan/PlanPage';
import { armStateOn, coachLine, entriesFrom, feelOf, holdFrom } from '../lib/soreness';
import { shown, shownOr } from '../lib/armScale';
import { armHealth } from '../lib/armHealth';
import { LiftBoard } from '../components/LiftBoard';
import { StandBoard } from '../components/StandBoard';
import type { Results } from '../lib/levels';
import { logs, type ArmCareLog } from '../lib/logs';
import { resultsFor } from './Levels';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { addDays } from '../plan/cycle';
import { Gauges } from '../components/Gauges';
import { gaugesFor, saveTrack } from '../lib/track';
import { PlanPanel } from '../components/TrackPanel';
import { StartPicker } from '../components/StartPicker';
import { programFor } from '../lib/program';
import { catchDay, penLine, rowOn } from '../lib/ramp';
import { WorkingLines, WorkingOn } from '../components/WorkingOn';
import { isSet, saveWorking, withDrill } from '../lib/working';
import { RampPanel } from '../components/RampPanel';
import { VideoContext, type Videos } from '../plan/videos';
import { EditsContext, applyEdits, useMoves } from '../plan/moves';
import { usePlanLevels } from '../lib/planLevels';
import { OwnPlan } from '../components/OwnPlan';
import { MyPitches, Pairings } from '../components/PitchBook';
import { saveArsenal } from '../lib/pitches';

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

/** The plan the athletic trainer gave him, when there is one: his app shows it in place of the week's plan. */
function useOwnPlan(athleteId: string): { lines: string[]; note: string } | null {
  const [own, setOwn] = useState<{ lines: string[]; note: string } | null>(null);
  useEffect(() => {
    if (!playerAppOn()) return;
    let live = true;
    ensureCoach().then((sb) => sb.from('players').select('trainer_program, trainer_note').eq('local_id', athleteId).maybeSingle()).then(({ data }) => {
      const r = data as { trainer_program: string[] | null; trainer_note: string | null } | null;
      if (live) setOwn(r?.trainer_program?.length ? { lines: r.trainer_program, note: r.trainer_note ?? '' } : null);
    }, () => undefined);
    return () => { live = false; };
  }, [athleteId]);
  return own;
}

const ARM_WORD: Record<string, string> = { full: 'Feeling normal', light: 'Take it easy', easy: 'Sore', trainer: 'Trainer first', stop: 'No throwing' };

function Fold({ title, value, children }: { title: string; value?: string; children: React.ReactNode }) {
  return (
    <details className="panel fold">
      <summary><span className="fold-title">{title}</span>{value && <span className="fold-value">{value}</span>}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

/** His lifts, from the server. He needs a login first, because that is where his sets are saved. */
function CoachLifts({ athleteId, bodyLb, today, videos }: { athleteId: string; bodyLb: number | null; today: string; videos: Videos }) {
  const [pid, setPid] = useState<string | null | undefined>(playerAppOn() ? undefined : null);
  useEffect(() => {
    if (!playerAppOn()) return;
    let live = true;
    ensureCoach().then((sb) => sb.from('players').select('id').eq('local_id', athleteId).maybeSingle()).then(({ data }) => { if (live) setPid((data as { id: string } | null)?.id ?? null); }, () => { if (live) setPid(null); });
    return () => { live = false; };
  }, [athleteId]);
  if (pid === undefined) return <p className="hint">Loading&hellip;</p>;
  if (pid === null) return <p>Give him a login first. His sets are saved there.</p>;
  return (
    <>
      {!bodyLb && <p><a href={`#/tests?p=${encodeURIComponent(athleteId)}`}>Add his body weight</a></p>}
      <VideoContext.Provider value={videos}><LiftBoard getClient={ensureCoach} playerId={pid} bodyLb={bodyLb} today={today} /></VideoContext.Provider>
    </>
  );
}

/** His numbers beside high school, college and pro: what he sees on his own Progress tab. */
function CoachStand({ athleteId }: { athleteId: string }) {
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void (async () => {
      let lifts: Awaited<ReturnType<ReturnType<typeof logs>['lifts']>> = [];
      if (playerAppOn()) {
        try {
          const sb = await ensureCoach();
          const { data } = await sb.from('players').select('id').eq('local_id', athleteId).maybeSingle();
          if (data) lifts = await logs(sb).lifts([(data as { id: string }).id]);
        } catch { if (live) setError('Lifts didn\u2019t load. Check your connection.'); }
      }
      const r = await resultsFor(athleteId, lifts);
      if (live) setResults(r);
    })();
    return () => { live = false; };
  }, [athleteId]);
  return <>{error && <p className="error" role="alert">{error}</p>}{results ? <StandBoard results={results} /> : <p className="hint">Loading&hellip;</p>}</>;
}

export function PitcherPage({ id }: { id: string }) {
  const today = boiseDate();
  const events = useCoachEvents();
  const doneDays = useDoneDays(id, today);
  const { videos, edits } = useMoves(playerAppOn() ? ensureCoach : null);
  const { levels } = usePlanLevels(playerAppOn() ? ensureCoach : null);
  const own = useOwnPlan(id);
  const [pick, setPick] = useState(0);
  const [checkIn, setCheckIn] = useState(false);
  const [playerView, setPlayerView] = useState(false);
  const data = useLiveQuery(async () => {
    const a = await db.athletes.get(id);
    if (!a) return null;
    const [sessions, checkins, concerns, tests] = await Promise.all([
      db.sessions.where('athleteId').equals(id).toArray(),
      db.checkins.where('athleteId').equals(id).toArray(),
      db.concerns.where('athleteId').equals(id).toArray(),
      db.tests.where('athleteId').equals(id).toArray(),
    ]);
    const { road, ask, recent } = await programFor(db, a, today);
    const health = armHealth(checkins, concerns, today);
    const lastBullpen = sessions.map((s) => s.date).filter((d) => d < today).sort().pop() ?? null;
    const todays = checkins.filter((c) => c.date === today && c.timing !== 'after').sort((x, y) => x.at.localeCompare(y.at)).pop() ?? null;
    const hold = concerns.some((c) => c.blocking && !c.resolvedAt);
    const weighed = tests.filter((t) => t.weightLb).sort((x, y) => y.date.localeCompare(x.date))[0] ?? null;
    const arm = checkins.filter((c) => typeof c.armScale === 'number' || c.flag).sort((x, y) => y.at.localeCompare(x.at));
    return { a, lastBullpen, todays, hold, entries: entriesFrom(checkins), holdState: holdFrom(concerns), weighed, arm, health, road, ask, recent, gauges: await gaugesFor(db, id, today) };
  }, [id, today]);

  if (data === undefined) return <p className="hint">Loading.</p>;
  if (data === null) return <p className="empty">Pitcher not found. <a href="#/roster">Back to roster</a></p>;
  const { a, lastBullpen, todays, hold, entries, holdState, weighed, arm, health, road, ask, recent, gauges } = data;
  const coach = !playerView;
  const dates = throwDates(events);
  const turns = turnsFor(events, shortName(a));
  const days = schedule(today, lastBullpen, undefined, 7, dates);
  const sel = days[Math.min(pick, days.length - 1)];
  const stateOn = (d: string) => armStateOn(entries, holdState, today, d);
  const armNow = stateOn(sel.date);
  const dayFeel: Feel = feelOf(armNow);
  const { plan, focus } = dayPlan(armNow, sel.role, rowOn(road, sel.date), sel.date, catchDay(road, sel.date), levels);
  const turn = turns.get(sel.date);
  const label = (d: string, i: number) => (i === 0 ? 'Today' : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }));

  return (
    <div>
      <div className="seg" role="group" aria-label="View">
        <button className={`seg-b ${coach ? 'on' : ''}`} aria-pressed={coach} onClick={() => setPlayerView(false)}>Coach view</button>
        <button className={`seg-b ${coach ? '' : 'on'}`} aria-pressed={!coach} onClick={() => setPlayerView(true)}>What he sees</button>
      </div>

      {coach && <Holds athleteId={id} />}
      {coach && ask && <section className="panel" aria-label="Where he starts"><StartPicker track={a.track} onSave={(t) => void saveTrack(db, a.id, t)} r={road} recent={recent} ask={ask} today={today} /></section>}
      {coach && <PlanPanel arm={stateOn(today)} />}
      {coach && <WorkingOn key={a.id} value={a.working} today={today} onSave={(w) => saveWorking(db, a.id, w)} history />}
      {!coach && isSet(a.working) && !!a.working.what && dayFeel !== 'pain' && <section className="panel working"><WorkingLines what={a.working.what} cue={a.working.cue} you /></section>}
      {coach && <Gauges list={gauges} />}
      {!own && !(coach && ask) && <RampPanel r={road} today={today} />}
      {coach && !a.staff && <p><a href={`#/program?p=${encodeURIComponent(id)}`}>Add throwing he didn&rsquo;t log</a></p>}

      <section aria-label="His week">
        <div className="cycle" role="tablist" aria-label="His week">
          {days.map((d, i) => (
            <button key={d.date} role="tab" aria-selected={i === pick} className={`cycle-day ${i === pick ? 'on' : ''} role-${roleIn(d.role, catchDay(road, d.date))}`} onClick={() => setPick(i)}>
              <span className="cycle-when">{label(d.date, i)}</span>
              <span className="cycle-num">{Number(d.date.slice(8))}</span>
              <span className="cycle-what">{wordFor(stateOn(d.date), d.role, d.date, rowOn(road, d.date), catchDay(road, d.date))}</span>
            </button>
          ))}
        </div>
        {coach && pick === 0 && <p className="today-line"><span className={`arm-dot ${health.status}`} />{hold ? 'Open hold: no throwing until cleared.' : todays ? `Arm ${typeof todays.armScale === 'number' ? `${shownOr(todays.armScale)} of 5` : 'checked in'} today. ${coachLine(armNow) ?? health.todo}` : `No check-in yet today.${coachLine(armNow) ? ` ${coachLine(armNow)}` : ''}`}</p>}
        {coach && pick === 0 && (checkIn
          ? <CheckInForm athleteId={id} date={today} lastScale={arm.find((c) => c.date < today && typeof c.armScale === 'number')?.armScale ?? null} onDone={() => setCheckIn(false)} />
          : <p><button className="btn small" onClick={() => setCheckIn(true)}>Arm check-in</button></p>)}
        {turn && dayFeel !== 'pain' && <p className="today-line">{turn.kind === 'lesson' ? 'Two at a time' : 'His group'}{turn.start ? ` at ${clock(turn.start)}` : ''}{turn.lead ? ` with ${turn.lead}` : ''}.</p>}
        {own && dayFeel !== 'pain' ? <OwnPlan lines={own.lines} note={own.note} sore={pick === 0 && dayFeel === 'sore'} /> : <VideoContext.Provider value={videos}><EditsContext.Provider value={edits}><PlanView plan={withDrill(withPen(applyEdits(plan, edits, armNow.stage === 'full'), penLine(road, sel.date)), armNow, sel.role, a.working?.drill)} feel={dayFeel} day={null} onReset={() => setPick(0)} resetLabel="Back to today" hideReset quiet focus={focus} /></EditsContext.Provider></VideoContext.Provider>}
      </section>

      <div className="folds">
        {coach && (
          <Fold title="Arm health" value={health.status === 'unknown' ? 'No check-ins' : ARM_WORD[health.status]}>
            <p><strong>{health.todo}</strong></p>
            <p className="hint">
              {health.latest ? `Last check-in ${prettyDate(health.latest.date)}: ${health.latest.flag === 'pain' ? 'pain' : health.latest.flag === 'restriction' ? 'restriction' : `${shownOr(health.latest.scale)} of 5`}. ` : ''}
              {health.usual !== null ? `His usual: ${shownOr(health.usual)}. ` : ''}
              {health.avg7 !== null ? `Last 7 days: average ${health.avg7} over ${health.checkins7} day${health.checkins7 === 1 ? '' : 's'}. ` : ''}
              {health.areas.length ? `Where, last 2 weeks: ${health.areas.map(([x, n]) => `${x} ${n}`).join(', ')}.` : ''}
            </p>
            {arm.length > 0 && (
              <table className="table arm-history">
                <tbody>
                  {arm.slice(0, 30).map((c) => (
                    <tr key={c.id}>
                      <td>{prettyDate(c.date)}</td>
                      <td><strong>{shownOr(c.armScale)}</strong> <span className="armbar" style={{ width: `${typeof c.armScale === 'number' ? (shown(c.armScale) - 1) * 18 : 0}px` }} /></td>
                      <td>{[...(c.areas ?? []), c.flag === 'pain' ? 'pain reported' : c.flag === 'restriction' ? 'restriction' : ''].filter(Boolean).join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="hint">His own 1 to 5, against himself. Check-ins from the old 0 to 10 are shown on the new scale. Draft rules for the athletic trainer; never a clearance or a diagnosis.</p>
          </Fold>
        )}

        {coach && doneDays && (
          <Fold title="Did he do it?" value={`${doneDays.filter((x) => x.done === 'all').length} of 7 days`}>
            <ol className="done-week">
              {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
                const x = doneDays.find((y) => y.day === d);
                const mark = !x ? '' : x.done === 'all' ? '\u2713' : x.done === 'some' ? '\u00bd' : '\u2013';
                return <li key={d} className={`done-${x?.done ?? 'blank'}`}><span className="hint">{new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' })}</span><strong>{mark}</strong></li>;
              })}
            </ol>
            <p className="hint">From his app: {doneDays.filter((x) => x.done === 'some').length} part done, {7 - doneDays.length} not logged.</p>
          </Fold>
        )}

        {coach && (
          <Fold title="Pitches" value={a.arsenal?.learn && !a.arsenal.learnOk ? 'Wants to learn one' : a.arsenal?.throws.length ? `Throws ${a.arsenal.throws.length}` : 'Not picked'}>
            <MyPitches value={a.arsenal} coach onSave={(x) => saveArsenal(db, a.id, x)} />
            <Pairings value={a.arsenal} coach onSave={(x) => saveArsenal(db, a.id, x)} />
            <p><a href="#/pitches">Grips and videos</a></p>
          </Fold>
        )}

        <Fold title="Bullpen history"><BullpenHistory athleteId={id} /></Fold>

        {coach && <Fold title="Where he stands" value="By level"><CoachStand athleteId={id} /></Fold>}

        {coach && (
          <Fold title="Lifts" value={weighed?.weightLb ? 'Now and goal' : 'Needs body weight'}><CoachLifts athleteId={id} bodyLb={weighed?.weightLb ?? null} today={today} videos={videos} /></Fold>
        )}

        {coach && <Fold title="Tests" value="Test day and arm strength"><TestHistory athleteId={id} /><h3>Arm strength</h3><ArmStrengthHistory athleteId={id} /></Fold>}

        {coach && <Fold title="Login, parent OK and note to him"><PlayerAppPanel athlete={a} /></Fold>}
      </div>
    </div>
  );
}
