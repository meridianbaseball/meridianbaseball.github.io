// Watching slow-mo, for coaches and the player: one clip, or his first bullpen beside his latest from the same angle.
import { useEffect, useRef, useState } from 'react';
import { firstAndLatest, type Shot } from '../lib/clipCloud';
import { angles, type AngleId } from '../lib/clips';
import type { Hand } from '../types';

type GetUrl = (c: Shot) => Promise<string>;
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

function Video({ clip, getUrl, rate, hold, controls }: { clip: Shot; getUrl: GetUrl; rate: number; hold: (v: HTMLVideoElement | null) => void; controls?: boolean }) {
  const { url, error } = useUrl(clip, getUrl);
  const [bad, setBad] = useState(false);
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; }, [rate, url]);
  if (error || bad) return <p className="error">{error || 'This clip can\u2019t be played here.'}</p>;
  if (!url) return <p className="hint">Loading&hellip;</p>;
  return <video ref={(v) => { ref.current = v; hold(v); }} src={url} controls={controls} playsInline muted preload="auto" onLoadedMetadata={(e) => { e.currentTarget.playbackRate = rate; }} onError={() => setBad(true)} />;
}

const Rates = ({ rate, onRate }: { rate: number; onRate: (r: number) => void }) => (
  <div className="chips">{RATES.map(([r, l]) => <button key={r} type="button" className={`chip ${rate === r ? 'on' : ''}`} aria-pressed={rate === r} onClick={() => onRate(r)}>{l}</button>)}</div>
);

/** Slow playback and one frame at a time. */
export function SlowPlayer({ clip, getUrl, onDelete }: { clip: Shot; getUrl: GetUrl; onDelete?: () => Promise<void> }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [rate, setRate] = useState(0.125);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  const step = (n: number) => { const v = ref.current; if (v) { v.pause(); v.currentTime = stepTo(v.currentTime, clip.fps, n, v.duration || clip.seconds); } };
  return (
    <div className="film-play">
      <Video clip={clip} getUrl={getUrl} rate={rate} hold={(v) => { ref.current = v; }} controls />
      <Rates rate={rate} onRate={setRate} />
      <div className="row">
        <button className="btn" onClick={() => step(-1)}>Back 1 frame</button>
        <button className="btn" onClick={() => step(1)}>Next frame</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {onDelete && (sure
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
export function ClipList({ list, throws, getUrl, note, onDelete }: { list: readonly Shot[]; throws: Hand; getUrl: GetUrl; note?: (c: Shot) => string; onDelete?: (c: Shot) => Promise<void> }) {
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
                  <span className="grow"><strong>{names.find((n) => n.id === c.angle)?.name}</strong><br /><span className="hint">{speed(c)}{note?.(c)}</span></span>
                  <button className="btn small" onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Close' : 'Watch'}</button>
                </div>
                {open === c.id && <SlowPlayer clip={c} getUrl={getUrl} onDelete={onDelete && (async () => { await onDelete(c); setOpen(null); })} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
