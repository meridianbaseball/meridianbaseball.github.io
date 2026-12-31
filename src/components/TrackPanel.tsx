// Two plans (RJ, Dec 31): the regular plan for everyone, and the sore arm plan his check-in number switches on.
import { useState } from 'react';
import { WEEK, WEEK_LINE, regularDay } from '../lib/track';
import { planForRole } from '../plan/cycle';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SECTIONS, applyEdits, type Edit, type Moves, type Section } from '../plan/moves';
import { SectionPanel } from '../pages/ExerciseVideos';
import { StepList } from '../plan/StepList';
import { type ArmState } from '../lib/soreness';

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

/** The regular week, a day at a time, with the team's own changes in it. */
export function PlanGuide({ m, getClient }: { m: Moves; getClient: (() => Promise<SupabaseClient>) | null }) {
  const [change, setChange] = useState<Section | null>(null);
  const picked = SECTIONS.find((s) => s.id === change);
  return (
    <div className="guide">
      <dl className="week-line">{WEEK_LINE.map(([d, x]) => <div key={d}><dt>{d}</dt><dd>{x}</dd></div>)}</dl>
      <WeekDays edits={m.edits} />
      {getClient && m.loaded && (
        <>
          <h3>Change it for everyone</h3>
          <div className="chips">
            {CHANGES.map(([id, label]) => <button key={id} type="button" className={`chip ${id === change ? 'on' : ''}`} aria-pressed={id === change} onClick={() => setChange(id === change ? null : id)}>{label}</button>)}
          </div>
          {picked && <SectionPanel key={picked.id} s={picked} m={m} getClient={getClient} />}
        </>
      )}
      {getClient && !m.loaded && m.error && <p className="error" role="alert">The exercise list didn&rsquo;t load, so it can&rsquo;t be changed right now. Check your connection.</p>}
    </div>
  );
}
const CHANGES: Array<[Section, string]> = [['pre', 'Warm up'], ['throw', 'Throw'], ['post', 'After you throw']];

/** Every exercise in the week, a day at a time, exactly as the app shows it at 100%. */
function WeekDays({ edits }: { edits: Edit[] }) {
  const [i, setI] = useState(2);
  const [date, role] = WEEK[i];
  const { plan: base, focus } = regularDay(planForRole('good', role), role, 'good', { pct: 100, week: 8 }, date);
  const plan = applyEdits(base, edits, true);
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
