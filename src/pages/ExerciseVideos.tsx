// The exercises players do, by when they do them. A coach adds, renames, deletes or swaps a video here; every player's app follows.
import { useState } from 'react';
import { DEFAULT_VIDEOS, VideoContext, WatchVideo, searchUrl } from '../plan/videos';
import { SECTIONS, newId, whenFor, saveMove, sectionList, setRemoved, useMoves, type Moves, type Section } from '../plan/moves';
import type { Exercise } from '../plan/plans';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MoveAnimation, MoveStill, hasAnimation } from '../plan/anim/MoveAnimation';
import { SoreLevels } from '../components/PlanEditor';

export function ExerciseVideos() {
  const on = playerAppOn();
  const m = useMoves(on ? ensureCoach : null);
  return (
    <VideoContext.Provider value={m.videos}>
      <div>
        <header className="page-head"><h1>Exercise videos</h1></header>
        {!on ? <p>Turn on automatic saving in Settings first. It sets up your coach login.</p>
          : !m.loaded ? (m.error ? <><p className="error" role="alert">The list didn&rsquo;t load. Check your connection.</p><button className="btn" onClick={() => void m.reload()}>Try again</button></> : <p className="hint">Loading&hellip;</p>)
            : (
              <>
                <p className="hint">Changes show in every player&rsquo;s app and on The plan. A new name or video follows the exercise everywhere.</p>
                {SECTIONS.map((s) => <SectionPanel key={s.id} s={s} m={m} getClient={ensureCoach} />)}
                <section className="moves" aria-label="Sore days"><h2>Sore days</h2><p className="hint">What a 3, 4 or 5 does. The same cards as on The plan.</p><SoreLevels m={m} getClient={ensureCoach} /></section>
              </>
            )}
      </div>
    </VideoContext.Provider>
  );
}

/** One section of the list, with add, edit and delete. The plan page uses it too, so there is one list behind both. */
export function SectionPanel({ s, m, getClient }: { s: (typeof SECTIONS)[number]; m: Moves; getClient: () => Promise<SupabaseClient> }) {
  const { on, off } = sectionList(m.edits, s.id);
  /** The row being edited, or 'new'. */
  const [open, setOpen] = useState<string | null>(null);
  /** The row whose animation is playing. */
  const [show, setShow] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(f: () => Promise<void>, done: string) {
    setBusy(true);
    setMsg('');
    try { await f(); await m.reload(); setOpen(null); setMsg(done); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }
  const remove = (x: Exercise, gone: boolean) => run(async () => setRemoved(await getClient(), m.edits, s.id, x.id, gone), gone ? `${x.name} deleted.` : `${x.name} is back.`);
  const save = (id: string, original?: string) => (d: Draft) => run(async () => saveMove(await getClient(), m.edits, s.id, id, d, original), 'Saved.');
  return (
    <section className="moves" aria-labelledby={`moves-${s.id}`}>
      <h2 id={`moves-${s.id}`}>{s.title}</h2>
      <p className="hint">{s.hint}</p>
      <ul className="video-list">
        {on.map((x) => {
          const base = s.base.find((b) => b.id === x.id);
          const when = whenFor(s.id, x.id, m.edits) || (base ? '' : x.dose ?? '');
          return (
            <li key={x.id} className="panel">
              <div className="move-head">{hasAnimation(x.id) && <MoveStill id={x.id} />}<div><strong>{x.name}</strong>{when && <div className="hint">{when}</div>}</div></div>
              {open === x.id
                ? <MoveForm section={s.id} own={!base} original={!!DEFAULT_VIDEOS[x.id]} start={{ name: x.name, url: m.videos[x.id] ?? DEFAULT_VIDEOS[x.id] ?? '', dose: x.dose ?? '' }} busy={busy} onSave={save(x.id, base?.name)} onCancel={() => setOpen(null)} />
                : (
                  <>
                    {show === x.id && <MoveAnimation id={x.id} name={x.name} />}
                    <div className="row move-acts">
                      {hasAnimation(x.id) && <button className="btn small" aria-expanded={show === x.id} aria-label={`${show === x.id ? 'Hide' : 'Show'} animation, ${x.name}`} onClick={() => setShow(show === x.id ? null : x.id)}>{show === x.id ? 'Hide animation' : 'Animation'}</button>}
                      <WatchVideo id={x.id} />
                      <button className="btn small" disabled={busy} aria-label={`Edit ${x.name}`} onClick={() => { setMsg(''); setOpen(x.id); }}>Edit</button>
                      <button className="btn small ghost danger-text" disabled={busy} aria-label={`Delete ${x.name}`} onClick={() => void remove(x, true)}>Delete</button>
                    </div>
                  </>
                )}
            </li>
          );
        })}
      </ul>
      {msg && <p className="hint" role="status">{msg}</p>}
      {open === 'new'
        ? <div className="panel"><strong>New exercise</strong><MoveForm section={s.id} own start={{ name: '', url: '', dose: '' }} busy={busy} onSave={(d) => save(newId())(d)} onCancel={() => setOpen(null)} /></div>
        : <button className="btn big" onClick={() => { setMsg(''); setOpen('new'); }}>Add new exercise</button>}
      {off.length > 0 && (
        <details className="panel fold">
          <summary><span className="fold-title">Deleted</span><span className="fold-value">{off.length}</span></summary>
          <ul className="fold-body video-list">
            {off.map((x) => <li key={x.id} className="row"><span className="grow">{x.name}</span><button className="btn small" disabled={busy} aria-label={`Put back ${x.name}`} onClick={() => void remove(x, false)}>Put back</button></li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

export interface Draft { name: string; url: string; dose: string }
export function MoveForm({ section, own, original, start, busy, onSave, onCancel }: { section: Section; own: boolean; /** The app came with a video for it. */ original?: boolean; start: Draft; busy: boolean; onSave: (d: Draft) => Promise<void>; onCancel: () => void }) {
  const [d, setD] = useState(start);
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void onSave(d); }}>
      <label>Name<input value={d.name} maxLength={80} required onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
      <label>YouTube link<input inputMode="url" autoCapitalize="none" value={d.url} onChange={(e) => setD({ ...d, url: e.target.value })} /></label>
      <a className={`btn ${d.name.trim() ? '' : 'off'}`} aria-disabled={!d.name.trim()} href={d.name.trim() ? searchUrl(d.name) : undefined} target="_blank" rel="noreferrer">Find on YouTube</a>
      <p className="hint">Open a video, tap Share, then Copy link, and paste it above.{original ? ' Leave the link blank for the original video.' : ''}{own ? '' : ' For a different exercise, delete this one and add a new one, because the steps he reads stay the same here.'}</p>
      {own && <label>Reps or time, if you want one<input value={d.dose} maxLength={80} onChange={(e) => setD({ ...d, dose: e.target.value })} /></label>}
      {own && section !== 'game' && section !== 'postgame' && <p className="hint">Shows on the regular plan. Not on sore days.</p>}
      <div className="row">
        <button className="btn primary" disabled={busy || !d.name.trim()}>{busy ? 'Saving\u2026' : 'Save'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
