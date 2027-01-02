// Coaches: who did his daily work, how often, and how arms felt after. Counts only. Nobody is sorted by soreness.
import { Fragment, useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isPitcher } from '../lib/positions';
import { shift } from '../lib/logs';
import { METRICS, MIN_FOR_PERCENT, WEEKS_BACK, armWeek, byMove, compare, hasGoal, loadPeople, loadWork, markOn, mondayOf, startedOn, tally, type Mark, type Metric, type Mine, type Person } from '../lib/daily';
import { EX } from '../plan/plans';
import { loadEdits, nameOf, type Edit } from '../plan/moves';

type Get = () => Promise<SupabaseClient>;
const MARK: Record<Mark, [string, string]> = { all: ['\u2713', 'done'], some: ['\u00bd', 'part done'], none: ['', 'not done'], rest: ['\u2013', 'not on his list'], open: ['', 'today, still open'], before: ['', 'before he started'] };
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });

function Days({ p, metric, from, today }: { p: Mine; metric: Metric; from: string; today: string }) {
  return (
    <ol className="work-days">
      {Array.from({ length: 7 }, (_, i) => shift(from, i)).map((d) => {
        const k: Mark = d > today ? 'open' : markOn(p, metric, d, today);
        // For warm up and throwing a blank day is only a blank day.
        const word = !hasGoal(metric) && k === 'none' ? 'nothing logged' : d > today ? 'not yet' : MARK[k][1];
        return <li key={d} className={`work-${k}`} role="img" aria-label={`${fmt(d, { weekday: 'long' })}: ${word}`}><small aria-hidden="true">{fmt(d, { weekday: 'narrow' })}</small><span aria-hidden="true">{MARK[k][0]}</span></li>;
      })}
    </ol>
  );
}
const count = (m: Metric, t: { did: number; of: number }) => (hasGoal(m) ? `${t.did} of ${t.of}` : `${t.did} day${t.did === 1 ? '' : 's'}`);

export function DailyWork({ getClient, today, onOpen }: { getClient: Get; today: string; onOpen: (p: Person) => void }) {
  const [d, setD] = useState<{ people: Person[]; work: Map<string, Mine>; edits: Edit[] } | null>(null);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState<Metric>('care');
  const load = useCallback(async () => {
    try {
      const sb = await getClient();
      const people = (await loadPeople(sb)).filter((p) => !p.staff && isPitcher(p));
      const [work, edits] = await Promise.all([loadWork(sb, people, today), loadEdits(sb).catch(() => [])]);
      setD({ people, work, edits });
      setError('');
    } catch { setError('Daily work didn\u2019t load. Check your connection.'); }
  }, [getClient, today]);
  useEffect(() => { void load(); }, [load]);
  if (!d) return error ? <p className="error" role="alert">{error}</p> : <p className="hint">Loading&hellip;</p>;
  if (!d.people.length) return <p className="hint">Pitchers show up here once they have logins.</p>;

  const rows = d.people.map((p) => {
    const mine = d.work.get(p.id)!;
    return { p, mine, locked: metric === 'checkin' && !p.arm_permission, started: startedOn(mine), week: tally(mine, metric, shift(today, -6), today, today), month: tally(mine, metric, shift(today, -27), today, today) };
  });
  const share = (r: (typeof rows)[number]) => (r.month.of ? r.month.did / r.month.of : -1);
  // Most consistent first where there is a goal. Warm up and throwing stay in name order: more is not better.
  if (hasGoal(metric)) rows.sort((a, b) => share(b) - share(a) || b.month.did - a.month.did || a.p.first_name.localeCompare(b.p.first_name));
  const on = rows.filter((r) => r.started && !r.locked);
  const off = rows.filter((r) => !r.started || r.locked);
  const moves = byMove([...d.work.values()], shift(today, -27));
  return (
    <>
      <div className="chips" role="group" aria-label="What">{METRICS.map((m) => <button key={m.id} type="button" className={`chip ${metric === m.id ? 'on' : ''}`} aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>{m.label}</button>)}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <section className="panel">
        <ul className="work-list" aria-label={METRICS.find((m) => m.id === metric)!.label}>
          {on.map((r) => (
            <li key={r.p.id}>
              <button type="button" className="linklike" onClick={() => onOpen(r.p)}><strong>{r.p.first_name} {r.p.last_name}</strong></button>
              <Days p={r.mine} metric={metric} from={shift(today, -6)} today={today} />
              <p className="hint">{count(metric, r.week)} in 7 days, {count(metric, r.month)} in 4 weeks</p>
            </li>
          ))}
        </ul>
        {off.length > 0 && <p className="hint">{metric === 'checkin' ? 'Not started, or no parent OK yet' : 'Not started'}: {off.map((r) => `${r.p.first_name} ${r.p.last_name}`).join(', ')}.</p>}
        {on.length > 0 && <p className="hint">{'\u2713'} done, {'\u00bd'} part, {'\u2013'} not on his list. Sundays and days his arm is resting never count as missed.</p>}
      </section>
      {metric === 'care' && <Healthier groups={compare([...d.work.values()], today)} />}
      {metric === 'care' && moves.length > 0 && (
        <details className="panel fold"><summary><span className="fold-title">Which moves get skipped</span></summary>
          <div className="fold-body"><p className="hint">Last 4 weeks, on days he did some arm care. Most skipped first.</p>
            <ul className="log-list">{moves.map((m) => <li key={m.id}><span>{nameOf(d.edits, m.id, EX[m.id]?.name ?? 'A move no longer on the list')}</span><span>{m.did} of {m.of}</span></li>)}</ul></div>
        </details>
      )}
    </>
  );
}

function Healthier({ groups }: { groups: ReturnType<typeof compare> }) {
  const any = groups.some((g) => g.weeks);
  return (
    <section className="panel" aria-label="Arm care and how arms feel">
      <h2>Does it help their arms?</h2>
      {!any ? <p className="hint">Fills in after two full weeks: a week of arm care, then how his arm felt the week after.</p> : (
        <>
          <p className="hint">Each week of arm care, and how his arm felt the week after. Last {WEEKS_BACK} weeks.</p>
          <table className="staff-table work-compare"><thead><tr><th>Arm care that week</th><th>Sore the week after</th><th>Pain</th><th>Throwing days</th></tr></thead><tbody>
            {groups.map((g) => (
              <tr key={g.label}>
                <td><strong>{g.label}</strong><div className="hint">{g.weeks} week{g.weeks === 1 ? '' : 's'}, {g.pitchers} pitcher{g.pitchers === 1 ? '' : 's'}</div></td>
                {g.weeks ? <><td>{g.sore} of {g.checkins}{g.checkins >= MIN_FOR_PERCENT && <strong> ({Math.round((g.sore / g.checkins) * 100)}%)</strong>}<div className="hint">check-ins at 3 or more</div></td><td>{g.pain}</td><td>{(g.throwDays / g.weeks).toFixed(1)} a week</td></> : <><td>{'\u2013'}</td><td>{'\u2013'}</td><td>{'\u2013'}</td></>}
              </tr>
            ))}
          </tbody></table>
          <p className="hint">A pattern to watch, not proof. Kids who do their arm care may also throw less, sleep more or be older.</p>
        </>
      )}
    </section>
  );
}

/** One pitcher: his last four weeks of arm care, each beside how his own arm felt that week. */
export function PlayerWork({ p, today }: { p: Mine; today: string }) {
  const start = startedOn(p);
  if (!start) return <p className="hint">Nothing checked off yet.</p>;
  const weeks = Array.from({ length: 4 }, (_, i) => shift(mondayOf(today), -7 * i)).filter((w) => shift(w, 6) >= start);
  return (
    <>
      {weeks.map((w) => {
        const end = shift(w, 6) < today ? shift(w, 6) : today;
        const arm = armWeek(p, w);
        return (
          <Fragment key={w}>
            <h3 className="work-week">{w === mondayOf(today) ? 'This week' : `Week of ${fmt(w, { month: 'short', day: 'numeric' })}`}</h3>
            <Days p={p} metric="care" from={w} today={today} />
            <p className="hint">Arm care {count('care', tally(p, 'care', w, end, today))}. Threw {count('throw', tally(p, 'throw', w, end, today))}. {arm.checkins ? `Sore (3 or more) on ${arm.sore} of ${arm.checkins} check-ins.` : 'No arm check-ins.'}</p>
          </Fragment>
        );
      })}
      <p className="hint">{'\u2713'} done, {'\u00bd'} part, {'\u2013'} not on his list. Checked off by him.</p>
    </>
  );
}

/** The same, loaded for one pitcher by his id on the coach's phone. Nothing when he has no login. */
export function PlayerWorkFor({ getClient, localId, today }: { getClient: Get; localId: string; today: string }) {
  const [p, setP] = useState<Mine | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    getClient().then(async (sb) => {
      const him = (await loadPeople(sb)).filter((x) => x.local_id === localId).slice(0, 1);
      const got = him.length ? (await loadWork(sb, him, today)).get(him[0].id)! : null;
      if (live) setP(got);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [getClient, localId, today]);
  if (failed) return <p className="error" role="alert">That didn&rsquo;t load. Check your connection.</p>;
  if (p === undefined) return <p className="hint">Loading&hellip;</p>;
  return p ? <PlayerWork p={p} today={today} /> : <p className="hint">Give him a login first.</p>;
}
