// His main focus on the coach's page: what the records point to, one tap to use it, one tap to pick another.
import { useState } from 'react';
import { db } from '../db';
import type { Athlete, TrackId } from '../types';
import { BASIS, PHASES, STEPS, TRACKS, WEEK, dayType, saveTrack, secondAllowed, trackLabel, weekCounts, withTrack, type Suggestion, type WeekCounts } from '../lib/track';
import { FIRST_PRACTICE, planForRole } from '../plan/cycle';
import { StepList } from '../plan/StepList';
import { BANDS } from '../lib/soreness';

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
      <p className="hint">A full week with Wednesday and Saturday bullpens. Throwing starts at 4 days and reaches 6 as his ramp climbs.{main !== 'arm' && ` Hard bullpens wait for 100%. ${main === 'velo' ? 'Max long toss starts at 90% and pulldowns at 95%' : 'Max long toss starts at 90%'}, Saturdays only. Once practice starts, games are his velocity days.`}</p>
      <WeekDays t={t} />
      <details className="ramp-more">
        <summary>What it rests on</summary>
        <p><strong>Studies:</strong> {BASIS[main].evidence}</p>
        <p><strong>Coaching theory:</strong> {BASIS[main].theory}</p>
        <p><strong>Drills that fit:</strong> {BASIS[main].drills}</p>
      </details>
    </div>
  );
}

const DAY_WORD = { velo: 'Velocity', skill: 'Skill', recovery: 'Recovery', off: 'Off' } as const;

/** Every warm-up, drill, lift and arm care exercise in one focus's week, a day at a time, exactly as his app shows it at 100%. */
function WeekDays({ t }: { t: { main: TrackId; second: TrackId | null } }) {
  const [i, setI] = useState(2);
  const [date, role] = WEEK[i];
  const { plan, focus } = withTrack(planForRole('good', role), t, role, 'good', { pct: 100, week: 8 }, date);
  const name = (d: string, o: 'short' | 'long') => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: o, timeZone: 'UTC' });
  return (
    <div className="week-days">
      <h3>Day by day</h3>
      <div className="day-tabs" role="group" aria-label="Pick a day">
        {WEEK.map(([d], k) => <button key={d} className={`chip ${k === i ? 'on' : ''}`} aria-pressed={k === i} aria-label={name(d, 'long')} onClick={() => setI(k)}>{name(d, 'short')}</button>)}
      </div>
      <p><strong>{role === 'bullpen' ? 'Bullpen' : DAY_WORD[dayType(t, role, date)]}</strong>{focus && <span className="hint"> {focus.line}</span>}</p>
      <StepList blocks={plan.blocks} />
      <p className="hint">{PHASES.map((x) => `${x.label}: ${x.dose}`).join('. ')}. No lifting on bullpen or game days from {new Date(`${FIRST_PRACTICE}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}.</p>
    </div>
  );
}

/** The soreness scale and what each band means that day. */
export function SoreGuide() {
  return (
    <section className="panel" aria-label="Sore arm plan">
      <h2>Sore arm plan</h2>
      <dl className="bands">{BANDS.map((b, i) => <div key={b.range} className={`band b${i}`}><dt>{b.range}<strong>{b.name}</strong></dt><dd><span className="hint">{b.feels}</span>{b.today}</dd></div>)}</dl>
      <p className="hint">After pain, once the athletic trainer clears him: three easy throwing days, then his next bullpen. A missed bullpen is never made up.</p>
    </section>
  );
}
