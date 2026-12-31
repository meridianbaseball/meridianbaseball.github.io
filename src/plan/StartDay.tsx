// Game day for the starting pitcher: 45 minutes, in the order Trevor Bauer uses (loosen up, bands, med ball, catch,
// mound), without the max-distance long toss and with a shorter bullpen. Claude's draft for RJ, the trainer and the strength coach.
import { useState } from 'react';
import { addMinutes, clock, type SchedEvent } from '../lib/schedule';
import { AFTER as PLAN_AFTER, EX, bandSeries, type Block } from './plans';
import { ExerciseItems } from './StepList';
import { WatchVideo } from './videos';

/** Minutes before the first pitch that each step starts. */
export const START_ROUTINE: Array<Block & { before: number }> = [
  { before: 45, title: 'Loosen up', note: 'About 9 minutes. Break a sweat.', items: [EX.dynamic, EX.hip9090, EX.openBooks] },
  { before: 36, title: 'Bands, light', note: 'About 5 minutes. Easy, not a workout.', items: bandSeries.map((x) => ({ ...x, dose: '8 easy reps' })) },
  { before: 31, title: 'Med ball', note: 'About 3 minutes.', items: [{ ...EX.medballRotation, dose: '5 each side' }] },
  { before: 28, title: 'Catch play', note: 'About 12 minutes.', items: [{ ...EX.catchPlay, dose: 'Back, then in', how: 'Move back on an easy arc until your arm feels loose. Then work back in on a line. Last 5 throws firm, from about 60 feet. Not as far as you can today.' }] },
  { before: 16, title: 'Bullpen', note: '20 to 25 pitches, then stop.', items: [{ ...EX.penCommand, name: 'Get ready for the first hitter', dose: '20 to 25 pitches', how: '8 fastballs to both sides. 6 changeups and curveballs. 6 from the stretch. Then pitch to a pretend first hitter.' }] },
  { before: 5, title: 'Get set', note: 'Water, a few deep breaths, walk out.', items: [] },
];
const AFTER: Block = { title: 'After you pitch', note: 'About 5 minutes.', items: PLAN_AFTER.items };

/** Shown on game days only. Nobody warms up to start on an arm that is not at its normal. */
export function StartDay({ events, day, armOk }: { events: Array<Pick<SchedEvent, 'id' | 'kind' | 'date' | 'start' | 'level' | 'title'>>; day: string; armOk: boolean }) {
  const games = events.filter((e) => e.kind === 'game' && e.date === day);
  const [pick, setPick] = useState(0);
  if (!games.length) return null;
  if (!armOk) return <p className="panel moved-line">Game today. Tell your coach how your arm feels before you warm up.</p>;
  const game = games[Math.min(pick, games.length - 1)];
  const when = (n: number) => (game.start ? clock(addMinutes(game.start, -n)) : `${n} min`);
  return (
    <details className="panel start-day">
      <summary><strong>Starting today?</strong></summary>
      {games.length > 1 && (
        <div className="chips">
          {games.map((g, i) => <button key={g.id} type="button" className={`chip ${i === pick ? 'on' : ''}`} aria-pressed={i === pick} onClick={() => setPick(i)}>{g.level} {g.title}</button>)}
        </div>
      )}
      <p className="hint">{game.start ? `First pitch ${clock(game.start)}.` : 'Minutes before first pitch.'} Do this in place of today&rsquo;s list.</p>
      <WatchVideo id="startRoutine" label="Watch Trevor Bauer&rsquo;s routine" />
      <p className="hint">His is longer. Follow the steps and times here.</p>
      <ol className="steps start-steps" aria-label="Start routine">
        {[...START_ROUTINE.map((b) => ({ b, t: when(b.before) })), { b: AFTER, t: 'After' }].map(({ b, t }) => (
          <li key={b.title}>
            <span className="start-when">{t}</span>
            {b.items.length === 0 ? <div className="step-text"><strong>{b.title}</strong><span className="hint">{b.note}</span></div> : (
              <details className="step">
                <summary className="step-text"><strong>{b.title}</strong><span className="hint">{b.note}</span></summary>
                <ExerciseItems items={b.items} />
              </details>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
