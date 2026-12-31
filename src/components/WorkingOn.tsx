import { useState } from 'react';
import type { DayDrill, Working } from '../types';
import { DRILL_PRESETS } from '../lib/drillPresets';
import { isSet, nextWorking } from '../lib/working';
import { prettyDate } from '../lib/bullpen';

/** What he is working on and the cue. The same few lines for a coach charting him and for the pitcher. */
export function WorkingLines({ what, cue, drill, you, title }: { what: string; cue: string; drill?: string; you?: boolean; title?: string }) {
  return (
    <>
      <h2>{title ?? (you ? 'What you\u2019re working on' : 'Working on')}</h2>
      {what && <p className="big-line">{what}</p>}
      {cue && <p className="cue"><span>Cue</span>{cue}</p>}
      {drill && <p className="hint">Daily drill: {drill}</p>}
    </>
  );
}

/** A coach's card: shows it, and changes it in place. `history` is his own page: taking it off lives there, away from quick taps while charting. */
export function WorkingOn({ value, today, onSave, history, plain }: { value: Working | null | undefined; today: string; onSave: (w: Working) => Promise<void>; history?: boolean; /** Hitting, fielding and mental: no throwing-day drill, and a hint of its own. */ plain?: { hint: string } }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const set = isSet(value);
  async function save(d: { what: string; cue: string; drill: DayDrill | null }) {
    setError('');
    try { await onSave(nextWorking(value, d, today)); setOpen(false); } catch { setError('That didn\u2019t save. Check your connection and try again.'); }
  }
  if (!open && !set && !history) return <p className="working-add"><button className="btn small" onClick={() => setOpen(true)}>Add what he&rsquo;s working on</button></p>;
  return (
    <section className="panel working" aria-label="Working on">
      {open ? <Form plain={plain} value={value} onSave={save} onCancel={() => setOpen(false)} /> : (
        <>
          {set ? <WorkingLines what={value.what} cue={value.cue} drill={value.drill?.name} /> : <h2>Working on</h2>}
          <div className="row">
            <button className="btn small" onClick={() => setOpen(true)}>{set ? 'Change' : 'Add one thing and a cue'}</button>
            {set && history && <button className="btn small ghost" onClick={() => void save({ what: '', cue: '', drill: null })}>He&rsquo;s got it, take it off</button>}
          </div>
          {history && !!value?.log.length && (
            <details className="ramp-more"><summary>Worked on before</summary>
              <ul className="log-list">{value.log.map((x) => <li key={x.what + x.to}><span>{x.what}</span><span className="hint">{prettyDate(x.from)} to {prettyDate(x.to)}</span></li>)}</ul>
            </details>
          )}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

const OWN = 'own';
/** Everyday catch play is already in his plan, so it is not offered as a drill. */
const LIST = DRILL_PRESETS.filter((d) => d.id !== 'catchLongToss');
const GROUPS = ['Every plan', 'Delivery drills', 'Power', 'Mobility'] as const;

function Form({ plain, value, onSave, onCancel }: { plain?: { hint: string }; value: Working | null | undefined; onSave: (d: { what: string; cue: string; drill: DayDrill | null }) => Promise<void>; onCancel: () => void }) {
  const [what, setWhat] = useState(value?.what ?? '');
  const [cue, setCue] = useState(value?.cue ?? '');
  const [drill, setDrill] = useState<DayDrill | null>(value?.drill ?? null);
  const [busy, setBusy] = useState(false);
  const edit = (x: Partial<DayDrill>) => setDrill((d) => d && { ...d, ...x });
  const pick = (id: string) => {
    const p = LIST.find((d) => d.id === id);
    setDrill(p ? { id: p.id, name: p.name, how: `${p.purpose} ${p.how}`, dose: p.dose, throws: p.throws } : id === OWN ? { id: '', name: '', how: '', dose: '', throws: false } : null);
  };
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      await onSave({ what, cue, drill: drill && { ...drill, name: drill.name.trim(), how: drill.how.trim(), dose: drill.dose.trim() } });
      setBusy(false);
    }}>
      <label>Working on, one thing<input value={what} onChange={(e) => setWhat(e.target.value)} maxLength={80} /></label>
      <label>Cue to give him<input value={cue} onChange={(e) => setCue(e.target.value)} maxLength={120} /></label>
      {!plain && <label>Drill in his day
        <select value={drill ? drill.id || OWN : ''} onChange={(e) => pick(e.target.value)}>
          <option value="">No drill</option>
          <option value={OWN}>Type my own</option>
          {GROUPS.map((g) => <optgroup key={g} label={g}>{LIST.filter((d) => d.group === g).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>)}
        </select>
      </label>}
      {!plain && drill && (
        <>
          {!drill.id && <label>Drill name<input value={drill.name} onChange={(e) => edit({ name: e.target.value })} required maxLength={80} /></label>}
          <label>How to do it<textarea rows={3} value={drill.how} onChange={(e) => edit({ how: e.target.value })} maxLength={600} /></label>
          <label>How much<input value={drill.dose} onChange={(e) => edit({ dose: e.target.value })} maxLength={60} /></label>
          {!drill.id && <label className="check"><input type="checkbox" checked={drill.throws} onChange={(e) => edit({ throws: e.target.checked })} /> He throws a ball in this drill</label>}
          <p className="hint">{drill.throws ? 'Shows on the days he throws and comes out of that day\u2019s throws.' : 'Shows on every regular day.'} It comes off on its own when his arm is sore.</p>
        </>
      )}
      <p className="hint">{plain?.hint ?? 'He and every coach who charts him see this. Leave injuries out of it.'}</p>
      <div className="row">
        <button className="btn primary" disabled={busy || (!what.trim() && !drill)}>Save</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
