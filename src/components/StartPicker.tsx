// Where he starts in the throwing program: one question, one tap (two if he already throws bullpens).
import { useState } from 'react';
import { db } from '../db';
import type { Athlete } from '../types';
import { boiseDate, prettyDate } from '../lib/bullpen';
import { STARTS, suggestStart, type Ramp } from '../lib/ramp';
import { setStart } from '../lib/track';
import type { RecentThrowing } from '../lib/program';

export const startLabel = (a: Pick<Athlete, 'track'>) => STARTS.find((x) => x.id === a.track?.start?.level)?.label ?? 'Team schedule';

export function StartPicker({ a, r, recent, today }: { a: Athlete; r: Ramp; recent: RecentThrowing; today: string }) {
  const cur = a.track?.start ?? null;
  const guess = suggestStart(recent.days, recent.pens, recent.most);
  return (
    <div className="start-pick">
      <h3>How has he been throwing lately?</h3>
      <p className="hint">
        {recent.days === 0 ? 'Nothing recorded in the last 2 weeks, so ask him.' : `Recorded in the last 2 weeks: ${recent.days} throwing day${recent.days === 1 ? '' : 's'}, ${recent.pens} bullpen${recent.pens === 1 ? '' : 's'}${recent.most ? `, most ${recent.most} pitches` : ''}. That points to ${STARTS.find((x) => x.id === guess!.level)!.label}.`}
      </p>
      <div className="start-opts">
        {STARTS.map((s) => (
          <button key={s.id} type="button" className={`start-opt ${cur?.level === s.id ? 'on' : ''}`} aria-pressed={cur?.level === s.id}
            onClick={() => void setStart(db, a, { level: s.id, from: today, ...(s.id === 'pens' ? { pitches: guess?.pitches ?? 20 } : {}) })}>
            <strong>{s.label}</strong><span>{s.hint}</span><span>{s.catchWeeks ? `${s.catchWeeks} weeks of catch, then bullpens` : s.id === 'pens' ? 'Starts at the count he is used to' : 'Bullpens start now, at 20 pitches'}</span>
          </button>
        ))}
      </div>
      {cur?.level === 'pens' && (
        <div className="chips" role="group" aria-label="Most pitches in one bullpen lately">
          <span className="hint">Most in one bullpen lately</span>
          {[20, 25, 30].map((n) => <button key={n} type="button" className={`chip ${cur.pitches === n ? 'on' : ''}`} aria-pressed={cur.pitches === n} onClick={() => void setStart(db, a, { ...cur, pitches: n })}>{n}{n === 30 ? ' or more' : ''}</button>)}
        </div>
      )}
      {cur
        ? <p className="hint">Set {prettyDate(cur.from)}. Pick again any time; it starts over from that day.{r.state === 'catch' ? ` Recorded since then: ${recent.since} throwing day${recent.since === 1 ? '' : 's'}. Check that he did the catch before his first bullpen.` : ''} <button type="button" className="btn ghost" onClick={() => void setStart(db, a, null)}>Put him on the team schedule</button></p>
        : <p className="hint">He is on the team schedule, which starts with a 20-pitch bullpen on January 2.</p>}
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
