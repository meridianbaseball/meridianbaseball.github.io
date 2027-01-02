// One pitch in 3D: a hand on a true-size ball you can turn, the steps, other ways to hold it, and how it should spin.
import { useEffect, useRef, useState } from 'react';
import type { GripApi, GripState } from '../grips/grip3d';
import { GRIPS, spinGoal, type Grip } from '../lib/grips';

const BASE: GripState = { f: 0, i: 0, t: 0, r: 0, see: 1, ball: 1, spot: 0, tag: 0, half: 0, gap: 0, spin: 0, up: 0, pan: 0, ay: 0, yaw: 0, arrow: 0, out: 0, y: -0.022, z: -0.006 };
/** Where to look from, and what shows, on each step. */
const views = (g: Grip): GripState[] => [
  { see: 0.2, spot: 1, tag: 1, az: 8, tilt: 36, dist: 0.9, y: -0.002 },
  { az: 10, tilt: 32, dist: 0.95, y: -0.006 },
  g.half ? { i: 1, r: 1.6, half: 1, ball: 0.3, spot: 1, az: 38, tilt: 6, dist: 1.15, y: -0.006 } : { az: 14, tilt: -28, dist: 1.05, y: -0.01 },
  { gap: 1, az: g.palmAz ?? 86, tilt: 6, dist: 1.05, y: -0.012, z: -0.03 },
  { az: 15, tilt: 20, yaw: g.yaw, up: 1, pan: 1, arrow: 1, ay: -0.075, out: -0.01, dist: 1.75, y: -0.045, z: 0.03 },
  { see: 0, spin: 1, yaw: g.yaw, arrow: 1, out: 0.012, az: 128, tilt: 20, dist: 0.95, y: 0, z: 0.012 },
].map((s) => ({ ...BASE, ...s }));
type Speed = { mph: number; measured: boolean } | null;
const canDraw = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

export function GripCard({ id, name, hand, speed }: { id: string; name: string; hand: 'R' | 'L'; /** How hard he throws this pitch, when it is known. */ speed?: Speed }) {
  const g = GRIPS[id];
  const stage = useRef<HTMLDivElement>(null);
  const api = useRef<GripApi | null>(null);
  const [step, setStep] = useState(1);
  const [way, setWay] = useState(g.key);
  const [state, setState] = useState<'loading' | 'on' | 'off'>('loading');
  const steps = [...g.steps, { title: 'How it spins', text: g.spin.text }];

  useEffect(() => {
    let live = true;
    if (!canDraw()) { setState('off'); return; }
    import('../grips/grip3d').then(({ gripView }) => {
      if (!live || !stage.current) return;
      api.current = gripView(stage.current, { pitch: g.key });
      api.current.gapLabel(g.gap);
      api.current.spin(g.spin.clock, g.spin.side, g.spin.show ?? 2.4);
      setState('on');
    }).catch(() => { if (live) setState('off'); });
    return () => { live = false; api.current?.destroy(); api.current = null; };
  }, [g]);
  const first = useRef(true);
  useEffect(() => { if (state === 'on') { api.current?.left(hand === 'L'); } }, [state, hand]);
  useEffect(() => { if (state === 'on' && !first.current) api.current?.pitch(way); }, [state, way]);
  useEffect(() => {
    if (state !== 'on') return;
    api.current?.go(views(g)[step], first.current);
    api.current?.label(`${name}, ${hand === 'L' ? 'left' : 'right'} hand: ${steps[step].title}`);
    first.current = false;
  }, [state, step, g, hand, name]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = g.ways?.find((w) => w.key === way);
  return (
    <div className="grip3d">
      {state !== 'off' && <div className="grip-stage"><div ref={stage} className="grip-canvas" />{state === 'loading' && <p className="hint">Loading the grip&hellip;</p>}{state === 'on' && <span className="grip-turn">Drag to turn it</span>}</div>}
      <ol className="grip-steps">
        {steps.map((s, i) => <li key={s.title}><button type="button" className={step === i ? 'on' : ''} aria-pressed={step === i} onClick={() => setStep(i)}><strong>{i + 1}. {s.title}</strong><span>{s.text}</span></button></li>)}
      </ol>
      {g.ways && (
        <div role="group" aria-label="Ways to hold it">
          <p className="label">Ways to hold it</p>
          <div className="chips">{g.ways.map((w) => <button key={w.key} type="button" className={`chip ${way === w.key ? 'on' : ''}`} aria-pressed={way === w.key} onClick={() => { setWay(w.key); if (step === 0 || step > 3) setStep(1); }}>{w.name}</button>)}</div>
          {pick && <p>{pick.text}</p>}
        </div>
      )}
      <SpinGoal key={speed?.mph ?? 'none'} id={id} g={g} hand={hand} speed={speed} />
      {g.pros.length > 0 && (
        <div>
          <p className="label">How the best hold it</p>
          <p>Good pitchers hold it differently. Find what feels strong to you.</p>
          <ul className="grip-pros">{g.pros.map((p) => <li key={p.name}><a href={p.url} target="_blank" rel="noreferrer">{p.name}</a> {p.text}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function SpinGoal({ id, g, hand, speed }: { id: string; g: Grip; hand: 'R' | 'L'; speed?: Speed }) {
  const s = g.spin;
  const [v, setV] = useState(Math.min(100, Math.max(45, Math.round(speed?.mph ?? s.mph ?? 70))));
  const goal = spinGoal(s, v);
  const facts = [s.at && `Direction: ${s.at[hand === 'L' ? 1 : 0]}, seen from the mound.`, s.clean !== undefined && `${s.clean}% of the spin moves the ball.`].filter(Boolean);
  if (!goal && !facts.length && !s.note) return null;
  return (
    <div className="grip-spin" role="group" aria-label="Spin goal">
      <p className="label">Spin goal</p>
      {goal && <>
        <label htmlFor={`mph-${id}`}><span>{speed?.measured ? 'Your radar average' : 'How hard do you throw it?'}</span><strong>{v} mph</strong></label>
        <input id={`mph-${id}`} type="range" min={45} max={100} value={v} onChange={(e) => setV(+e.target.value)} />
        <p className="big-line">{goal[0].toLocaleString('en-US')} to {goal[1].toLocaleString('en-US')} turns a minute</p>
        <p className="hint">The middle half of big leaguers, scaled to {v} mph. Your own spin isn&rsquo;t measured yet.</p>
      </>}
      {s.note && <p>{s.note}</p>}
      {facts.length > 0 && <p className="hint">{facts.join(' ')}{s.clean !== undefined ? ' Typical big leaguer.' : ''}</p>}
    </div>
  );
}
