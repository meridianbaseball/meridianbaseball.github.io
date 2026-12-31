// Where he starts in the throwing program: one question, one tap (two if he already throws bullpens).
import { useState } from 'react';
import type { Start, Track } from '../types';
import { prettyDate } from '../lib/bullpen';
import { STARTS, suggestStart, type Ramp } from '../lib/ramp';
import { answered } from '../lib/track';
import type { Ask, RecentThrowing } from '../lib/program';

export const startLabel = (t: Track | null | undefined) => STARTS.find((x) => x.id === t?.start?.level)?.label ?? 'Team schedule';

/** The question itself when the app needs an answer. Otherwise he carries on, and a small line is there to fix a wrong pick. */
interface Props { track: Track | null | undefined; r: Ramp; recent: RecentThrowing; ask: Ask; today: string; onSave: (t: Track) => void }
export function StartBox(p: Props) {
  if (p.ask) return <StartPicker {...p} />;
  if (p.r.state === 'stopped') return null;
  return <details className="ramp-more"><summary>Picked the wrong answer? Change it</summary><StartPicker {...p} /></details>;
}

export function StartPicker({ track, r, recent, ask, today, onSave }: Props) {
  const cur = track?.start ?? null;
  const guess = suggestStart(recent.days, recent.pens, recent.most);
  // Bullpens need one more answer before anything is saved.
  const [pens, setPens] = useState(false);
  const save = (s: Start) => { setPens(false); onSave(answered(track, today, s)); };
  return (
    <div className="start-pick">
      <h3>Ask him: how much have you thrown lately?</h3>
      {ask?.why === 'gap' && <p>Nothing is on record since {prettyDate(ask.since)}. If he kept throwing the whole time, <button type="button" className="btn" onClick={() => onSave(answered(track, today))}>He never stopped, keep going</button></p>}
      <p>Tap the one that fits him. Not sure between two? Pick the lower one.</p>
      {recent.days > 0 && <p className="hint">On record in the last 2 weeks: {recent.days} throwing day{recent.days === 1 ? '' : 's'}, {recent.pens} bullpen{recent.pens === 1 ? '' : 's'}{recent.most ? `, most ${recent.most} pitches` : ''}.</p>}
      <div className="start-opts">
        {STARTS.map((s) => {
          const on = pens ? s.id === 'pens' : cur?.level === s.id;
          return (
            <div key={s.id}>
              <button type="button" className={`start-opt ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => (s.id === 'pens' ? setPens(true) : save({ level: s.id, from: today }))}>
                <strong>{s.pick}</strong><span>Next: {s.next}</span>
              </button>
              {s.id === 'pens' && pens && (
                <div className="start-more" role="group" aria-label="Most pitches in one bullpen">
                  <p><strong>What is the most he threw in one of those bullpens?</strong></p>
                  <div className="chips">{([[20, '20 or fewer'], [25, 'About 25'], [30, '30 or more']] as const).map(([n, t]) => <button key={n} type="button" className={`chip ${(cur?.pitches ?? guess?.pitches) === n ? 'on' : ''}`} onClick={() => save({ level: 'pens', from: today, pitches: n })}>{t}</button>)}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="hint">If his arm hurts, don&rsquo;t pick any of these. Send him to the athletic trainer first.</p>
      {cur && <p className="hint">Picked {prettyDate(cur.from)}. A new pick starts over from today.{r.state === 'catch' ? ` Throwing days on record since then: ${recent.since}. Ask if he did the catch before he throws a bullpen.` : ''} <button type="button" className="btn ghost" onClick={() => onSave(answered(track, today, null))}>Put him on the team schedule instead</button></p>}
    </div>
  );
}
