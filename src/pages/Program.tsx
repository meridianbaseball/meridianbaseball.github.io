// The throwing program, one line per pitcher: what he throws this week. Tap to say where he starts.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, displayName } from '../db';
import { Photo, navigate } from '../components/common';
import { StartPicker, startLabel } from '../components/StartPicker';
import { thisWeek } from '../components/RampPanel';
import { boiseDate } from '../lib/bullpen';
import { programFor } from '../lib/program';

export function Program() {
  const today = boiseDate();
  const rows = useLiveQuery(async () => {
    const list = await db.athletes.filter((a) => !a.archived && !a.staff).toArray();
    return (await Promise.all(list.map((a) => programFor(db, a, today)))).sort((x, y) => Number(y.road.state === 'stopped') - Number(x.road.state === 'stopped') || x.athlete.lastName.localeCompare(y.athlete.lastName));
  }, [today]);
  return (
    <div>
      <header className="page-head"><button className="btn ghost" onClick={() => navigate('/more')}>More</button><h1>Throwing program</h1></header>
      <p className="hint">Everyone is on the team schedule until you say otherwise. Tap a pitcher who is starting late or hasn&rsquo;t been throwing.</p>
      {!rows ? <p>Loading&hellip;</p> : rows.length === 0 ? <p className="empty">No pitchers yet.</p> : rows.map(({ athlete: a, road: r, recent }) => (
        <details key={a.id} className="panel prog">
          <summary>
            <Photo athlete={a} size={40} />
            <span className="grow">
              <span className="rrow-top"><strong>{displayName(a)}</strong><span className={`rstate ${r.state}`}>{r.state === 'stopped' ? 'Stopped' : r.state === 'behind' ? r.headline : startLabel(a)}</span></span>
              <span className="hint">{r.state === 'stopped' ? r.headline : thisWeek(r, today)}</span>
            </span>
          </summary>
          {r.state !== 'stopped' && <p>{r.why}</p>}
          <StartPicker a={a} r={r} recent={recent} today={today} />
          <p><a href={`#/athlete/${encodeURIComponent(a.id)}`}>His page</a></p>
        </details>
      ))}
    </div>
  );
}
