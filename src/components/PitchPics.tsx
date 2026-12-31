// Two small drawings for a pitch: where the fingers go, and which way it moves. Guides, not measurements; the video shows the real thing.
import type { Pitch } from '../lib/pitches';

const SKIN = '#e8b48c', EDGE = '#8a5a3a', SEAM = '#c0392b';
/** Stitches along a seam, as short ticks across it. */
const Seam = ({ d }: { d: string }) => <><path d={d} fill="none" stroke={SEAM} strokeWidth="2" /><path d={d} fill="none" stroke={SEAM} strokeWidth="9" strokeDasharray="1.8 6" opacity="0.8" /></>;
const SEAMS: Record<Pitch['seams'], string[]> = {
  across: ['M42 92 Q100 58 158 92', 'M42 148 Q100 182 158 148'],
  along: ['M88 52 Q100 120 88 188', 'M124 56 Q112 120 124 184'],
  one: ['M91 51 Q74 120 91 189', 'M160 92 Q136 120 160 148'],
};

/** From the hitter's side: fingers over the top, thumb underneath. */
export function GripPic({ p, hand }: { p: Pitch; hand: 'R' | 'L' }) {
  const id = `ball-${p.id}`;
  return (
    <svg className="grip-pic" viewBox="0 0 200 226" role="img" aria-label={`${p.name} grip, ${hand === 'L' ? 'left' : 'right'} hand`}>
      <defs><clipPath id={id}><circle cx="100" cy="120" r="70" /></clipPath></defs>
      {/* A right hand seen from the front has its index finger on the viewer's right. */}
      <g transform={hand === 'L' ? 'translate(200 0) scale(-1 1)' : undefined}>
        <rect x={100 + p.thumb - 15} y="160" width="30" height="58" rx="15" fill={SKIN} stroke={EDGE} strokeWidth="2" />
        <circle cx="100" cy="120" r="70" fill="#fff" stroke="#9aa5b1" strokeWidth="2" />
        <g clipPath={`url(#${id})`}>{SEAMS[p.seams].map((d) => <Seam key={d} d={d} />)}</g>
        <rect x={100 + p.thumb - 14} y="164" width="28" height="50" rx="14" fill={SKIN} stroke={EDGE} strokeWidth="2" />
        {[...p.tips].sort((a, b) => Math.abs(b.x) - Math.abs(a.x)).map((t) => {
          const y = t.y ?? 98;
          const top = t.bent && y > 110 ? y - 44 : 14 + Math.abs(t.x) * 0.45;
          return (
            <g key={t.x}>
              <rect x={100 + t.x - 11} y={top} width="22" height={y - top} rx="11" fill={SKIN} stroke={EDGE} strokeWidth="2" />
              {t.bent ? <path d={`M${100 + t.x - 9} ${y - 20} h18`} stroke={EDGE} strokeWidth="2.5" /> : null}
              <path d={`M${100 + t.x - 6} ${y - 5} q6 5 12 0`} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        })}
        {p.half && <line x1="100" y1="4" x2="100" y2="222" stroke="#0a63c9" strokeWidth="3" strokeDasharray="7 5" />}
      </g>
    </svg>
  );
}

/** From the mound. The hollow ball is where a perfectly straight pitch would end up. */
export function MovePic({ p, hand }: { p: Pitch; hand: 'R' | 'L' }) {
  // From the mound, a right-hander's arm side is on his right.
  // Small moves are drawn long enough to read; the arrow shows direction, not inches.
  const size = Math.hypot(...p.move), scale = Math.max(66, 44 / size);
  const x = 100 + p.move[0] * scale * (hand === 'L' ? -1 : 1), y = 113 - p.move[1] * scale;
  const len = size * scale;
  const [ux, uy] = [(x - 100) / len, (y - 113) / len];
  const [tx, ty] = [x - ux * 14, y - uy * 14];
  return (
    <svg className="grip-pic" viewBox="0 0 200 226" role="img" aria-label={`${p.name} movement from the mound, ${hand === 'L' ? 'left' : 'right'} hand`}>
      <rect x="52" y="50" width="96" height="126" rx="3" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.45" />
      <path d="M64 212 h72 l-8 -10 -28 -8 -28 8z" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.45" />
      <circle cx="100" cy="113" r="10" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
      <line x1={100 + ux * 11} y1={113 + uy * 11} x2={tx - ux * 6} y2={ty - uy * 6} stroke="#0a63c9" strokeWidth="4" />
      <path d={`M${tx} ${ty} L${tx - ux * 10 - uy * 7} ${ty - uy * 10 + ux * 7} L${tx - ux * 10 + uy * 7} ${ty - uy * 10 - ux * 7}z`} fill="#0a63c9" />
      <circle cx={x} cy={y} r="11" fill="#fff" stroke={SEAM} strokeWidth="3" />
    </svg>
  );
}
