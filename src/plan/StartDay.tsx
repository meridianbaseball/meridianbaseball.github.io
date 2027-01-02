// Game day for the starting pitcher: 45 minutes. Its exercises start as the same list as pre throw (RJ, Dec 31) and coaches edit them
// apart from it, under Pre game. The order is Trevor Bauer's (loosen up, bands, med ball, catch,
// mound), without the max-distance long toss and with a shorter bullpen. Claude's draft for RJ, the trainer and the strength coach.
import { useContext, useState } from 'react';
import { addMinutes, clock, type SchedEvent } from '../lib/schedule';
import { EX, armLight, armWarmup, moveWarmup, type Block } from './plans';
import { EditsContext, ROUTINE, editBlock, isRemoved, nameOf, type Section } from './moves';
import { ExerciseItems } from './StepList';
import { moveOn, type DayLog, type TickBlock } from '../lib/dayLog';
import { DEFAULT_VIDEOS, VideoContext, WatchVideo } from './videos';

/** Moves a coach adds to pre game go at the end of this step. */
const ARM_STEP = 'Get your arm ready';
/** Minutes before the first pitch that each step starts. */
export const START_ROUTINE: Array<Block & { before: number }> = [
  { before: 45, title: 'Get moving', note: 'About 8 minutes. Break a sweat.', items: moveWarmup },
  { before: 36, title: ARM_STEP, note: 'About 8 minutes. Easy, not a workout.', items: [...armWarmup.slice(moveWarmup.length), EX.firmFrontLeg].map((x) => ({ ...x, part: undefined })) },
  { before: 28, title: 'Catch play', note: 'About 12 minutes.', items: [{ ...EX.catchPlay, dose: 'Back, then in', how: 'Move back on an easy arc until your arm feels loose. Then work back in on a line. Last 5 throws firm, from about 60 feet. Not as far as you can today.' }] },
  { before: 16, title: 'Bullpen', note: '20 to 25 pitches, then stop.', items: [{ ...EX.pen, name: 'Get ready for the first hitter', dose: '20 to 25 pitches', how: '8 fastballs to both sides. 6 changeups and curveballs. 6 from the stretch. Then pitch to a pretend first hitter.' }] },
  { before: 5, title: 'Get set', note: 'Water, a few deep breaths, walk out.', items: [] },
];
/** After a game, starter or reliever: the post throw moves at their light daily dose, edited under Post game (RJ, Dec 31). */
export const POST_GAME: Block = { title: 'Pitched today?', note: 'About 12 minutes. One light set of each, then stretch. If your arm hurts, skip it and tell your coach.', items: [...armLight, EX.sleeperStretch] };

const START_BLOCK: TickBlock = { title: 'Starting today?', items: [] };
function AllDone({ log, b, label }: { log: DayLog; b: TickBlock; label: string }) {
  const on = log.marks.parts.includes(b.title);
  return (
    <>
      <button type="button" className="todo-tap" role="checkbox" aria-checked={on} onClick={() => log.step(b, true)}><span className={`todo-box ${on ? 'on' : ''}`} aria-hidden="true">{on ? '\u2713' : ''}</span> {label}</button>
      {log.error && <p className="error" role="alert">{log.error}</p>}
    </>
  );
}

/** Shown on game days only. Nobody warms up to start on an arm that is not at its normal. */
export function StartDay({ events, day, armOk, log }: { log?: DayLog; events: Array<Pick<SchedEvent, 'id' | 'kind' | 'date' | 'start' | 'level' | 'title'>>; day: string; armOk: boolean }) {
  const games = events.filter((e) => e.kind === 'game' && e.date === day);
  const [pick, setPick] = useState(0);
  const edits = useContext(EditsContext);
  const videos = useContext(VideoContext);
  if (!games.length) return null;
  if (!armOk) return <p className="panel moved-line">Game today. Tell your coach how your arm feels before you warm up.</p>;
  const game = games[Math.min(pick, games.length - 1)];
  const steps = START_ROUTINE.map((b) => {
    const s: Section | null = b.before > 30 ? 'game' : null;
    return editBlock(b, edits, s, { add: b.title === ARM_STEP });
  }).filter((b) => b !== null);
  const after = editBlock(POST_GAME, edits, 'postgame');
  const routine = nameOf(edits, ROUTINE.id, ROUTINE.name);
  const his = routine === ROUTINE.name && (!videos[ROUTINE.id] || videos[ROUTINE.id] === DEFAULT_VIDEOS[ROUTINE.id]);
  const when = (n: number) => (game.start ? clock(addMinutes(game.start, -n)) : `${n} min`);
  return (
    <>
    <details className="panel start-day">
      <summary><strong>Starting today?</strong></summary>
      {games.length > 1 && (
        <div className="chips">
          {games.map((g, i) => <button key={g.id} type="button" className={`chip ${i === pick ? 'on' : ''}`} aria-pressed={i === pick} onClick={() => setPick(i)}>{g.level} {g.title}</button>)}
        </div>
      )}
      <p className="hint">{game.start ? `First pitch ${clock(game.start)}.` : 'Minutes before first pitch.'} Do this in place of today&rsquo;s list.</p>
      {!isRemoved(edits, 'game', ROUTINE.id) && <><WatchVideo id={ROUTINE.id} label={`Watch ${routine}`} />{his && <p className="hint">His is longer. Follow the steps and times here.</p>}</>}
      <ol className="steps start-steps" aria-label="Start routine">
        {steps.map((b) => (
          <li key={b.title}>
            <span className="start-when">{when(b.before)}</span>
            {b.items.length === 0 ? <div className="step-text"><strong>{b.title}</strong><span className="hint">{b.note}</span></div> : (
              <details className="step">
                <summary className="step-text"><strong>{b.title}</strong><span className="hint">{b.note}</span></summary>
                <ExerciseItems items={b.items} />
              </details>
            )}
          </li>
        ))}
      </ol>
      {log && <AllDone log={log} b={START_BLOCK} label="I did the start routine" />}
    </details>
    {after && (
      <details className="panel start-day">
        <summary><strong>{after.title}</strong></summary>
        <p className="hint">{after.note}</p>
        <div className="steps"><ExerciseItems items={after.items} isOn={log && ((id) => moveOn(log.marks, after.title, id))} onTap={log && ((id) => log.move(after, id, true))} /></div>
        {log && <AllDone log={log} b={after} label="All done" />}
      </details>
    )}
    </>
  );
}
