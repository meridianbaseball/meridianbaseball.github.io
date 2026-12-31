// Two plans (RJ, Dec 31): the regular plan for everyone, and the sore arm plan his check-in number switches on.
import { useState } from 'react';
import { WEEK, WEEK_LINE, regularDay } from '../lib/track';
import { planForRole } from '../plan/cycle';
import { KIND, ShowSources, SourceNote, WEEK_SOURCES } from '../plan/sources';
import { StepList } from '../plan/StepList';
import { BANDS, type ArmState } from '../lib/soreness';

const SORE_LINE: Record<Exclude<ArmState['stage'], 'full'>, string> = {
  light: 'He checked in at 3. Easy catch today, and a bullpen day turns into arm care.',
  sore: 'He checked in at 4 or 5. No throwing today, then two easy days.',
  back: 'Easy throwing days on the way back to the regular plan.',
  stop: 'Pain today. No throwing until the athletic trainer clears him.',
  around: 'No throwing until the athletic trainer clears him and a coach records it.',
};

/** Only when he is on the sore arm plan. On the regular plan there is nothing to say. */
export function PlanPanel({ arm }: { arm: ArmState }) {
  if (arm.stage === 'full') return null;
  return (
    <section className="panel track" aria-label="His plan">
      <span className="track-kicker">His plan</span><span className="ramp-head">Sore arm plan</span>
      <p className="ramp-line">{SORE_LINE[arm.stage]}</p>
    </section>
  );
}

/** The regular week on one screen, and where it all comes from. */
export function PlanGuide() {
  return (
    <ShowSources.Provider value>
      <div className="guide">
        <dl className="week-line">{WEEK_LINE.map(([d, x]) => <div key={d}><dt>{d}</dt><dd>{x}</dd></div>)}</dl>
        <WeekDays />
        <details className="ramp-more">
          <summary>Where the week comes from</summary>
          <dl className="week-line">{WEEK_SOURCES.map(([d, x]) => <div key={d}><dt>{d}<span className={`src-tag k-${x.kind}`}>{KIND[x.kind].label}</span></dt><dd><SourceNote s={x} /></dd></div>)}</dl>
          <p><strong>What the labels mean</strong></p>
          <dl className="week-line">{Object.values(KIND).map((k) => <div key={k.label}><dt>{k.label}</dt><dd className="hint">{k.means}</dd></div>)}</dl>
        </details>
      </div>
    </ShowSources.Provider>
  );
}

/** Every exercise in the week, a day at a time, exactly as the app shows it at 100%. */
function WeekDays() {
  const [i, setI] = useState(2);
  const [date, role] = WEEK[i];
  const { plan, focus } = regularDay(planForRole('good', role), role, 'good', { pct: 100, week: 8 }, date);
  const name = (d: string, o: 'short' | 'long') => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: o, timeZone: 'UTC' });
  return (
    <div className="week-days">
      <h3>What each day looks like</h3>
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
      <p className="hint">Starts on its own from his check-in number, and ends the same way.</p>
      <dl className="bands">{BANDS.map((b, i) => <div key={b.range} className={`band b${i}`}><dt>{b.range}<strong>{b.name}</strong></dt><dd><span className="hint">{b.feels}</span>{b.today}</dd></div>)}</dl>
      <p className="hint">After pain, once the athletic trainer clears him: three easy throwing days, then his next bullpen. A missed bullpen is never made up, and a week with one repeats, so he may open the season with a shorter pitch count.</p>
      <p className="hint">Sore in the same spot at two check-ins in a row, 3 or higher: athletic trainer. Exercises for a sore spot come only from the athletic trainer&rsquo;s program.</p>
    </section>
  );
}
