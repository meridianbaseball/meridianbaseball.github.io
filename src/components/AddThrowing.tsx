// Throwing nobody charted or logged, added by a coach.
import { useState } from 'react';
import { db } from '../db';
import { boiseDate, prettyDate } from '../lib/bullpen';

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
