// The plan, number by number, as he sees it. Every coach can change the regular plan (the exercise list) and what a 3, 4 or 5 does.
import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BANDS, builtIn, sorePlan, stateFromFeel } from '../lib/soreness';
import { choices, itemThrows, noThrowing, problem, saveLevel, usePlanLevels, type LevelKey, type LevelRow, type SavedItem, type SavedLevel, type SavedStep } from '../lib/planLevels';
import { EX } from '../plan/plans';
import { StepList } from '../plan/StepList';
import { DEFAULT_VIDEOS, VideoContext, saveVideo, searchUrl, youtubeId } from '../plan/videos';
import { PlanGuide } from './TrackPanel';
import { EditsContext, SECTIONS, addedTo, applyEdits, nameOf, newId, renameEverywhere, useMoves, type Edit, type Moves } from '../plan/moves';
import { OwnPlans, loadOwnPlans } from './OwnPlan';

const NAMES: Record<LevelKey, string> = { '3': 'Catch day', '3pen': 'Bullpen day', '4': 'A 4', '5': 'A 5' };
const KEYS: Record<string, LevelKey[]> = { '3': ['3', '3pen'], '4': ['4'], '5': ['5'] };

type Client = (() => Promise<SupabaseClient>) | null;

/** Every number on one page. `getClient` null: the coach login is off, so the plan shows but can't be changed. */
export function PlanBoard({ getClient }: { getClient: Client }) {
  const m = useMoves(getClient);
  const [players, setPlayers] = useState<Awaited<ReturnType<typeof loadOwnPlans>> | null>(null);
  const loadPlayers = useCallback(async () => { if (getClient) setPlayers(await loadOwnPlans(await getClient())); }, [getClient]);
  useEffect(() => { loadPlayers().catch(() => undefined); }, [loadPlayers]);
  return (
    <VideoContext.Provider value={m.videos}><EditsContext.Provider value={m.edits}>
      <p className="hint">Tap a number to see what he does that day.{getClient ? ' Change it there, and every pitcher\u2019s app and the Exercise videos page follow.' : ' Turn on automatic saving in Settings to change it.'}</p>
      <LevelCard i={0}><PlanGuide m={m} getClient={getClient} /></LevelCard>
      <SoreLevels m={m} getClient={getClient} five={getClient && <OwnPlans getClient={getClient} rows={players} reload={loadPlayers} />} own={players?.filter((p) => p.trainer_program.length).length ?? 0} />
      <LevelCard i={4}>
        <p>This one can&rsquo;t be changed, so pain always means stop.</p>
        <p className="hint">Once the athletic trainer clears him: three easy throwing days, then his next bullpen. A missed bullpen is never made up.</p>
      </LevelCard>
      <p className="hint">Sore in the same spot at two check-ins in a row, 3 or higher: athletic trainer, and he gets the built-in day until then.</p>
    </EditsContext.Provider></VideoContext.Provider>
  );
}

/** The 3, 4 and 5, here and at the bottom of the Exercise videos page: the same cards on the same saved plan. */
export function SoreLevels({ m, getClient, five, own = 0 }: { m: Moves; getClient: Client; five?: ReactNode; own?: number }) {
  const { rows, levels, reload } = usePlanLevels(getClient);
  return (
    <EditsContext.Provider value={m.edits}>
      {[1, 2, 3].map((i) => (
        <LevelCard key={i} i={i} tag={i === 3 && own > 0 ? `${own} on his own plan` : ''}>
          <LevelBox keys={KEYS[BANDS[i].range]} rows={rows} levels={levels} getClient={getClient} reload={async () => { await Promise.all([reload(), m.reload()]); }} />
          {i === 3 && five}
        </LevelCard>
      ))}
    </EditsContext.Provider>
  );
}

function LevelCard({ i, tag, children }: { i: number; tag?: string; children: ReactNode }) {
  const b = BANDS[i];
  return (
    <details className={`panel level l${i}`}>
      <summary><span className="level-num">{b.range}</span><span className="grow"><strong>{b.name}</strong><span className="hint">{b.feels}</span></span>{tag && <span className="pill">{tag}</span>}</summary>
      <p>{b.today}</p>
      {children}
    </details>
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

/** A name and a video belong to the exercise, so changing them here changes them everywhere. Held until he saves. */
type Shared = Record<string, { name?: string; url?: string }>;

function LevelEditor({ k, row, getClient, onClose }: { k: LevelKey; row?: LevelRow; getClient: () => Promise<SupabaseClient>; onClose: () => Promise<void> }) {
  // Held from when he tapped Edit, so a background refresh never moves the page under him.
  const [was] = useState(row?.updated_at ?? null);
  const [d, setD] = useState<SavedLevel>(() => {
    const x = structuredClone(row?.data ?? builtIn(k));
    // Every exercise gets an id, so it can have a video.
    return { ...x, steps: x.steps.map((s) => ({ ...s, items: s.items.map((y) => (y.id ? y : { ...y, id: newId() })) })) };
  });
  const [shared, setShared] = useState<Shared>({});
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [undo, setUndo] = useState(false);
  const edits = useContext(EditsContext);
  const videos = useContext(VideoContext);
  const added = teamAdded(edits, k);
  const isShared = (id: string) => !!EX[id] || edits.some((e) => e.exercise_id === id && e.added);
  const nameNow = (x: SavedItem) => shared[x.id!]?.name ?? (isShared(x.id!) ? (EX[x.id!] && x.name && x.id !== 'wristCurls' ? x.name : nameOf(edits, x.id!, x.name ?? EX[x.id!]?.name ?? '')) : x.name ?? '');
  const options = [...choices(k).map((x) => ({ ...x, name: nameOf(edits, x.id, x.name) })), ...added].sort((a, b) => a.name.localeCompare(b.name));
  // Deleted from the team's list, so his app leaves it out here too.
  const gone = (title: string, id: string) => !!EX[id] && applyEdits({ headline: '', say: [], blocks: [{ title, items: [EX[id]] }] }, edits, false).blocks.length === 0;
  const step = (i: number, s: Partial<SavedStep> | null) => setD({ ...d, steps: s ? d.steps.map((x, j) => (j === i ? { ...x, ...s } : x)) : d.steps.filter((_, j) => j !== i) });
  const item = (i: number, n: number, x: Partial<SavedItem> | null) => step(i, { items: x ? d.steps[i].items.map((y, j) => (j === n ? { ...y, ...x } : y)) : d.steps[i].items.filter((_, j) => j !== n) });
  const up = (i: number, n: number) => { const l = [...d.steps[i].items]; [l[n - 1], l[n]] = [l[n], l[n - 1]]; step(i, { items: l }); setOpen(null); };
  const add = (i: number, v: string) => {
    const t = added.find((x) => x.id === v);
    const x: SavedItem = v === OWN ? { id: newId(), name: '', dose: '', how: '' } : t ? { id: v, name: t.name, dose: t.dose ?? '' } : { id: v };
    step(i, { items: [...d.steps[i].items, x] });
    if (v === OWN) setOpen(x.id!);
  };

  async function save(data: SavedLevel | null) {
    // The rules read the names he will see, not the ones the app came with.
    const bad = data && (problem(k, { ...data, steps: data.steps.map((s) => ({ ...s, items: s.items.map((x) => ({ ...x, name: nameNow(x) })) })) })
      ?? (Object.values(shared).some((x) => x.url?.trim() && !youtubeId(x.url)) ? 'Paste a link from youtube.com or youtu.be.' : null));
    if (bad) { setError(bad); return; }
    setBusy(true);
    setError('');
    try {
      const sb = await getClient();
      const used = new Set(data?.steps.flatMap((s) => s.items.map((x) => x.id)));
      for (const [id, x] of Object.entries(data ? shared : {})) {
        if (!used.has(id)) continue;
        if (x.name !== undefined) await renameEverywhere(sb, edits, id, x.name.trim());
        if (x.url !== undefined) await saveVideo(sb, id, x.url.trim() && x.url.trim() !== DEFAULT_VIDEOS[id] ? x.url : null);
      }
      await saveLevel(sb, k, data, was);
      await onClose();
    } catch (e) { setError(navigator.onLine ? (e as Error).message : 'No connection. Try again when you have signal.'); setBusy(false); }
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
              const id = x.id!;
              const key = `${i}:${id}`;
              const name = nameNow(x);
              const label = name || 'new exercise';
              const dose = x.dose ?? EX[id]?.dose ?? '';
              const isOpen = open === key || open === id;
              return (
                <li key={id}>
                  <div className="edit-line">
                    <span className="grow"><strong>{name || 'New exercise'}</strong><span className="hint">{gone(s.title, id) ? 'Deleted on the Exercise videos page, so players don\u2019t see it.' : dose}</span></span>
                    <button type="button" className="btn small" aria-expanded={isOpen} aria-label={`${isOpen ? 'Close' : 'Edit'} ${label}`} onClick={() => setOpen(isOpen ? null : key)}>{isOpen ? 'Close' : 'Edit'}</button>
                    <button type="button" className="btn small ghost danger-text" aria-label={`Remove ${label}`} onClick={() => item(i, n, null)}>Remove</button>
                  </div>
                  {isOpen && (
                    <div className="stack">
                      <label>Name<input value={name} maxLength={80} onChange={(e) => {
                        if (isShared(id)) { setShared({ ...shared, [id]: { ...shared[id], name: e.target.value } }); if (EX[id] && x.name !== undefined) item(i, n, { name: undefined }); } else item(i, n, { name: e.target.value });
                      }} /></label>
                      <label>How much<input value={dose} maxLength={80} onChange={(e) => item(i, n, { dose: e.target.value })} /></label>
                      <label>How to do it<textarea rows={4} maxLength={800} value={x.how ?? EX[id]?.how ?? ''} onChange={(e) => item(i, n, { how: e.target.value })} /></label>
                      <label>YouTube link<input inputMode="url" autoCapitalize="none" value={shared[id]?.url ?? videos[id] ?? DEFAULT_VIDEOS[id] ?? ''} onChange={(e) => setShared({ ...shared, [id]: { ...shared[id], url: e.target.value } })} /></label>
                      {isShared(id) && <p className="hint">A new name or link changes this exercise everywhere. How much and how to do it change only here.</p>}
                      <div className="row">
                        {name.trim() && <a className="btn small" href={searchUrl(name)} target="_blank" rel="noreferrer">Find on YouTube</a>}
                        {n > 0 && <button type="button" className="btn small" aria-label={`Move up ${label}`} onClick={() => up(i, n)}>Move up</button>}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <label>Add an exercise
            <select value="" onChange={(e) => { if (e.target.value) add(i, e.target.value); }}>
              <option value="">Pick one</option>
              <option value={OWN}>Type my own</option>
              {options.filter((o) => !s.items.some((x) => x.id === o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <button type="button" className="btn small ghost danger-text" onClick={() => step(i, null)}>Remove step {i + 1}</button>
        </fieldset>
      ))}
      <button type="button" className="btn" onClick={() => setD({ ...d, steps: [...d.steps, { title: '', note: '', items: [] }] })}>Add a step</button>
      {row && (undo ? (
        <div className="row"><span>Put the original plan back for everyone?</span><button type="button" className="btn" disabled={busy} onClick={() => void save(null)}>Yes, put it back</button><button type="button" className="btn ghost" onClick={() => setUndo(false)}>Keep ours</button></div>
      ) : <button type="button" className="btn ghost" onClick={() => setUndo(true)}>Go back to the original</button>)}
      <div className="save-row">
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving\u2026' : 'Save for everyone'}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => void onClose()}>Cancel</button>
        </div>
      </div>
    </form>
  );
}
