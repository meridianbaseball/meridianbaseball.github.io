// The moving player on a page: plays by itself, stops with one tap, and turns when dragged. The 3D part loads only when one is opened, and a
// still picture of the same move holds its place until then, or for good on a phone that can't draw it.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Player } from './player';

const STILLS = Object.fromEntries(Object.entries(import.meta.glob('./stills/*.webp', { eager: true, query: '?url&no-inline', import: 'default' }) as Record<string, string>).map(([k, v]) => [k.replace(/^.*\/|\.webp$/g, ''), v]));
/** Is there an animation for this move? The stills are made from the animations, so they answer it without loading the 3D part. */
export const hasAnimation = (id: string) => !!STILLS[id];
/** A left-handed player sees everything the other way around. */
export const Lefty = createContext(false);

/** The small picture beside a name. */
export function MoveStill({ id }: { id: string }) {
  const lefty = useContext(Lefty);
  return STILLS[id] ? <img className={`move-still${lefty ? ' lefty' : ''}`} src={STILLS[id]} alt="" width={64} height={64} loading="lazy" /> : null;
}

export function MoveAnimation({ id, name }: { id: string; name: string }) {
  const lefty = useContext(Lefty);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [cue, setCue] = useState('');
  const [ready, setReady] = useState(false);
  const live = useRef({ on, turn: 0, redraw: () => {} });
  live.current.on = on;

  useEffect(() => {
    const el = canvas.current;
    if (!el || navigator.userAgent.includes('jsdom')) return;
    let player: Player | null = null, frame = 0, gone = false, seen = true, last = 0, t = 0;
    const draw = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2); const w = Math.round(el.clientWidth * scale), h = Math.round(el.clientHeight * scale);
      if (!w || !h || !player) return;
      try { setCue(player.draw(t, live.current.turn, w, h)); } catch { stop(); setReady(false); }
    };
    const stop = () => { cancelAnimationFrame(frame); player?.free(); player = null; };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (live.current.on && seen) { t += dt; draw(); }
    };
    const watch = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; });
    watch?.observe(el);
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw);
    void import('./player').then((m) => {
      if (gone) return;
      player = m.makePlayer(id, el); t = live.current.on ? 0 : m.stillOf(id); live.current.redraw = draw;
      draw(); setReady(!!player); size?.observe(el); frame = requestAnimationFrame(tick);
    }).catch(() => { /* No 3D on this phone: the still picture stays. */ });
    return () => { gone = true; stop(); watch?.disconnect(); size?.disconnect(); };
  }, [id]);

  const from = useRef<number | null>(null);
  const drag = (x: number) => { if (from.current === null) return; live.current.turn -= (x - from.current) * 0.5 * (lefty ? -1 : 1); from.current = x; if (!live.current.on) live.current.redraw(); };
  return (
    <figure className="move-anim">
      <div className={`move-stage${lefty ? ' lefty' : ''}`} role="img" aria-label={`Animation: ${name}`} onPointerDown={(e) => { from.current = e.clientX; e.currentTarget.setPointerCapture?.(e.pointerId); }} onPointerMove={(e) => drag(e.clientX)} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
        {!ready && <img src={STILLS[id]} alt="" />}
        <canvas ref={canvas} style={ready ? undefined : { opacity: 0 }} />
      </div>
      {ready && (
        <figcaption>
          <strong aria-hidden="true">{cue}</strong>
          <button type="button" className="btn small" onClick={() => setOn(!on)}>{on ? 'Pause' : 'Play'}</button>
        </figcaption>
      )}
    </figure>
  );
}
