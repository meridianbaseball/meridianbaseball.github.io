import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, displayName } from '../db';
import { CONCERN_LABEL, boiseDate, completeFollowUp, prettyDate, resolveConcern } from '../lib/bullpen';
import type { Athlete, Concern } from '../types';

/** Open holds and follow-ups that are due: everyone's on the Roster, or one pitcher's on his page. Hidden when there are none. */
export function Holds({ athleteId }: { athleteId?: string }) {
  const today = boiseDate();
  const data = useLiveQuery(async () => {
    const concerns = athleteId ? await db.concerns.where('athleteId').equals(athleteId).toArray() : await db.concerns.toArray();
    const athletes = new Map((await db.athletes.toArray()).map((a) => [a.id, a]));
    return { concerns, athletes };
  }, [athleteId]);
  if (!data) return null;
  const holds = data.concerns.filter((c) => c.blocking && !c.resolvedAt);
  const followUps = data.concerns.filter((c) => !c.followUpDoneAt && c.followUpDate <= today);
  if (!holds.length && !followUps.length) return null;
  return (
    <section className="panel private">
      <h2>Holds and follow-ups</h2>
      {holds.map((c) => <ConcernRow key={c.id} c={c} athlete={data.athletes.get(c.athleteId)} mode="hold" />)}
      {followUps.map((c) => <ConcernRow key={`f${c.id}`} c={c} athlete={data.athletes.get(c.athleteId)} mode="follow" />)}
    </section>
  );
}

function ConcernRow({ c, athlete, mode }: { c: Concern; athlete: Athlete | undefined; mode: 'hold' | 'follow' }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState('');
  const name = athlete ? displayName(athlete) : 'Removed player';
  async function done() {
    try {
      if (mode === 'hold') await resolveConcern(db, c.id!, text);
      else await completeFollowUp(db, c.id!, text);
      setEditing(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <div className="concern">
      <div className="row">
        <span className="grow">
          <strong>{name}</strong> · {CONCERN_LABEL[c.kind]} · {prettyDate(c.date)}
          {mode === 'follow' && <span className="hint"> · follow-up due {prettyDate(c.followUpDate)}</span>}
          {c.note && <span className="hint"> · {c.note}</span>}
        </span>
        <button className="btn small" onClick={() => setEditing(!editing)}>{mode === 'hold' ? 'Record return' : 'Record follow-up'}</button>
      </div>
      {editing && (
        <div className="stack">
          <label>
            {mode === 'hold' ? 'Who cleared him, and through what school process' : 'What he reported'}
            <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="row"><button className="btn primary" onClick={done}>Save</button></div>
          {err && <p className="error">{err}</p>}
        </div>
      )}
    </div>
  );
}
