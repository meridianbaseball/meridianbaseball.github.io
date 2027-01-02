// A day as one short list: a line per step, tap to see its exercises. On his own phone each line ticks off.
import { Fragment, useContext, createContext } from 'react';
import { ExerciseFigure } from './figures';
import { EX, PLAIN, type Block, type Exercise } from './plans';
import { DRILL_STEP } from '../lib/working';
import { EditsContext, nameOf } from './moves';
import { VideoMark, WatchVideo, useHasVideo } from './videos';

/** Check-offs for the moves inside a step. Left out everywhere but on his own phone, today. */
export interface MoveTicks { on: (title: string, id: string) => boolean; tap: (b: Block, id: string) => void }

/** "About 20 minutes" from the step's note, or how many exercises it has. */
export function stepHint(b: Block): string {
  if (b.title === DRILL_STEP) return b.items[0].name;
  // Throwing steps say how much, not how many drills are inside.
  if (b.title === 'Throw' && b.note && !b.note.startsWith('About')) return b.note.replace(/ (If anything|Throw what|The hard).*$/, '');
  const time = /^About (?:\d+)(?: to \d+)? minutes/.exec(b.note ?? '')?.[0];
  return time ?? (b.items.length ? `${b.items.length} exercise${b.items.length === 1 ? '' : 's'}` : b.note ?? '');
}

/** `checkedIn` puts his finished check-in in front as step 1. */
export function StepList({ blocks, done, onTick, moves, checkedIn }: { moves?: MoveTicks; checkedIn?: boolean; blocks: Block[]; done?: string[]; onTick?: (b: Block) => void }) {
  const next = onTick ? blocks.find((b) => !done?.includes(b.title))?.title : undefined;
  return (
    <ol className="steps" aria-label={onTick ? "Today's list" : 'The plan'}>
      {checkedIn && <li className="is-done"><span className="step-num on" aria-hidden="true">{'\u2713'}</span><div className="step-text"><strong>Check-in</strong></div></li>}
      {blocks.map((b, i) => {
        const n = i + (checkedIn ? 2 : 1);
        const on = !!done?.includes(b.title);
        const text = <><strong>{b.title}</strong><span className="hint">{stepHint(b)}</span></>;
        return (
          <li key={b.title} className={`${on ? 'is-done' : ''} ${next === b.title ? 'is-next' : ''}`}>
            {onTick
              ? <button className="step-tick" role="checkbox" aria-checked={on} aria-label={`${b.title} done`} onClick={() => onTick(b)}><span className={`step-num ${on ? 'on' : ''}`} aria-hidden="true">{on ? '\u2713' : n}</span></button>
              : <span className="step-num" aria-hidden="true">{n}</span>}
            {b.items.length === 0 ? <div className="step-text">{text}</div> : (
              <details className="step">
                <summary className="step-text">{text}</summary>
                {b.note && stepHint(b) !== b.note.replace(/\.$/, '') && <p className="hint">{b.note.replace(stepHint(b), '').replace(/^[.,]? /, '').replace(/^./, (c) => c.toUpperCase())}</p>}
                <ExerciseItems items={b.items} isOn={moves && ((id) => moves.on(b.title, id))} onTap={moves && ((id) => moves.tap(b, id))} />
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Off on the Exercise videos page: videos only there, no moving drawings (RJ, Dec 31). */
export const Drawings = createContext(true);

export function ExerciseItems({ items, isOn, onTap }: { items: Exercise[]; isOn?: (id: string) => boolean; onTap?: (id: string) => void }) {
  const hasVideo = useHasVideo();
  const drawings = useContext(Drawings);
  const edits = useContext(EditsContext);
  // A move a coach added has no steps to read: a plain line, or its video.
  const plain = (x: Exercise) => !hasVideo(x.id) && (PLAIN.has(x.id) || (!x.how && !EX[x.id]));
  const tick = (x: Exercise) => onTap && <button type="button" className="move-tick" role="checkbox" aria-checked={!!isOn?.(x.id)} aria-label={`${x.name} done`} onClick={() => onTap(x.id)}><span className={`step-num ${isOn?.(x.id) ? 'on' : ''}`} aria-hidden="true">{isOn?.(x.id) ? '\u2713' : ''}</span></button>;
  const row = `ex-item${onTap ? ' can-tick' : ''}`;
  return (
    <ol className="ex-list">
      {items.map((x, i) => (
        <Fragment key={x.id}>
        {x.part && x.part !== items[i - 1]?.part && <li className="ex-part">{x.part}</li>}
        {plain(x) ? <li className={row}><div className="ex-text"><strong>{x.name}</strong>{x.dose && <span className="dose">{x.dose}</span>}{x.how && <p className="hint">{x.how}</p>}</div>{tick(x)}</li> : <li className={row}>
          <details className="ex-text">
            <summary>{hasVideo(x.id) ? <span className="ex-play" aria-hidden="true">&#9654;</span> : drawings && <ExerciseFigure id={x.id} size={56} />}<strong>{x.name}</strong>{x.dose && <span className="dose">{x.dose}</span>}{x.why && <span className="why">{x.why}</span>}<VideoMark id={x.id} label={x.how ? undefined : 'Video'} /></summary>
            {x.how && <p className="hint">{x.how}</p>}
            <WatchVideo id={x.id} />
            {x.alt && (
              <div className="ex-alt">
                <strong>Or: {nameOf(edits, x.alt, EX[x.alt].name)}</strong><span className="dose">{EX[x.alt].dose}</span>
                <p className="hint">{EX[x.alt].how}</p>
                <WatchVideo id={x.alt} />
              </div>
            )}
          </details>
          {tick(x)}
        </li>}
        </Fragment>
      ))}
    </ol>
  );
}
