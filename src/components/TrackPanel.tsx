// His main focus on the coach's page: what the records point to, one tap to use it, one tap to pick another.
import { useState } from 'react';
import { db } from '../db';
import type { Athlete, TrackId } from '../types';
import { BASIS, TRACKS, dayLine, leadFor, saveTrack, secondAllowed, trackLabel, type Step, type Suggestion } from '../lib/track';
import { ROLE_LABEL, type PlanDay, type Role } from '../plan/cycle';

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

/** What the focus changes in his week, and what it rests on. */
export function TrackWeek({ track, days, step }: { track: NonNullable<Athlete['track']>; days: PlanDay[]; step: Step | null }) {
  const roles: Role[] = ['bullpen', 'strength', 'recover', 'prep'];
  const ids = [track.main, ...(track.second ? [track.second] : [])];
  return (
    <>
      <table className="table">
        <tbody>
          {roles.filter((r) => days.some((d) => d.role === r)).map((r) => {
            const lead = leadFor(track, r);
            return <tr key={r}><td><strong>{ROLE_LABEL[r]}</strong><br /><span className="hint">{days.filter((d) => d.role === r).length} of {days.length} days</span></td><td>{dayLine(lead, r, step)}{lead !== track.main && <span className="hint"> ({trackLabel(lead)})</span>}</td></tr>;
          })}
        </tbody>
      </table>
      {ids.map((id) => (
        <div key={id}>
          {ids.length > 1 && <h3>{trackLabel(id)}</h3>}
          <p><strong>Studies:</strong> {BASIS[id].evidence}</p>
          <p><strong>Coaching theory:</strong> {BASIS[id].theory}</p>
          <p><strong>Drills that fit:</strong> {BASIS[id].drills}</p>
        </div>
      ))}
      <p className="hint">Adds no throws. Focus work shows only on days his arm feels good.</p>
    </>
  );
}
