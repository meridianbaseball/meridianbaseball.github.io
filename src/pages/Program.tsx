// The throwing program, one line per pitcher: what he throws this week. Tap to say where he starts.
import { isPitcher } from '../lib/positions';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, displayName } from '../db';
import { Photo, navigate } from '../components/common';
import { AddThrowing } from '../components/AddThrowing';
import { StartBox, startLabel } from '../components/StartPicker';
import { thisWeek } from '../components/RampPanel';
import { boiseDate } from '../lib/bullpen';
import { saveTrack } from '../lib/track';
import { programFor } from '../lib/program';

export function Program({ pick }: { pick: string | null }) {
  const today = boiseDate();
  const rows = useLiveQuery(async () => {
    const list = await db.athletes.filter((a) => !a.archived && !a.staff && isPitcher(a)).toArray();
    return (await Promise.all(list.map((a) => programFor(db, a, today)))).sort((x, y) => Number(y.athlete.id === pick) - Number(x.athlete.id === pick) || Number(y.road.state === 'stopped') - Number(x.road.state === 'stopped') || x.athlete.lastName.localeCompare(y.athlete.lastName));
  }, [today, pick]);
  return (
    <div>
      <header className="page-head"><button className="btn ghost" onClick={() => navigate('/more')}>More</button><h1>Throwing program</h1></header>
      <p className="hint">{rows?.some((x) => x.ask) ? `${rows.filter((x) => x.ask).length} to answer. The app asks once when a pitcher is new, and again if nothing is recorded for more than 2 weeks.` : 'Everyone has a starting place. The app asks again if nothing is recorded for more than 2 weeks.'}</p>
      {!rows ? <p>Loading&hellip;</p> : rows.length === 0 ? <p className="empty">No pitchers yet.</p> : rows.map(({ athlete: a, road: r, recent, ask }) => (
        <details key={a.id} className="panel prog" open={a.id === pick}>
          <summary>
            <Photo athlete={a} size={40} />
            <span className="grow">
              <span className="rrow-top"><strong>{displayName(a)}</strong><span className={`rstate ${ask ? 'ask' : r.state}`}>{ask ? 'Where does he start?' : r.state === 'stopped' ? 'Stopped' : r.state === 'behind' ? r.headline : startLabel(a.track)}</span></span>
              <span className="hint">{ask ? 'Tap to answer one question' : r.state === 'stopped' ? r.headline : thisWeek(r, today)}</span>
            </span>
          </summary>
          {!ask && r.state !== 'stopped' && <p>{r.why}</p>}
          <StartBox track={a.track} onSave={(t) => void saveTrack(db, a.id, t)} r={r} recent={recent} ask={ask} today={today} />
          <h3>Add throwing he didn&rsquo;t log</h3>
          <AddThrowing id={a.id} />
          <p><a href={`#/athlete/${encodeURIComponent(a.id)}`}>His page</a></p>
        </details>
      ))}
    </div>
  );
}
