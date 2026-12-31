// One pitcher's own plan, from what the athletic trainer says. It takes the place of the team plan at every number until a coach ends it.
// The app never writes any of it: every line is typed in by a coach.
import { isPitcher } from '../lib/positions';
import { useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { must, setTrainerProgram, type RemotePlayer } from '../lib/playerApp';

/** As he sees it. `sore` = he checked in at a 4 or 5 today, when nobody throws. */
export function OwnPlan({ lines, note, sore, children }: { lines: string[]; note: string; sore?: boolean; children?: ReactNode }) {
  return (
    <section className="panel trainer">
      <h2>From the athletic trainer</h2>
      {sore && <p><strong>No throwing today at a 4 or 5, even if it is on this list. Check with the athletic trainer before you do the rest.</strong></p>}
      {note && <p>{note}</p>}
      <ol className="ex-list">{lines.map((x, i) => <li key={i}><strong>{x}</strong></li>)}</ol>
      {children}
      <p className="hint">Do this in place of the regular plan until the athletic trainer says you&rsquo;re done. If anything hurts, stop and tell them.</p>
    </section>
  );
}

const MAX = 20;

export function OwnPlanEditor({ lines, note: savedNote, onSave }: { lines: string[]; note: string; onSave: (lines: string[], note: string) => Promise<void> }) {
  const [text, setText] = useState(lines.join('\n'));
  const [note, setNote] = useState(savedNote);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState('');
  const active = lines.length > 0;
  const typed = text.split('\n').map((x) => x.trim()).filter(Boolean);
  const changed = text !== lines.join('\n') || note !== savedNote;
  async function save(l: string[], n: string) {
    setBusy(true);
    setError('');
    try { await onSave(l, n); setEnding(false); } catch { setError('That didn\u2019t save. Check your connection and try again.'); } finally { setBusy(false); }
  }
  return (
    <div className={`private-box ${active ? 'trainer-on' : ''}`}>
      <p className="label">His own plan{active ? ': showing on his phone' : ''}</p>
      <p className="hint">Only what the athletic trainer gave him, one line each with sets and reps. It replaces the team plan at every number until you end it. Write what to do, not what the injury is.</p>
      <label>What he does<textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <label>Note from the trainer<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
      {typed.length > MAX && <p className="error">That is {typed.length} lines. Keep it to {MAX}.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {ending ? (
        <div className="row">
          <span>The athletic trainer cleared him? He goes back to the regular plan today, so check where he starts under Throwing program first.</span>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save([], '')}>Yes, end his plan</button>
          <button type="button" className="btn ghost" onClick={() => setEnding(false)}>Keep it</button>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="btn primary" disabled={busy || !changed || !typed.length || typed.length > MAX} onClick={() => void save(typed, note)}>{busy ? 'Saving\u2026' : 'Save his plan'}</button>
          {active && <button type="button" className="btn ghost" disabled={busy} onClick={() => setEnding(true)}>Trainer says he&rsquo;s done</button>}
        </div>
      )}
    </div>
  );
}

type Row = Pick<RemotePlayer, 'id' | 'first_name' | 'last_name' | 'trainer_program' | 'trainer_note' | 'staff' | 'positions'>;
export async function loadOwnPlans(sb: SupabaseClient): Promise<Row[]> {
  const rows = must(await sb.from('players').select('id, first_name, last_name, trainer_program, trainer_note, staff, positions').eq('active', true).order('first_name')) as Row[];
  return rows.filter((p) => !p.staff && isPitcher(p)).map((p) => ({ ...p, trainer_program: p.trainer_program ?? [], trainer_note: p.trainer_note ?? '' }));
}

/** Everyone on his own plan, and a way to give a pitcher one. */
export function OwnPlans({ getClient, rows, reload }: { getClient: () => Promise<SupabaseClient>; rows: Row[] | null; reload: () => Promise<void> }) {
  const [pick, setPick] = useState('');
  if (!rows) return <p className="hint">Loading&hellip;</p>;
  const name = (p: Row) => `${p.first_name} ${p.last_name}`;
  const on = rows.filter((p) => p.trainer_program.length);
  const off = rows.filter((p) => !p.trainer_program.length);
  const editor = (p: Row) => <OwnPlanEditor key={p.id + p.trainer_program.join('|') + p.trainer_note} lines={p.trainer_program} note={p.trainer_note} onSave={async (l, n) => { await setTrainerProgram(await getClient(), p.id, l, n); setPick(''); await reload(); }} />;
  const picked = off.find((p) => p.id === pick);
  return (
    <div className="own-plans">
      <h3>His own plan</h3>
      <p className="hint">For a pitcher the athletic trainer is working with. Every injury is different, so each one gets his own.</p>
      {on.map((p) => <details key={p.id} className="own-plan"><summary><strong>{name(p)}</strong> <span className="hint">{p.trainer_program.length} line{p.trainer_program.length === 1 ? '' : 's'}</span></summary>{editor(p)}</details>)}
      {off.length > 0 ? (
        <label>Give a pitcher his own plan
          <select value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Pick a pitcher</option>{off.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}</select>
        </label>
      ) : rows.length === 0 && <p className="hint">Pitchers show here once they have a login.</p>}
      {picked && editor(picked)}
    </div>
  );
}
