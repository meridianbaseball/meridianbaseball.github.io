// Which way a pitch moves, drawn small. A guide, not a measurement.
import type { Pitch } from '../lib/pitches';

const SEAM = '#c0392b';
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
