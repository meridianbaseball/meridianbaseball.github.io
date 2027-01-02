import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EX, OTHER_WAYS, PLAIN, armWarmup, waysFor, AFTER_DAILY } from '../src/plan/plans';
import { MOVES } from '../src/plan/anim/moves3d';
import { lengthOf, poseAt, solve } from '../src/plan/anim/solve';
import { hasAnimation } from '../src/plan/anim/MoveAnimation';
import { ExerciseItems } from '../src/plan/StepList';
import { applyEdits } from '../src/plan/moves';
import { HOW } from '../src/pages/TestDay';
import { withDrill } from '../src/lib/working';
import { planForRole } from '../src/plan/cycle';

afterEach(() => cleanup());

describe('the animations', () => {
  it('every exercise has one, except plain throwing and the band set that only the video shows', () => {
    const none = Object.keys(EX).filter((id) => !MOVES[id]);
    expect(none.sort()).toEqual(['elbowBands', ...PLAIN].sort());
    for (const h of Object.values(HOW)) if (h.figure) expect(MOVES[h.figure], h.figure).toBeTruthy();
  });
  it('every one has its still picture', () => { expect(Object.keys(MOVES).filter((id) => !hasAnimation(id))).toEqual([]); });
  it.each(Object.keys(MOVES))('%s: he stays on the ground, reaches everything he holds, and never jumps between frames', (id) => {
    const m = MOVES[id]; const total = lengthOf(m); let last: ReturnType<typeof solve> | null = null;
    for (let t = 0; t <= total; t += 1 / 30) {
      const { pose, cue } = poseAt(m, Math.min(t, total - 1e-4)); const b = solve(pose);
      const joints = { head: b.head, rElbow: b.R.b, rHand: b.R.c, lElbow: b.L.b, lHand: b.L.c, rKnee: b.RL.b, rFoot: b.RL.c, lKnee: b.LL.b, lFoot: b.LL.c, hips: b.pelvis };
      for (const [k, v] of Object.entries(joints)) { expect(Number.isFinite(v.x + v.y + v.z), `${k} at ${t}`).toBe(true); expect(v.y, `${k} under the floor at ${t.toFixed(2)} ${cue}`).toBeGreaterThan(0.01); }
      for (const [k, x] of [['right hand', b.R], ['left hand', b.L], ['right foot', b.RL], ['left foot', b.LL]] as const) expect(x.over, `${k} can't reach at ${t.toFixed(2)} ${cue}`).toBeLessThan(0.06);
      // 1/30 s: a hard throw moves the hand about half a meter; anything past that is a glitch.
      if (last) for (const k of ['R', 'L', 'RL', 'LL'] as const) { const d = last[k].c.distanceTo(b[k].c); expect(d, `${k} jumps at ${t.toFixed(2)} ${cue}`).toBeLessThan(0.5); }
      last = b;
    }
  });
});

describe('other ways to do a move', () => {
  it('each is a real exercise with steps, and its own animation or video', () => {
    for (const id of [...Object.values(OTHER_WAYS).flat(), 'reverseThrowBall', 'elbowBands', 'barHang']) { expect(EX[id]?.how, id).toBeTruthy(); expect(!!MOVES[id] || id === 'elbowBands', id).toBe(true); }
  });
  it('every band, weight or bat move in the warm-up and after throwing has one', () => {
    for (const x of [...armWarmup, ...AFTER_DAILY.items]) if (x.band || /dumbbell|kettlebell|\bbat\b/.test(x.how)) expect(waysFor(x).length, x.id).toBeGreaterThan(0);
  });
  it('shows under the move, and a coach can delete it', () => {
    render(<ExerciseItems items={armWarmup.filter((x) => x.id === 'bandITY')} />);
    const d = screen.getByText('J-band I-T-Y\u2019s').closest('details')!; d.open = true; fireEvent(d, new Event('toggle'));
    expect(screen.getByText('Bent-over I-T-Y\u2019s')).toBeTruthy();
    expect(screen.getByRole('button', { name: /See it explained on YouTube/ })).toBeTruthy();
    const plan = applyEdits(planForRole('good', 'prep'), [{ section: 'pre', exercise_id: 'bentITY', name: null, dose: '', added: false, removed: true }], true);
    expect(waysFor(plan.blocks[0].items.find((x) => x.id === 'bandITY')!)).toEqual([]);
  });
  it('the reverse throw drill shows the throw, not the band', () => {
    const p = withDrill(planForRole('good', 'bullpen'), { stage: 'full' } as never, 'bullpen', { id: 'reverseThrow', name: 'Reverse throws into a net', how: 'x', dose: '3', throws: true });
    expect(p.blocks.find((b) => b.title === 'Your drill')!.items[0].id).toBe('reverseThrowNet');
  });
});
