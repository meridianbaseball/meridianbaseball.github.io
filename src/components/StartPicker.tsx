// Where he starts in the throwing program: one question, one tap (two if he already throws bullpens).
import { useState } from 'react';
import { db } from '../db';
import type { Athlete, Start } from '../types';
import { boiseDate, prettyDate } from '../lib/bullpen';
import { STARTS, suggestStart, type Ramp } from '../lib/ramp';
import { keepGoing, setStart } from '../lib/track';
import type { Ask, RecentThrowing } from '../lib/program';

export const startLabel = (a: Pick<Athlete, 'track'>) => STARTS.find((x) => x.id === a.track?.start?.level)?.label ?? 'Team schedule';

/** The question itself when the app needs an answer. Otherwise he carries on, and a small line is there to fix a wrong pick. */
export function StartBox(p: { a: Athlete; r: Ramp; recent: RecentThrowing; ask: Ask; today: string }) {
  if (p.ask) return <StartPicker {...p} />;
  if (p.r.state === 'stopped') return null;
  return <details className="ramp-more"><summary>Picked the wrong answer? Change it</summary><StartPicker {...p} /></details>;
}

export function StartPicker({ a, r, recent, ask, today }: { a: Athlete; r: Ramp; recent: RecentThrowing; ask: Ask; today: string }) {
  const cur = a.track?.start ?? null;
  const guess = suggestStart(recent.days, recent.pens, recent.most);
  // Bullpens need one more answer before anything is saved.
  const [pens, setPens] = useState(false);
  const save = (s: Start) => { setPens(false); void setStart(db, a, s, today); };
  return (
    <div className="start-pick">
      <h3>Ask him: how much have you thrown lately?</h3>
      {ask?.why === 'gap' && <p>Nothing is on record since {prettyDate(ask.since)}. If he kept throwing the whole time, <button type="button" className="btn" onClick={() => void keepGoing(db, a, today)}>He never stopped, keep going</button></p>}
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
      {cur && <p className="hint">Picked {prettyDate(cur.from)}. A new pick starts over from today.{r.state === 'catch' ? ` Throwing days on record since then: ${recent.since}. Ask if he did the catch before his first bullpen.` : ''} <button type="button" className="btn ghost" onClick={() => void setStart(db, a, null, today)}>Put him on the team schedule instead</button></p>}
    </div>
  );
}

const OUTING_KINDS = ['Live hitters', 'Simulated game', 'Game', 'Bullpen not charted'];
/** Throwing the app didn't chart. */
export function AddThrowing({ id }: { id: string }) {
  const today = boiseDate();
  const [date, setDate] = useState(today);
  const [count, setCount] = useState('');
  const [kind, setKind] = useState(OUTING_KINDS[0]);
  const [msg, setMsg] = useState('');
  async function addOuting() {
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1 || n > 150) { setMsg('Enter the pitches he threw, 1 to 150.'); return; }
    if (date > today) { setMsg('That date has not happened yet.'); return; }
    await db.otherThrows.add({ athleteId: id, date, kind: 'outing', count: n, note: kind, at: new Date().toISOString() });
    setCount('');
    setMsg(`Saved: ${n} pitches, ${kind.toLowerCase()}, ${prettyDate(date)}.`);
  }
  async function addCatch() {
    await db.otherThrows.add({ athleteId: id, date: today, kind: 'catch', count: 0, note: 'Throwing day', at: new Date().toISOString() });
    setMsg('Saved a throwing day for today.');
  }
  return (
    <>
      <div className="row"><button className="btn" onClick={addCatch}>He played catch today</button></div>
      <div className="row">
        <label>What he threw <select value={kind} onChange={(e) => setKind(e.target.value)}>{OUTING_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
        <label>Date <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Pitches <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))} size={4} /></label>
        <button className="btn primary" onClick={addOuting}>Save</button>
      </div>
      {msg && <p className="saved" role="status">{msg}</p>}
    </>
  );
}
