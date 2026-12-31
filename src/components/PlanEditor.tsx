// The sore arm plan, number by number, as he sees it, with an Edit button on 3, 4 and 5 for every coach.
import { useCallback, useContext, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BANDS, builtIn, sorePlan, stateFromFeel } from '../lib/soreness';
import { choices, itemThrows, noThrowing, problem, saveLevel, usePlanLevels, type LevelKey, type LevelRow, type SavedItem, type SavedLevel, type SavedStep } from '../lib/planLevels';
import { EX } from '../plan/plans';
import { StepList } from '../plan/StepList';
import { VideoContext } from '../plan/videos';
import { EditsContext, SECTIONS, addedTo, applyEdits, nameOf, useMoves, type Edit } from '../plan/moves';
import { OwnPlans, loadOwnPlans } from './OwnPlan';

const NAMES: Record<LevelKey, string> = { '3': 'Catch day', '3pen': 'Bullpen day', '4': 'A 4', '5': 'A 5' };
const KEYS: Record<string, LevelKey[]> = { '3': ['3', '3pen'], '4': ['4'], '5': ['5'] };

/** `getClient` null: the coach login is off, so the plan shows but can't be changed. */
export function SorePlanBoard({ getClient }: { getClient: (() => Promise<SupabaseClient>) | null }) {
  const { rows, levels, reload } = usePlanLevels(getClient);
  const { videos, edits } = useMoves(getClient);
  const [players, setPlayers] = useState<Awaited<ReturnType<typeof loadOwnPlans>> | null>(null);
  const loadPlayers = useCallback(async () => { if (getClient) setPlayers(await loadOwnPlans(await getClient())); }, [getClient]);
  useEffect(() => { loadPlayers().catch(() => undefined); }, [loadPlayers]);
  const own = players?.filter((p) => p.trainer_program.length).length ?? 0;
  return (
    <VideoContext.Provider value={videos}><EditsContext.Provider value={edits}>
      <section aria-label="Sore arm plan">
        <h2>Sore arm plan</h2>
        <p className="hint">Starts on its own from his check-in number, and ends the same way.{getClient ? ' Change what a 3, 4 or 5 does and every pitcher\u2019s app follows.' : ' Turn on automatic saving in Settings to change it.'}</p>
        {BANDS.map((b, i) => {
          const keys = KEYS[b.range];
          return (
            <details key={b.range} className={`panel level l${i}`}>
              <summary><span className="level-num">{b.range}</span><span className="grow"><strong>{b.name}</strong><span className="hint">{b.feels}</span></span>{b.range === '5' && own > 0 && <span className="pill">{own} on his own plan</span>}</summary>
              <p>{b.today}</p>
              {keys && <LevelBox keys={keys} rows={rows} levels={levels} getClient={getClient} reload={reload} />}
              {b.range === '5' && getClient && <OwnPlans getClient={getClient} rows={players} reload={loadPlayers} />}
              {b.range === 'Pain' && <p className="hint">This one stays as it is, so pain always means stop.</p>}
            </details>
          );
        })}
        <p className="hint">After pain, once the athletic trainer clears him: three easy throwing days, then his next bullpen. A missed bullpen is never made up, and a week with one repeats, so he may open the season with a shorter pitch count.</p>
        <p className="hint">Sore in the same spot at two check-ins in a row, 3 or higher: athletic trainer, and he gets the built-in day until then.</p>
      </section>
    </EditsContext.Provider></VideoContext.Provider>
  );
}

function LevelBox({ keys, rows, levels, getClient, reload }: { keys: LevelKey[]; rows: LevelRow[]; levels: ReturnType<typeof usePlanLevels>['levels']; getClient: (() => Promise<SupabaseClient>) | null; reload: () => Promise<void> }) {
  const [k, setK] = useState(keys[0]);
  const [editing, setEditing] = useState(false);
  const edits = useContext(EditsContext);
  const row = rows.find((r) => r.level === k);
  // Exactly the plan his app builds, so what a coach reads here is what he gets.
  const state = { ...stateFromFeel(k === '4' || k === '5' ? 'sore' : 'tired'), five: k === '5' };
  const plan = applyEdits(sorePlan(state, k === '3pen' ? 'bullpen' : 'prep', levels)!, edits, false);
  return (
    <div>
      {keys.length > 1 && !editing && <div className="seg" role="group" aria-label="Which day">{keys.map((x) => <button key={x} type="button" className={`seg-b ${x === k ? 'on' : ''}`} aria-pressed={x === k} onClick={() => setK(x)}>{NAMES[x]}</button>)}</div>}
      {editing && getClient ? (
        <LevelEditor k={k} row={row} getClient={getClient} onClose={async () => { await reload().catch(() => undefined); setEditing(false); }} />
      ) : (
        <>
          {plan.say.length > 0 && <ul className="say">{plan.say.map((s) => <li key={s}>{s}</li>)}</ul>}
          <StepList blocks={plan.blocks} />
          <div className="row">
            {getClient && <button type="button" className="btn primary" onClick={() => setEditing(true)}>Edit {keys.length > 1 ? NAMES[k].toLowerCase() : NAMES[k].toLowerCase().replace('a ', 'the ')}</button>}
            {row && <span className="hint">Changed{row.by_name ? ` by ${row.by_name}` : ''}, {new Date(row.updated_at).toLocaleDateString('en-US', { timeZone: 'America/Boise', month: 'short', day: 'numeric' })}</span>}
          </div>
        </>
      )}
    </div>
  );
}

const OWN = 'own';
/** Exercises coaches added on the Exercise videos page, once each. */
const teamAdded = (edits: Edit[], k: LevelKey) => [...new Map(SECTIONS.flatMap((s) => (noThrowing(k) && s.id === 'throw' ? [] : addedTo(edits, s.id))).map((x) => [x.id, x])).values()].filter((x) => !noThrowing(k) || !itemThrows(x));
function LevelEditor({ k, row, getClient, onClose }: { k: LevelKey; row?: LevelRow; getClient: () => Promise<SupabaseClient>; onClose: () => Promise<void> }) {
  // Held from when he tapped Edit, so a background refresh never moves the page under him.
  const [was] = useState(row?.updated_at ?? null);
  const [d, setD] = useState<SavedLevel>(() => structuredClone(row?.data ?? builtIn(k)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [undo, setUndo] = useState(false);
  const edits = useContext(EditsContext);
  const added = teamAdded(edits, k);
  const options = [...choices(k).map((x) => ({ ...x, name: nameOf(edits, x.id, x.name) })), ...added].sort((a, b) => a.name.localeCompare(b.name));
  // Deleted from the team's list, so his app leaves it out here too.
  const gone = (title: string, id?: string) => !!id && !!EX[id] && applyEdits({ headline: '', say: [], blocks: [{ title, items: [EX[id]] }] }, edits, false).blocks.length === 0;
  const step = (i: number, s: Partial<SavedStep> | null) => setD({ ...d, steps: s ? d.steps.map((x, j) => (j === i ? { ...x, ...s } : x)) : d.steps.filter((_, j) => j !== i) });
  const item = (i: number, n: number, x: Partial<SavedItem> | null) => step(i, { items: x ? d.steps[i].items.map((y, j) => (j === n ? { ...y, ...x } : y)) : d.steps[i].items.filter((_, j) => j !== n) });
  const up = (i: number, n: number) => { const l = [...d.steps[i].items]; [l[n - 1], l[n]] = [l[n], l[n - 1]]; step(i, { items: l }); };

  async function save(data: SavedLevel | null) {
    const bad = data && problem(k, data);
    if (bad) { setError(bad); return; }
    setBusy(true);
    setError('');
    try { await saveLevel(await getClient(), k, data, was); await onClose(); } catch (e) { setError(navigator.onLine ? (e as Error).message : 'No connection. Try again when you have signal.'); setBusy(false); }
  }

  return (
    <form className="level-edit" onSubmit={(e) => { e.preventDefault(); void save(d); }}>
      <label>What he reads first<textarea rows={3} maxLength={400} value={d.say} onChange={(e) => setD({ ...d, say: e.target.value })} /></label>
      {d.steps.map((s, i) => (
        <fieldset key={i}>
          <legend>Step {i + 1}</legend>
          <label>Step name<input value={s.title} maxLength={40} onChange={(e) => step(i, { title: e.target.value })} /></label>
          <label>Time or note<input value={s.note} maxLength={200} onChange={(e) => step(i, { note: e.target.value })} /></label>
          <ul className="edit-items">
            {s.items.map((x, n) => {
              const name = x.name ?? nameOf(edits, x.id ?? '', EX[x.id ?? '']?.name ?? '');
              const label = name || `Exercise ${n + 1}`;
              return (
                <li key={n}>
                  {x.id ? <><strong>{name}</strong>{gone(s.title, x.id) && <p className="hint">Deleted on the Exercise videos page, so players don&rsquo;t see it.</p>}</> : <label>Exercise<input value={x.name ?? ''} maxLength={80} onChange={(e) => item(i, n, { name: e.target.value })} /></label>}
                  <label>How much<input aria-label={`How much: ${label}`} value={x.dose ?? EX[x.id ?? '']?.dose ?? ''} maxLength={80} onChange={(e) => item(i, n, { dose: e.target.value })} /></label>
                  <details><summary>How to do it</summary><textarea aria-label={`How to do it: ${label}`} rows={4} maxLength={800} value={x.how ?? EX[x.id ?? '']?.how ?? ''} onChange={(e) => item(i, n, { how: e.target.value })} /></details>
                  <div className="row">
                    {n > 0 && <button type="button" className="btn small" aria-label={`Move up ${label}`} onClick={() => up(i, n)}>Move up</button>}
                    <button type="button" className="btn small ghost danger-text" aria-label={`Remove ${label}`} onClick={() => item(i, n, null)}>Remove</button>
                  </div>
                </li>
              );
            })}
          </ul>
          <label>Add an exercise
            <select value="" onChange={(e) => { const v = e.target.value; if (v) step(i, { items: [...s.items, v === OWN ? { name: '', dose: '', how: '' } : ((t) => (t ? { id: v, name: t.name, dose: t.dose ?? '' } : { id: v }))(added.find((t) => t.id === v))] }); }}>
              <option value="">Pick one</option>
              <option value={OWN}>Type my own</option>
              {options.filter((o) => !s.items.some((x) => x.id === o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <button type="button" className="btn small ghost danger-text" onClick={() => step(i, null)}>Remove step {i + 1}</button>
        </fieldset>
      ))}
      <button type="button" className="btn" onClick={() => setD({ ...d, steps: [...d.steps, { title: '', note: '', items: [] }] })}>Add a step</button>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row save-row">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving\u2026' : 'Save for everyone'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => void onClose()}>Cancel</button>
      </div>
      {row && (undo ? (
        <div className="row"><span>Put the original plan back for everyone?</span><button type="button" className="btn" disabled={busy} onClick={() => void save(null)}>Yes, put it back</button><button type="button" className="btn ghost" onClick={() => setUndo(false)}>Keep ours</button></div>
      ) : <button type="button" className="btn ghost" onClick={() => setUndo(true)}>Go back to the original</button>)}
    </form>
  );
}
