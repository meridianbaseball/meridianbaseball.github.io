// Pitches: the library with grips and videos, what he throws, and what would pair with it. The same parts show in the player's app,
// on his page in the coach app and in the coach view.
import { useState, type FormEvent, type ReactNode } from 'react';
import type { Arsenal } from '../types';
import { bestFor, BLANK_ARSENAL, FAMILIES, HALF_VIDEO, PITCHES, QUESTIONS, ROLE_TITLE, mixes, nextArsenal, pairings, pitchById, videoId, type Pitch } from '../lib/pitches';
import { MIN_READS, fastballNow, gaps, pitchSpeed, speedRange } from '../lib/pitchGap';
import type { BullpenSummary } from '../lib/playerApp';
import { WatchVideo } from '../plan/videos';
import { GRIPS, approved, standing, toCheck, type Review, type Reviews } from '../lib/grips';
import { GripCard } from './GripCard';
import { MovePic } from './PitchPics';

type Save = (a: Arsenal) => Promise<unknown>;
const handOf = (v: Arsenal | null | undefined, fallback?: string): 'R' | 'L' => ((v?.hand || fallback) === 'L' ? 'L' : 'R');

/** Runs one save at a time and says so when it fails. */
function useSave(value: Arsenal | null | undefined, onSave?: Save) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = async (c: Partial<Arsenal>) => {
    if (!onSave || busy) return;
    setBusy(true);
    setError('');
    try { await onSave(nextArsenal(value, c)); } catch (e) { setError((e as Error).message || 'That didn\u2019t save.'); } finally { setBusy(false); }
  };
  return { busy, change, error: error ? <p className="error" role="alert">{error}</p> : null };
}

/** Tom House's rule for every pitch. */
export function HalfCard({ more }: { more?: ReactNode }) {
  return (
    <section className="panel half-card" aria-labelledby="half-h">
      <h2 id="half-h">Every pitch: cut the ball in half</h2>
        <div>
          <p>Middle finger on top, thumb right under it. Together they cut the ball in half.</p>
          <p>Now you&rsquo;re pushing through the center, so the ball goes where your hand goes. Off to one side, it slides off that way.</p>
          <p className="hint">Tom House says an eighth of an inch off center is about eight inches at the plate.</p>
        </div>
      <WatchVideo id={HALF_VIDEO} label="Watch Tom House" />
      {more}
    </section>
  );
}

/** A coach's check on each 3D grip. */
export interface GripCheck { onReview: (r: Review) => Promise<void> }

/** reviews: which 3D grips are approved. Without `check` (players), a picture shows only once it is. */
export function PitchLibrary({ value, onSave, hand, extra, reviews = {}, check, pens = [] }: { value?: Arsenal | null; onSave?: Save; hand?: string; extra?: (p: Pitch) => ReactNode; reviews?: Reviews; check?: GripCheck; pens?: readonly BullpenSummary[] }) {
  // One ball is drawn at a time per open pitch, and only while it is open.
  const [open, setOpen] = useState<readonly string[]>([]);
  const { busy, change, error } = useSave(value, onSave);
  const [own, setOwn] = useState<'R' | 'L' | null>(null);
  const h = own ?? handOf(value, hand);
  const throws = value?.throws ?? [];
  const pick = (x: 'R' | 'L') => { setOwn(x); if (onSave) void change({ hand: x }); };
  return (
    <section aria-label="Pitch library" className="pitch-lib">
      <div className="seg" role="group" aria-label="Throwing hand">
        {(['R', 'L'] as const).map((x) => <button key={x} type="button" className={`seg-b ${h === x ? 'on' : ''}`} aria-pressed={h === x} onClick={() => pick(x)}>{x === 'R' ? 'Right-handed' : 'Left-handed'}</button>)}
      </div>
      {error}
      {check && <p className="big-line">{toCheck(reviews) ? `${toCheck(reviews)} of ${PITCHES.length} grips to check` : 'Every grip is checked'}</p>}
      {FAMILIES.map((f) => (
        <div key={f.id}>
          <h2>{f.title}</h2>
          {PITCHES.filter((p) => p.family === f.id).map((p) => (
            <details key={p.id} className="panel fold" id={`pitch-${p.id}`} onToggle={(e) => { const now = e.currentTarget.open; setOpen((o) => (now ? [...o.filter((x) => x !== p.id), p.id] : o.filter((x) => x !== p.id))); }}>
              <summary><span className="fold-title">{p.name}</span><span className="fold-value">{check ? { ok: 'Approved', fix: 'Needs a fix', check: 'Check it' }[standing(reviews, p.id)] : throws.includes(p.id) ? 'Throws it' : value?.learn === p.id ? 'Learning' : p.ask ? 'Ask first' : ''}</span></summary>
              <div className="fold-body">
                <p>{p.does}</p>
                {bestFor(p.id) && <p><strong>Best for, in the big leagues:</strong> {bestFor(p.id)}</p>}
                {check || approved(reviews, p.id)
                  ? open.includes(p.id) && <GripCard id={p.id} name={p.name} hand={h} speed={pitchSpeed(p.id, pens)} />
                  : <><p><strong>Grip:</strong> {p.grip}</p><p><strong>Hand:</strong> {p.hand}</p></>}
                <div className="pitch-pics">
                  <figure><MovePic p={p} hand={h} /><figcaption>From the mound{p.slower ? ', slower' : ''}</figcaption></figure>
                </div>
                {check && <CheckGrip key={`${reviews[p.id]?.status}-${reviews[p.id]?.note}`} id={p.id} reviews={reviews} onReview={check.onReview} />}
                {p.ask && <p><strong>Ask your coach first.</strong> {p.ask}</p>}
                <WatchVideo id={videoId(p.id)} />
                {onSave && (
                  <div className="row pitch-acts">
                    <button type="button" className={`chip ${throws.includes(p.id) ? 'on' : ''}`} aria-pressed={throws.includes(p.id)} disabled={busy} onClick={() => void change({ throws: throws.includes(p.id) ? throws.filter((x) => x !== p.id) : [...throws, p.id] })}>I throw this</button>
                    {!throws.includes(p.id) && <button type="button" className={`chip ${value?.learn === p.id ? 'on' : ''}`} aria-pressed={value?.learn === p.id} disabled={busy} onClick={() => void change({ learn: value?.learn === p.id ? '' : p.id })}>I want to learn this</button>}
                  </div>
                )}
                {extra?.(p)}
              </div>
            </details>
          ))}
        </div>
      ))}
    </section>
  );
}

/** Approve this grip for the pitchers, or say what's wrong with it. */
function CheckGrip({ id, reviews, onReview }: { id: string; reviews: Reviews; onReview: GripCheck['onReview'] }) {
  const was = standing(reviews, id);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState(was === 'fix' ? reviews[id].note : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (status: Review['status'], text: string) => {
    setBusy(true);
    setError('');
    try { await onReview({ pitch_id: id, rev: GRIPS[id].rev, status, note: text }); } catch (e) { setError((e as Error).message || 'That didn\u2019t save.'); } finally { setBusy(false); }
  };
  return (
    <div className="grip-check" role="group" aria-label="Your check">
      <p><strong>{was === 'ok' ? 'Approved. Your pitchers see this grip.' : was === 'fix' ? 'Needs a fix. Your pitchers don\u2019t see it.' : 'Is this grip right? Pitchers see it once you approve it.'}</strong></p>
      {was === 'fix' && !writing && <p>{reviews[id].note}</p>}
      {!GRIPS[id].pros.length && <p className="hint">No big leaguer&rsquo;s own description of this grip was found, so check it closely.</p>}
      {writing ? (
        <form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); void send('fix', note.trim()); }}>
          <label>What&rsquo;s wrong with it?<textarea value={note} onChange={(e) => setNote(e.target.value)} required maxLength={500} /></label>
          <div className="row"><button className="btn primary" disabled={busy || !note.trim()}>Save</button><button type="button" className="btn ghost" onClick={() => setWriting(false)}>Cancel</button></div>
        </form>
      ) : (
        <div className="row">
          {was !== 'ok' && <button type="button" className="btn primary" disabled={busy} onClick={() => void send('ok', '')}>Approve</button>}
          <button type="button" className="btn" disabled={busy} onClick={() => setWriting(true)}>{was === 'ok' ? 'Take it back' : was === 'fix' ? 'Change the note' : 'Needs a fix'}</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

const names = (ids: string[]) => PITCHES.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ');

/** What he throws and the one he wants next. A coach can change it here and give the OK. */
export function MyPitches({ value, onSave, coach }: { value?: Arsenal | null; onSave: Save; coach?: boolean }) {
  const { busy, change, error } = useSave(value, onSave);
  const a = value ?? BLANK_ARSENAL;
  const learn = pitchById(a.learn);
  return (
    <section className="panel" aria-label={coach ? 'Pitches he throws' : 'Your pitches'}>
      <h2>{coach ? 'Pitches he throws' : 'Your pitches'}</h2>
      <p className="big-line">{names(a.throws) || (coach ? 'None picked yet.' : 'Open a pitch below and tap I throw this.')}</p>
      {learn && <p><strong>{a.learnOk ? 'Learning' : 'Wants to learn'}:</strong> {learn.name}.{!coach && ` ${a.learnOk ? 'Your coach said go. Work on it inside your normal bullpen, never extra.' : 'Talk to your coach before you throw it in a bullpen.'}`}</p>}
      {coach && learn && !a.learnOk && learn.ask && <p className="hint">{learn.ask}</p>}
      {coach && learn && (
        <div className="row">
          <button type="button" className={`btn ${a.learnOk ? '' : 'primary'}`} disabled={busy} onClick={() => void change({ learnOk: !a.learnOk })}>{a.learnOk ? 'Take back the OK' : 'OK to start'}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => void change({ learn: '' })}>Not now</button>
        </div>
      )}
      {coach && (
        <details className="pick-pitches">
          <summary>Change his pitches</summary>
          <div className="chips">{PITCHES.map((p) => { const on = a.throws.includes(p.id); return <button key={p.id} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} disabled={busy} onClick={() => void change({ throws: on ? a.throws.filter((x) => x !== p.id) : [...a.throws, p.id] })}>{p.name}</button>; })}</div>
          <p className="hint">His bullpen chart follows this. Close cousins share a button, such as slider and sweeper.</p>
        </details>
      )}
      {error}
    </section>
  );
}

/** How much slower each pitch is than his fastball. Hidden until the radar has enough of both. */
function SpeedGaps({ value, pens, coach }: { value: Arsenal; pens: readonly BullpenSummary[]; coach?: boolean }) {
  const list = gaps(pens, value);
  if (!list.length) return coach ? <div className="pairing"><p className="label">Speed gap</p><p className="hint">Shows after {MIN_READS} radar readings on his fastball and {MIN_READS} on another pitch, in the same bullpens.</p></div> : null;
  return (
    <div className="pairing" role="group" aria-label="Speed gap">
      <p className="label">Speed gap</p>
      {list.map((g) => (
        <div key={g.chart} className="gap-row">
          <p className="big-line">{g.name}: {g.slower >= 0 ? `${g.slower.toFixed(1)} mph slower` : `${(-g.slower).toFixed(1)} mph faster`}</p>
          <p>{g.mph.toFixed(1)} mph, fastball {g.fastball.toFixed(1)}.{g.range && ` Most big leaguers\u2019 gap would put it at ${g.range.lo} to ${g.range.hi}.`}</p>
          {g.tooClose && <p><strong>Close to {coach ? 'his' : 'your'} fastball.</strong> {/Change|change/.test(g.name) ? 'Try holding it deeper in the hand. Keep the same arm speed.' : 'A slower one may get more misses. Keep the same arm speed.'}</p>}
          {coach && <p className="hint">Average of {g.reads} readings, and {g.fastballReads} on his fastball, same bullpens.</p>}
        </div>
      ))}
      {coach && <p className="hint">Big league gap: 2025 and 2026 MLB seasons, Baseball Savant, as a share of fastball speed. Not tested in high school.</p>}
    </div>
  );
}

/** Four quick questions, then what fits. */
export function Pairings({ value, onSave, coach, pens = [] }: { value?: Arsenal | null; onSave: Save; coach?: boolean; /** His bullpens, for the speed gap. */ pens?: readonly BullpenSummary[] }) {
  const { busy, change, error } = useSave(value, onSave);
  const a = value ?? BLANK_ARSENAL;
  const list = pairings(a);
  const mix = mixes(a);
  const fb = fastballNow(pens);
  const aim = (id: string) => { const r = fb && speedRange(id, fb.mph); return r ? <p><strong>Speed to try for:</strong> {r.lo} to {r.hi} mph, off {coach ? 'his' : 'your'} {fb.mph.toFixed(0)} mph average fastball.</p> : null; };
  const noChange = !a.throws.some((id) => pitchById(id)?.family === 'change') && (!a.ch || a.ch === 'none');
  return (
    <section className="panel pairings" aria-label="What pairs well">
      <h2>What pairs well</h2>
      <p className="hint">{coach ? 'What his pitches do, seen from behind him or on slow-mo.' : 'What do your pitches do? Ask your catcher, or have someone film from behind you.'}</p>
      {QUESTIONS.map((q) => (
        <div key={q.id} role="group" aria-label={q.ask}>
          <p className="label">{q.ask}</p>
          <div className="chips">{q.options.map(([v, l]) => <button key={v} type="button" className={`chip ${a[q.id] === v ? 'on' : ''}`} aria-pressed={a[q.id] === v} disabled={busy} onClick={() => void change({ [q.id]: a[q.id] === v ? '' : v })}>{l}</button>)}</div>
        </div>
      ))}
      {error}
      {list.map((x) => (
        <div key={x.role} className="pairing">
          <p className="label">{ROLE_TITLE[x.role]}</p>
          <p className="big-line">{x.pitch.name}{x.have ? (coach ? ' (has it)' : ' (you have it)') : ''}</p>
          {x.why.map((w) => <p key={w}>{w}</p>)}
          {!x.have && aim(x.pitch.id)}
          {x.role === 'bb' && noChange && !x.have && <p><strong>Changeup first.</strong> Add a breaking ball once your fastball and changeup are steady.</p>}
          {x.others.length > 0 && <p className="hint">Also fits: {x.others.map((o) => `${o.name}${o.ask ? ' (ask first)' : ''}`).join(', ')}</p>}
        </div>
      ))}
      <SpeedGaps value={a} pens={pens} coach={coach} />
      {mix.length > 0 && <div className="pairing"><p className="label">{coach ? 'Using what he has' : 'Using what you have'}</p>{mix.map((m) => <p key={m}>{m}</p>)}</div>}
      {(list.length > 0 || mix.length > 0) && <p className="hint">{coach ? 'A place to start, not a verdict. Give a new pitch a few bullpens inside his normal count, then keep the one he can throw for a strike and hitters miss.' : 'A place to start. The best one is the one you can throw for a strike.'}</p>}
    </section>
  );
}
