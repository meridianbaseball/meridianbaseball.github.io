// Every pitcher's main focus on one screen. Suggestions come from the records; a coach taps to use each one.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, displayName } from '../db';
import { boiseDate } from '../lib/bullpen';
import { useState } from 'react';
import { SoreGuide, TrackGuide } from '../components/TrackPanel';
import { TRACKS, saveTrack, suggestAll, trackLabel, type Suggestion } from '../lib/track';
import type { Athlete, TrackId } from '../types';

export function FocusPage() {
  const today = boiseDate();
  const data = useLiveQuery(async () => {
    const [list, s] = await Promise.all([db.athletes.filter((a) => !a.archived && !a.staff).toArray(), suggestAll(db, today)]);
    return { list: list.sort((x, y) => x.lastName.localeCompare(y.lastName) || x.firstName.localeCompare(y.firstName)), s };
  }, [today]);
  if (!data) return <p className="hint">Loading.</p>;
  const { list, s } = data;
  const waiting = (a: Athlete) => { const x = s.get(a.id); return !!x?.main && x.main !== a.track?.main; };
  const groups: Array<[string, Athlete[]]> = [
    ['Ready for you to pick', list.filter(waiting)],
    ...TRACKS.map((t): [string, Athlete[]] => [t.label, list.filter((a) => !waiting(a) && a.track?.main === t.id)]),
    ['Not enough yet', list.filter((a) => !waiting(a) && !a.track)],
  ];
  return (
    <div>
      <header className="page-head"><h1>Main focus</h1></header>
      <p className="hint">One main focus for each pitcher. His app changes only after you pick it.</p>
      {[...s.values()].some((x) => x.needsStandard) && <p className="panel">Set your varsity velocity number once and the app can suggest velocity, command and arsenal. <a href="#/progress">Set it in Stats</a></p>}
      {list.length === 0 && <p className="empty">No pitchers yet.</p>}
      {groups.filter(([, g]) => g.length).map(([title, g]) => (
        <section key={title} className="panel" aria-label={title}>
          <h2>{title} <span className="hint">{g.length}</span></h2>
          <ul className="track-list">{g.map((a) => <Row key={a.id} a={a} s={s.get(a.id)} wait={waiting(a)} today={today} />)}</ul>
        </section>
      ))}
      <Guides />
      <SoreGuide />
    </div>
  );
}

/** The four plans side by side, one tab each. */
function Guides() {
  const [id, setId] = useState<TrackId>('velo');
  return (
    <section className="panel" aria-label="How each focus works">
      <h2>How each focus works</h2>
      <div className="chips">{TRACKS.map((t) => <button key={t.id} className={`chip ${t.id === id ? 'on' : ''}`} aria-pressed={t.id === id} onClick={() => setId(t.id)}>{t.label}</button>)}</div>
      <TrackGuide main={id} />
    </section>
  );
}

function Row({ a, s, wait, today }: { a: Athlete; s: Suggestion | undefined; wait: boolean; today: string }) {
  return (
    <li>
      <div>
        <a href={`#/athlete/${encodeURIComponent(a.id)}`}><strong>{displayName(a)}</strong></a>
        {a.track && <span className="hint"> {wait ? `now ${trackLabel(a.track.main).toLowerCase()}` : a.track.second ? `also ${trackLabel(a.track.second).toLowerCase()}` : ''}</span>}
        {s && <p className="hint">{s.why}</p>}
      </div>
      {wait && <button className="btn small primary" aria-label={`Use ${trackLabel(s!.main!).toLowerCase()} for ${displayName(a)}`} onClick={() => void saveTrack(db, a, s!.main!, s!.second, today)}>{trackLabel(s!.main!)}</button>}
    </li>
  );
}
