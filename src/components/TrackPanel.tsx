// His main focus on the coach's page: what the records point to, one tap to use it, one tap to pick another.
import { useState } from 'react';
import { db } from '../db';
import type { Athlete, TrackId } from '../types';
import { BASIS, STEPS, TRACKS, dayLine, leadFor, saveTrack, secondAllowed, trackLabel, weekCounts, type Suggestion, type WeekCounts } from '../lib/track';
import type { Role } from '../plan/cycle';

export function TrackPanel({ a, s, today }: { a: Athlete; s: Suggestion | undefined; today: string }) {
  const [open, setOpen] = useState(false);
  const t = a.track ?? null;
  const differs = !!s?.main && s.main !== t?.main;
  const save = (main: TrackId, second: TrackId | null) => saveTrack(db, a, main, second, today);
  return (
    <section className="panel track" aria-label="Main focus">
      <div className="ramp-top">
        <span><span className="track-kicker">Main focus</span><span className="ramp-head">{t ? trackLabel(t.main) : 'Not picked yet'}</span>{t?.second && <span className="track-second">also {trackLabel(t.second).toLowerCase()}</span>}</span>
        <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Done' : t ? 'Change' : 'Pick'}</button>
      </div>
      {s && (
        <div className="track-why">
          <p className="ramp-line">{differs && <strong>{t ? 'His records now point to' : 'Suggested:'} {t ? trackLabel(s.main!).toLowerCase() : trackLabel(s.main!)}. </strong>}{s.why}{s.needsStandard && <> <a href="#/progress">Set it in Stats</a></>}</p>
          {differs && !open && <button className="btn small primary" onClick={() => void save(s.main!, s.second)}>Use {trackLabel(s.main!).toLowerCase()}</button>}
        </div>
      )}
      {open && (
        <>
          <div className="chips" role="group" aria-label="Pick his main focus">
            {TRACKS.map((x) => <button key={x.id} className={`chip ${t?.main === x.id ? 'on' : ''}`} aria-pressed={t?.main === x.id} onClick={() => void save(x.id, t?.second ?? null)}>{x.label}</button>)}
          </div>
          {t && (
            <>
              <p className="label">Second focus, if he needs one</p>
              <div className="chips" role="group" aria-label="Pick a second focus">
                {TRACKS.filter((x) => x.id !== 'arm' && secondAllowed(t.main, x.id)).map((x) => <button key={x.id} className={`chip ${t.second === x.id ? 'on' : ''}`} aria-pressed={t.second === x.id} onClick={() => void save(t.main, t.second === x.id ? null : x.id)}>{x.label}</button>)}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

const SQUARES: Array<[string, (c: WeekCounts) => number, string]> = [
  ['Velocity', (c) => c.types.velo, 'velo'], ['Skill', (c) => c.types.skill, 'skill'], ['Recovery', (c) => c.types.recovery, 'recovery'], ['Off', (c) => c.types.off, 'off'],
  ['Arm care', (c) => c.armCare, 'body'], ['Strength', (c) => c.strength, 'body'], ['Conditioning', (c) => c.conditioning, 'body'], ['Mobility', (c) => c.mobility, 'body'],
];
const DAY_ROWS: Array<[Role, string]> = [['bullpen', 'Bullpen'], ['strength', 'Lift'], ['prep', 'Day before']];

/** One focus on one screen: its three steps, its week, and what it rests on. */
export function TrackGuide({ main, second = null }: { main: TrackId; second?: TrackId | null }) {
  const t = { main, second };
  const c = weekCounts(t);
  return (
    <div className="guide">
      <ol className="guide-steps">{STEPS[main].map(([title, text]) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
      <h3>His week</h3>
      <ul className="squares">
        {SQUARES.map(([label, n, kind], i) => (
          <li key={label} className={i === 4 ? 'gap' : ''}><span>{label}</span><span className="sq-row" aria-hidden="true">{Array.from({ length: 7 }, (_, k) => <i key={k} className={k < n(c) ? `on ${kind}` : ''} />)}</span><strong>{n(c)}<span className="hint"> a week</span></strong></li>
        ))}
      </ul>
      <p className="hint">A full week with Wednesday and Saturday bullpens. Throwing starts at 4 days and reaches 6 as his ramp climbs.{main !== 'arm' && ' Velocity days stay at ramp effort until he reaches 100%.'}</p>
      <h3>What he is told</h3>
      <table className="table"><tbody>{DAY_ROWS.map(([r, label]) => <tr key={r}><td><strong>{label}</strong></td><td>{dayLine(leadFor(t, r), r, { pct: 100, week: 8 })}</td></tr>)}</tbody></table>
      <details className="ramp-more">
        <summary>What it rests on</summary>
        <p><strong>Studies:</strong> {BASIS[main].evidence}</p>
        <p><strong>Coaching theory:</strong> {BASIS[main].theory}</p>
        <p><strong>Drills that fit:</strong> {BASIS[main].drills}</p>
      </details>
    </div>
  );
}
