// Drawing on a stopped frame. The picture box matches the video's own, so a point sits on the same spot for everyone.
import { useRef } from 'react';
import { degrees, type Pt, type Shape } from '../lib/marks';

export function Drawing({ shapes, w, h, onChange }: { shapes: readonly Shape[]; w: number; h: number; onChange?: (s: Shape[]) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  // Dragging moves a point by how far the finger moves, so the finger never has to cover the spot.
  const drag = useRef<{ s: number; p: number; from: Pt; was: Pt } | null>(null);
  const at = (e: React.PointerEvent): Pt => {
    const m = svg.current!.getScreenCTM()!.inverse();
    return [e.clientX * m.a + m.e, e.clientY * m.d + m.f];
  };
  const unit = Math.max(w, h) / 100;
  const keep = (v: number, max: number) => Math.round(Math.min(Math.max(0, v), max));
  return (
    <svg
      ref={svg} className={`film-draw ${onChange ? 'on' : ''}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Coach's marks"
      onPointerDown={onChange && ((e) => {
        const [x, y] = at(e);
        let best: { s: number; p: number; d: number } | null = null;
        shapes.forEach((sh, s) => sh.pts.forEach((q, p) => { const d = Math.hypot(q[0] - x, q[1] - y); if (!best || d < best.d) best = { s, p, d }; }));
        const hit = best as { s: number; p: number; d: number } | null;
        if (!hit || hit.d > unit * 14) return;
        drag.current = { s: hit.s, p: hit.p, from: [x, y], was: shapes[hit.s].pts[hit.p] };
        e.currentTarget.setPointerCapture(e.pointerId);
      })}
      onPointerMove={onChange && ((e) => {
        const d = drag.current;
        if (!d) return;
        const [x, y] = at(e);
        const to: Pt = [keep(d.was[0] + x - d.from[0], w), keep(d.was[1] + y - d.from[1], h)];
        onChange(shapes.map((sh, s) => (s === d.s ? { ...sh, pts: sh.pts.map((q, p) => (p === d.p ? to : q)) } : sh)));
      })}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    >
      {shapes.map((s, i) => (
        <g key={i}>
          <polyline points={s.pts.map((p) => p.join(',')).join(' ')} className="fd-edge" strokeWidth={unit * 1.3} />
          <polyline points={s.pts.map((p) => p.join(',')).join(' ')} className="fd-line" strokeWidth={unit * 0.7} />
          {onChange && s.pts.map((p, k) => <circle key={k} cx={p[0]} cy={p[1]} r={unit * 2} className="fd-dot" strokeWidth={unit * 0.5} />)}
          {s.kind === 'angle' && <text x={s.pts[1][0] + unit * (s.pts[1][0] > w * 0.75 ? -3 : 3)} y={s.pts[1][1] + unit * 6} textAnchor={s.pts[1][0] > w * 0.75 ? 'end' : 'start'} fontSize={unit * 5} className="fd-deg" strokeWidth={unit}>{degrees(s.pts)}&deg;</text>}
        </g>
      ))}
    </svg>
  );
}
