// His main focus on the coach's page: what the records point to, one tap to use it, one tap to pick another.
import { useState } from 'react';
import { db } from '../db';
import type { Athlete, TrackId } from '../types';
import { BASIS, FOCUS_CHANGES, STEPS, TRACKS, WEEK, WEEK_LINE, saveTrack, secondAllowed, trackLabel, withTrack, type Suggestion } from '../lib/track';
import { planForRole } from '../plan/cycle';
import { KIND, ShowSources, SourceNote, WEEK_SOURCES } from '../plan/sources';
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

/** One focus on one screen: what it changes, the week everyone shares, and where it all comes from. */
export function TrackGuide({ main, second = null }: { main: TrackId; second?: TrackId | null }) {
  const t = { main, second };
  return (
    <ShowSources.Provider value>
      <div className="guide">
        <div className="focus-change"><strong>{FOCUS_CHANGES[main].real ? 'What this focus changes' : 'Nothing in his throwing changes'}</strong><p>{FOCUS_CHANGES[main].text}</p></div>
        <h3>Everyone&rsquo;s week</h3>
        <dl className="week-line">{WEEK_LINE.map(([d, x]) => <div key={d}><dt>{d}</dt><dd>{x}</dd></div>)}</dl>
        <WeekDays t={t} />
        <details className="ramp-more">
          <summary>Where the week comes from</summary>
          <dl className="week-line">{WEEK_SOURCES.map(([d, x]) => <div key={d}><dt>{d}<span className={`src-tag k-${x.kind}`}>{KIND[x.kind].label}</span></dt><dd><SourceNote s={x} /></dd></div>)}</dl>
          <p><strong>What the labels mean</strong></p>
          <dl className="week-line">{Object.values(KIND).map((k) => <div key={k.label}><dt>{k.label}</dt><dd className="hint">{k.means}</dd></div>)}</dl>
        </details>
        <details className="ramp-more">
          <summary>Coaching {trackLabel(main).toLowerCase()}</summary>
          <ol className="guide-steps">{STEPS[main].map(([title, text]) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
          <p><strong>Studies:</strong> {BASIS[main].evidence}</p>
          <p><strong>Still a draft:</strong> {BASIS[main].draft}</p>
        </details>
      </div>
    </ShowSources.Provider>
  );
}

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
      <p><strong>{role === 'bullpen' ? 'Hard throwing' : role === 'off' ? 'Off' : 'Easy catch'}</strong>{focus && <span className="hint"> {focus.line}</span>}</p>
      <StepList blocks={plan.blocks} />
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
