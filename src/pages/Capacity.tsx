import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db, displayName } from '../db';
import { navigate } from '../components/common';
import {
  FB_DAYS_AFTER,
  FB_DAYS_BEFORE,
  MEASURE_LABEL,
  MIN_FIT_RECORDS,
  MIN_PLACES,
  READING_TEXT,
  bandReading,
  bestFit,
  fitRecords,
  jumpPower,
  latestFull,
  place,
  placeRows,
  staffBall,
  twiceOutside,
  value,
  type CapacityTest,
  type Fit,
  type FullRecord,
  type Reading,
} from '../lib/capacity';
import type { Athlete, PitchRecord, PitchSession } from '../types';

// Coach only. Reads the results entered on Test day and the bullpens already charted; it records nothing itself.

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${s}`;
}

const READING_CLASS: Record<Reading, string> = { below: 'cap-below', inline: 'cap-inline', above: 'cap-above' };

function useData() {
  return useLiveQuery(async () => {
    const [all, tests, sessions, pitches] = await Promise.all([
      db.athletes.filter((a) => !a.archived).toArray(),
      db.tests.toArray(),
      db.sessions.toArray(),
      db.pitches.toArray(),
    ]);
    all.sort((x, y) => displayName(x).localeCompare(displayName(y)));
    return { pitchers: all.filter((a) => !a.staff), coaches: all.filter((a) => a.staff), tests, sessions, pitches };
  }, []);
}

export function Capacity() {
  const data = useData();
  const derived = useMemo(() => {
    if (!data) return null;
    const ids = new Set(data.pitchers.map((a) => a.id));
    const staffTests = data.tests.filter((t) => ids.has(t.athleteId));
    const full = latestFull([...ids], staffTests, data.sessions, data.pitches);
    const rows = fitRecords(staffTests, data.sessions, data.pitches);
    const fit = rows.length >= MIN_FIT_RECORDS ? bestFit(rows) : null;
    const ball = staffBall(staffTests) ?? staffBall(data.tests);
    // Coaches: their own latest full record, shown alone. Never part of the places or the fit.
    const coachFull = latestFull(data.coaches.map((a) => a.id), data.tests, data.sessions, data.pitches, ball);
    return { full, places: placeRows(full), fit, fitN: rows.length, ball, coachFull };
  }, [data]);
  if (!data || !derived) return <p className="hint">Loading.</p>;
  const byId = new Map([...data.pitchers, ...data.coaches].map((a) => [a.id, a]));
  const name = (id: string) => { const a = byId.get(id); return a ? displayName(a) : 'Removed pitcher'; };

  return (
    <div>
      <header className="page-head">
        <button className="btn ghost" onClick={() => navigate('/more')}>More</button>
        <h1>Velocity capacity</h1>
      </header>
      <p className="hint">Coach only. Engine (med ball speed, body weight, jump power) set beside each pitcher's top fastball. Results come from Test day; the fastball comes from bullpens already charted. No extra throwing.</p>

      <section className="panel">
        <h2>Staff comparison</h2>
        {derived.fit ? (
          <FitView fit={derived.fit} full={derived.full} name={name} tests={data.tests} sessions={data.sessions} pitches={data.pitches} />
        ) : derived.places.length ? (
          <>
            <p className="hint">
              Places among the {derived.places.length} pitchers with a full record. Engine place averages his places on med ball, body weight and jump power, weighted equally. A gap of a quarter of the staff or more between engine and fastball is called out. Meridian's own formula takes over at {MIN_FIT_RECORDS} full records ({derived.fitN} so far).
            </p>
            <table className="table cap-table">
              <thead><tr><th>Pitcher</th><th>Engine</th><th>Fastball</th><th>Reading</th></tr></thead>
              <tbody>
                {derived.places.map((r) => (
                  <tr key={r.athleteId}>
                    <td>{name(r.athleteId)}<div className="hint">Med ball {ordinal(r.places.medBall)}, weight {ordinal(r.places.weight)}, jump {ordinal(r.places.jump)}</div></td>
                    <td>{ordinal(r.enginePlace)}</td>
                    <td>{ordinal(r.fastballPlace)}<div className="hint">{r.record.fb.mph} mph</div></td>
                    <td className={READING_CLASS[r.reading]}>{READING_TEXT[r.reading]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">With about 20 pitchers, one place up or down is noise. Use the reading to pick whose video to look at first, not as a verdict.</p>
          </>
        ) : (
          <p>
            {derived.full.size} of the {MIN_PLACES} pitchers needed have a full record. A full record is a test day with med ball (the staff ball{derived.ball ? `, ${derived.ball} lb` : ''}), body weight and broad jump, plus a fastball on the radar at 90% effort or more within {FB_DAYS_BEFORE} days before or {FB_DAYS_AFTER} days after it.
          </p>
        )}
        <p className="row"><button className="btn" onClick={() => navigate('/tests')}>Enter results on Test day</button></p>
      </section>

      {data.coaches.length > 0 && (
        <CoachDryRun coaches={data.coaches} tests={data.tests} full={derived.coachFull} staff={derived.full} />
      )}
    </div>
  );
}

function FitView({ fit, full, name, tests, sessions, pitches }: {
  fit: Fit; full: Map<string, FullRecord>; name: (id: string) => string;
  tests: CapacityTest[]; sessions: PitchSession[]; pitches: PitchRecord[];
}) {
  const rows = [...full.entries()].map(([id, rec]) => ({ id, rec, reading: bandReading(fit, rec), twice: twiceOutside(fit, id, tests, sessions, pitches) }));
  return (
    <>
      <p className="hint">
        Meridian's own formula from {fit.n} full records, using {fit.measures.map((m) => MEASURE_LABEL[m].toLowerCase()).join(' and ')}. Typical miss {fit.looMiss.toFixed(1)} mph, checked by leaving each record out. A fastball counts as below or above only when it sits more than {fit.band.toFixed(1)} mph from the formula. The formula's own mph is never shown, and it is not a goal.
      </p>
      <table className="table cap-table">
        <thead><tr><th>Pitcher</th><th>Fastball</th><th>Reading</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{name(r.id)}</td>
              <td>{r.rec.fb.mph} mph</td>
              <td className={r.reading ? READING_CLASS[r.reading] : ''}>
                {r.reading ? READING_TEXT[r.reading] : 'Missing a measure the formula uses'}
                {r.twice && <div className="hint">Outside the band two test days in a row: worth a video look.</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** A coach's own profile: his numbers on their own, and where they would fall among the staff. Never counted. */
function CoachDryRun({ coaches, tests, full, staff }: { coaches: Athlete[]; tests: CapacityTest[]; full: Map<string, FullRecord>; staff: Map<string, FullRecord> }) {
  const staffVals = (m: 'medBall' | 'weight' | 'jump') => [...staff.values()].map((r) => value(r.test, m) as number);
  return (
    <section className="panel private">
      <h2>Coach profiles (dry run)</h2>
      <p className="hint">Your own test days, shown here only. They never enter the staff places or the formula.</p>
      <ul className="cap-list">
        {coaches.map((c) => {
          const rec = full.get(c.id);
          const latest = rec?.test ?? tests.filter((t) => t.athleteId === c.id).sort((a, b) => b.date.localeCompare(a.date))[0];
          if (!latest) return <li key={c.id}><strong>{displayName(c)}</strong>: <span className="hint">no test day yet.</span></li>;
          const mb = value(latest, 'medBall');
          const jp = jumpPower(latest);
          const would = (m: 'medBall' | 'weight' | 'jump', v: number | null) => {
            const xs = staffVals(m);
            return v !== null && xs.length ? ` (would be ${ordinal(place(v, xs))} of ${xs.length + 1})` : '';
          };
          return (
            <li key={c.id}>
              <strong>{displayName(c)}</strong>
              <div className="hint">
                Med ball {mb ?? '–'} mph{latest.ballLb ? ` with a ${latest.ballLb} lb ball` : ''}{would('medBall', mb)}. Weight {latest.weightLb ?? '–'} lb{would('weight', latest.weightLb)}. Jump power {jp ?? '–'}{would('jump', jp)}.
                {rec ? ` Fastball ${rec.fb.mph} mph.` : ' No fastball at 90% effort or more near this test.'}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="hint">Jump power is calculated: body weight times best broad jump in feet. It compares pitchers; it is not watts.</p>
    </section>
  );
}
