import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../db';
import { navigate } from '../components/common';
import { GRADES } from '../lib/grade';
import { planList, saveList, type Planned } from '../lib/rosterList';

const NOTE: Record<Planned['status'], string> = { new: '', match: 'Already on the roster, so this adds to his card', twice: 'Listed twice, skipped', name: 'Needs a last name, skipped' };

/** Paste a roster of position players, check how each line was read, add them all. */
export function AddList() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const athletes = useLiveQuery(() => db.athletes.toArray(), []);
  const rows = useMemo(() => planList(text, athletes ?? []), [text, athletes]);
  const good = rows.filter((r) => r.status === 'new' || r.status === 'match');
  return (
    <div className="form">
      <header className="page-head"><button className="btn ghost" onClick={() => navigate('/roster')}>Roster</button><h1>Add position players</h1></header>
      <section className="panel">
        <label>One player per line<textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="words" autoCorrect="off" spellCheck={false} /></label>
        <p className="hint">First and last name, then any of: number, grade, positions, bats/throws. Copying from a spreadsheet works too.</p>
      </section>
      {rows.length > 0 && (
        <section className="panel" aria-label="Check the list">
          <h2>Check the list</h2>
          <ul className="log-list">
            {rows.map((r, i) => (
              <li key={i}>
                <span><strong>{r.firstName} {r.lastName}</strong>{NOTE[r.status] && <><br /><span className="hint">{NOTE[r.status]}</span></>}</span>
                <span className="hint">{[r.jersey && `#${r.jersey}`, GRADES.find(([n]) => n === r.grade)?.[1], r.positions.join(', ') || 'No position', r.bats && `${r.bats}/${r.throws}`].filter(Boolean).join(' \u00b7 ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="row sticky-actions">
        <button className="btn primary" disabled={!good.length || busy} onClick={async () => { setBusy(true); await saveList(db, good); localStorage.setItem('roster-side', 'field'); navigate('/roster'); }}>{good.length ? `Save ${good.length} player${good.length === 1 ? '' : 's'}` : 'Save'}</button>
        <button className="btn ghost" onClick={() => navigate('/roster')}>Cancel</button>
      </div>
    </div>
  );
}
