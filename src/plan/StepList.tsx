// A day as one short list: a line per step, tap to see its exercises. On his own phone each line ticks off.
import { Fragment, useContext, useState, type ReactNode } from 'react';
import { MoveAnimation, MoveStill, hasAnimation } from './anim/MoveAnimation';
import { EX, PLAIN, waysFor, type Block, type Exercise } from './plans';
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

/** What opens under a name: the animation, the words, then a video for when he wants a person to explain it. A move with no animation
 * leads with its video. */
function HowTo({ id, name, how }: { id: string; name: string; how: string }) {
  const moving = hasAnimation(id);
  return (
    <>
      {moving && <MoveAnimation id={id} name={name} />}
      {how && <p className="hint">{how}</p>}
      <div className={moving ? 'explain' : undefined}><WatchVideo id={id} label={moving ? 'See it explained on YouTube' : undefined} /></div>
    </>
  );
}

/** Nothing inside runs until it is opened. */
function Fold({ className, head, children }: { className: string; head: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className={className} onToggle={(e) => { e.stopPropagation(); setOpen(e.currentTarget.open); }}><summary>{head}</summary>{open && children}</details>;
}

export function ExerciseItems({ items, isOn, onTap }: { items: Exercise[]; isOn?: (id: string) => boolean; onTap?: (id: string) => void }) {
  const hasVideo = useHasVideo();
  const edits = useContext(EditsContext);
  // A move a coach added has no steps to read: a plain line, or its video.
  const plain = (x: Exercise) => !hasVideo(x.id) && !hasAnimation(x.id) && (PLAIN.has(x.id) || (!x.how && !EX[x.id]));
  const tick = (x: Exercise) => onTap && <button type="button" className="move-tick" role="checkbox" aria-checked={!!isOn?.(x.id)} aria-label={`${x.name} done`} onClick={() => onTap(x.id)}><span className={`step-num ${isOn?.(x.id) ? 'on' : ''}`} aria-hidden="true">{isOn?.(x.id) ? '\u2713' : ''}</span></button>;
  const picture = (id: string) => (hasAnimation(id) ? <MoveStill id={id} /> : hasVideo(id) ? <span className="ex-play" aria-hidden="true">&#9654;</span> : null);
  const row = `ex-item${onTap ? ' can-tick' : ''}`;
  return (
    <ol className="ex-list">
      {items.map((x, i) => {
        const ways = waysFor(x);
        return (
          <Fragment key={x.id}>
          {x.part && x.part !== items[i - 1]?.part && <li className="ex-part">{x.part}</li>}
          {plain(x) ? <li className={row}><div className="ex-text"><strong>{x.name}</strong>{x.dose && <span className="dose">{x.dose}</span>}{x.how && <p className="hint">{x.how}</p>}</div>{tick(x)}</li> : <li className={row}>
            <Fold className="ex-text" head={<>{picture(x.id)}<strong>{x.name}</strong>{x.dose && <span className="dose">{x.dose}</span>}{x.why && <span className="why">{x.why}</span>}{!hasAnimation(x.id) && <VideoMark id={x.id} label={x.how ? undefined : 'Video'} />}</>}>
              <HowTo id={x.id} name={x.name} how={x.how} />
              {ways.length > 0 && (
                <div className="ex-ways">
                  <strong>{ways.length > 1 ? 'Or do one of these instead' : 'Or do this instead'}</strong>
                  {ways.map((id) => {
                    const name = nameOf(edits, id, EX[id].name);
                    return <Fold key={id} className="ex-way" head={<>{picture(id)}<strong>{name}</strong><span className="dose">{EX[id].dose}</span><span className="why">{EX[id].why}</span></>}><HowTo id={id} name={name} how={EX[id].how} /></Fold>;
                  })}
                </div>
              )}
            </Fold>
            {tick(x)}
          </li>}
          </Fragment>
        );
      })}
    </ol>
  );
}
