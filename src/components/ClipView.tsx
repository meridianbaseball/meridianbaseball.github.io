// Watching slow-mo, for coaches and the player: one clip, or his first bullpen beside his latest from the same angle.
import { useEffect, useRef, useState } from 'react';
import { firstAndLatest, type Shot } from '../lib/clipCloud';
import { angles, type AngleId } from '../lib/clips';
import { MOST_SHAPES, starter, type Mark, type Shape } from '../lib/marks';
import { Drawing } from './Marks';
import type { Hand } from '../types';

type GetUrl = (c: Shot) => Promise<string>;
/** A coach's side only: adds or deletes a mark and hands back what the clip has now. */
export interface Marking { add: (c: Shot, m: Mark) => Promise<Mark[]>; remove: (c: Shot, id: string) => Promise<Mark[]> }
const RATES = [[0.125, '1/8 speed'], [0.25, '1/4 speed'], [1, 'Full speed']] as const;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const speed = (c: Shot) => [c.type, c.mph ? `${c.mph} mph` : 'no speed'].filter(Boolean).join(' \u00b7 ');

function useUrl(clip: Shot, getUrl: GetUrl): { url: string; error: string } {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    let made = '';
    const free = () => { if (made.startsWith('blob:')) URL.revokeObjectURL(made); };
    setUrl('');
    setError('');
    getUrl(clip).then((u) => { made = u; if (live) setUrl(u); else free(); }, (e) => { if (live) setError((e as Error).message || 'This clip didn\u2019t load.'); });
    return () => { live = false; free(); };
    // The same clip moved from the phone to the server keeps playing.
  }, [clip.id]);
  return { url, error };
}

/** Moves whole frames and lands in the middle of one, so rounding never shows its neighbor. */
export const stepTo = (now: number, fps: number, n: number, end: number): number => Math.min(Math.max(0, (Math.floor(now * fps + 0.01) + n + 0.5) / fps), end);

function Video({ clip, getUrl, rate, hold, controls, onSize, onPlay }: { clip: Shot; getUrl: GetUrl; rate: number; hold: (v: HTMLVideoElement | null) => void; controls?: boolean; onSize?: (w: number, h: number) => void; onPlay?: () => void }) {
  const { url, error } = useUrl(clip, getUrl);
  const [bad, setBad] = useState(false);
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; }, [rate, url]);
  if (error || bad) return <p className="error">{error || 'This clip can\u2019t be played here.'}</p>;
  if (!url) return <p className="hint">Loading&hellip;</p>;
  return <video ref={(v) => { ref.current = v; hold(v); }} src={url} controls={controls} playsInline muted preload="auto" onPlay={onPlay} onLoadedMetadata={(e) => { e.currentTarget.playbackRate = rate; onSize?.(e.currentTarget.videoWidth, e.currentTarget.videoHeight); }} onError={() => setBad(true)} />;
}

const Rates = ({ rate, onRate }: { rate: number; onRate: (r: number) => void }) => (
  <div className="chips">{RATES.map(([r, l]) => <button key={r} type="button" className={`chip ${rate === r ? 'on' : ''}`} aria-pressed={rate === r} onClick={() => onRate(r)}>{l}</button>)}</div>
);

/** Slow playback and one frame at a time, with what a coach marked. */
export function SlowPlayer({ clip, getUrl, onDelete, marking }: { clip: Shot; getUrl: GetUrl; onDelete?: () => Promise<void>; marking?: Marking }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [rate, setRate] = useState(0.125);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [marks, setMarks] = useState<Mark[]>(clip.remote?.marks ?? []);
  const [shown, setShown] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ t: number; shapes: Shape[]; say: string } | null>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const step = (n: number) => { const v = ref.current; if (v) { v.pause(); setShown(null); v.currentTime = stepTo(v.currentTime, clip.fps, n, v.duration || clip.seconds); } };
  const show = (m: Mark) => { const v = ref.current; if (!v) return; v.pause(); if (m.id === shown) { setShown(null); return; } v.currentTime = m.t; setShown(m.id); };
  const open = marks.find((m) => m.id === shown);
  const shapes = draft?.shapes ?? open?.shapes;
  const run = async (f: () => Promise<Mark[]>) => {
    setBusy(true);
    setError('');
    try { setMarks(await f()); return true; } catch (e) { setError((e as Error).message || 'That didn\u2019t save. Try again.'); return false; } finally { setBusy(false); }
  };
  const add = (kind: Shape['kind']) => { if (draft && size) setDraft({ ...draft, shapes: [...draft.shapes, starter(kind, ...size)] }); };
  return (
    <div className="film-play">
      <div className="film-frame">
        <Video clip={clip} getUrl={getUrl} rate={rate} hold={(v) => { ref.current = v; }} controls={!draft && !open} onSize={(w, h) => setSize([w, h])} onPlay={() => setShown(null)} />
        {shapes && size && <Drawing shapes={shapes} w={size[0]} h={size[1]} onChange={draft ? (s) => setDraft({ ...draft, shapes: s }) : undefined} />}
      </div>
      {draft ? (
        <div className="film-mark">
          <div className="row">
            <button className="btn" disabled={draft.shapes.length >= MOST_SHAPES} onClick={() => add('line')}>Line</button>
            <button className="btn" disabled={draft.shapes.length >= MOST_SHAPES} onClick={() => add('angle')}>Angle</button>
            <button className="btn" disabled={!draft.shapes.length} onClick={() => setDraft({ ...draft, shapes: draft.shapes.slice(0, -1) })}>Undo</button>
          </div>
          <p className="hint">Drag the dots into place. Angles are estimated from the video, so stand in the same spot each time.</p>
          <label>What to tell him<textarea rows={2} maxLength={300} value={draft.say} onChange={(e) => setDraft({ ...draft, say: e.target.value })} /></label>
          <div className="row">
            <button className="btn primary" disabled={busy || (!draft.shapes.length && !draft.say.trim())} onClick={async () => {
              const m: Mark = { id: crypto.randomUUID(), t: draft.t, shapes: draft.shapes, say: draft.say.trim(), at: new Date().toISOString() };
              if (await run(() => marking!.add(clip, m))) { setDraft(null); setShown(m.id); }
            }}>{busy ? 'Saving\u2026' : 'Save, he\u2019ll see it'}</button>
            <button className="btn" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <Rates rate={rate} onRate={setRate} />
          <div className="row">
            <button className="btn" onClick={() => step(-1)}>Back 1 frame</button>
            <button className="btn" onClick={() => step(1)}>Next frame</button>
          </div>
          {marking && clip.remote && <button className="btn primary big" disabled={!size} onClick={() => { const v = ref.current; if (!v) return; v.pause(); setShown(null); setDraft({ t: v.currentTime, shapes: [], say: '' }); }}>Mark this frame</button>}
          {marking && !clip.remote && <p className="hint">You can draw on it once it has uploaded.</p>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {!draft && marks.length > 0 && (
        <ol className="film-marks" aria-label={marking ? 'Marks' : 'From your coach'}>
          {marks.map((m, i) => (
            <li key={m.id}>
              <button className={`btn mark ${m.id === shown ? 'on' : ''}`} aria-pressed={m.id === shown} onClick={() => show(m)}><strong>{i + 1}</strong> {m.say || 'Show the lines'}</button>
              {marking && m.id === shown && <button className="linklike" disabled={busy} onClick={() => void run(() => marking.remove(clip, m.id))}>Delete this mark</button>}
            </li>
          ))}
        </ol>
      )}
      {onDelete && !draft && (sure
        ? <div className="row"><span>Delete this clip for everyone?</span><button className="btn small danger" onClick={() => { onDelete().catch((e) => { setError((e as Error).message || 'That didn\u2019t delete. Try again.'); setSure(false); }); }}>Delete</button><button className="btn small" onClick={() => setSure(false)}>Keep</button></div>
        : <button className="linklike" onClick={() => setSure(true)}>Delete clip</button>)}
    </div>
  );
}

/** Two bullpens from the same angle. Each slider lines its clip up, then both move together. */
function Compare({ list, throws, getUrl }: { list: readonly Shot[]; throws: Hand; getUrl: GetUrl }) {
  const names = angles(throws);
  const can = names.filter((a) => firstAndLatest(list, a.id));
  const [angle, setAngle] = useState<AngleId>(can[0].id);
  const [pick, setPick] = useState<[string, string] | null>(null);
  const [rate, setRate] = useState(0.125);
  const [playing, setPlaying] = useState(false);
  const [times, setTimes] = useState([0, 0]);
  const vids = useRef<Array<HTMLVideoElement | null>>([null, null]);
  const now = can.some((a) => a.id === angle) ? angle : can[0].id;
  const mine = list.filter((s) => s.angle === now);
  const ends = firstAndLatest(list, now)!;
  const pair = ends.map((d, i) => mine.find((s) => s.id === pick?.[i]) ?? d) as [Shot, Shot];

  // The sliders follow the video while it plays.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setTimes(vids.current.map((v) => v?.currentTime ?? 0));
      if (vids.current.every((v) => !v || v.paused || v.ended)) setPlaying(false);
    }, 100);
    return () => clearInterval(t);
  }, [playing]);
  const reset = () => { vids.current.forEach((v) => v?.pause()); setPlaying(false); setTimes([0, 0]); };
  const seek = (i: number, t: number) => { const v = vids.current[i]; if (v) v.currentTime = t; setTimes((x) => x.map((y, k) => (k === i ? t : y))); };
  const step = (n: number) => {
    setPlaying(false);
    // The same slice of time on both, even if one was filmed at 120.
    const fps = Math.min(pair[0].fps, pair[1].fps);
    vids.current.forEach((v, i) => { if (v) { v.pause(); seek(i, stepTo(v.currentTime, fps, n, v.duration || pair[i].seconds)); } });
  };
  const play = () => {
    if (playing) { vids.current.forEach((v) => v?.pause()); setPlaying(false); return; }
    void Promise.all(vids.current.map((v) => v?.play())).then(() => setPlaying(true), () => setPlaying(false));
  };
  return (
    <div className="film-play">
      {can.length > 1 && <div className="chips">{can.map((a) => <button key={a.id} className={`chip ${a.id === now ? 'on' : ''}`} aria-pressed={a.id === now} onClick={() => { reset(); setPick(null); setAngle(a.id); }}>{a.name}</button>)}</div>}
      {mine.length > 2 && (
        <div className="chips">
          {([['First and latest', mine[0]], ['Last two', mine.at(-2)!]] as const).map(([l, left]) => {
            const on = pair[0].id === left.id && pair[1].id === mine.at(-1)!.id;
            return <button key={l} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => { reset(); setPick([left.id, mine.at(-1)!.id]); }}>{l}</button>;
          })}
        </div>
      )}
      <div className="film-pair">
        {pair.map((c, i) => (
          <div key={i}>
            <select aria-label={i === 0 ? 'Left bullpen' : 'Right bullpen'} value={c.id} onChange={(e) => { reset(); const next: [string, string] = [pair[0].id, pair[1].id]; next[i] = e.target.value; setPick(next); }}>
              {mine.map((s) => <option key={s.id} value={s.id}>{day(s.day)}</option>)}
            </select>
            <p className="hint">{speed(c)}</p>
            <Video key={c.id} clip={c} getUrl={getUrl} rate={rate} hold={(v) => { vids.current[i] = v; }} />
            <input type="range" aria-label={i === 0 ? 'Move left clip' : 'Move right clip'} min={0} max={c.seconds} step={1 / c.fps} value={times[i]} onChange={(e) => { vids.current.forEach((v) => v?.pause()); setPlaying(false); seek(i, Number(e.target.value)); }} />
          </div>
        ))}
      </div>
      <p className="hint">Slide each one to the same moment, like his front foot landing. Then move both together.</p>
      <div className="row">
        <button className="btn" onClick={() => step(-1)}>Back 1</button>
        <button className="btn primary" onClick={play}>{playing ? 'Pause' : 'Play both'}</button>
        <button className="btn" onClick={() => step(1)}>Next 1</button>
      </div>
      <Rates rate={rate} onRate={setRate} />
    </div>
  );
}

/** Every clip, newest bullpen first, with his first and latest side by side on top. */
export function ClipList({ list, throws, getUrl, note, onDelete, marking }: { marking?: Marking; list: readonly Shot[]; throws: Hand; getUrl: GetUrl; note?: (c: Shot) => string; onDelete?: (c: Shot) => Promise<void> }) {
  const [open, setOpen] = useState<string | null>(null);
  const names = angles(throws);
  const two = names.some((a) => firstAndLatest(list, a.id));
  const days = [...new Set(list.map((c) => c.session))].reverse().map((s) => list.filter((c) => c.session === s));
  if (!list.length) return null;
  return (
    <>
      {two && <button className="btn primary big" aria-expanded={open === 'two'} onClick={() => setOpen(open === 'two' ? null : 'two')}>{open === 'two' ? 'Close side by side' : 'Compare bullpens side by side'}</button>}
      {two && open === 'two' && <Compare list={list} throws={throws} getUrl={getUrl} />}
      {days.map((clips) => (
        <section key={clips[0].session}>
          <h3>{day(clips[0].day)}</h3>
          <ul className="film-list">
            {clips.map((c) => (
              <li key={c.id}>
                <div className="row">
                  <span className="grow"><strong>{names.find((n) => n.id === c.angle)?.name}</strong><br /><span className="hint">{speed(c)}{note?.(c)}{c.remote?.marks?.length ? ` \u00b7 ${marking ? 'marked' : 'your coach marked this'}` : ''}</span></span>
                  <button className="btn small" onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Close' : 'Watch'}</button>
                </div>
                {open === c.id && <SlowPlayer clip={c} getUrl={getUrl} marking={marking} onDelete={onDelete && (async () => { await onDelete(c); setOpen(null); })} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
