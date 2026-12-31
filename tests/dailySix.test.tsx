import { describe, expect, it } from 'vitest';
import { DAILY_TITLE, EX, dailySix } from '../src/plan/plans';
import { planForRole } from '../src/plan/cycle';
import { withTrack } from '../src/lib/track';
import { DEFAULT_VIDEOS, youtubeId } from '../src/plan/videos';

const ids = (p: { blocks: Array<{ items: Array<{ id: string }> }> }) => p.blocks.flatMap((b) => b.items.map((x) => x.id));
describe('daily arm six', () => {
  it('is in every normal day once, and each move has a how-to clip', () => {
    for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) {
      const all = ids(planForRole('good', r));
      for (const x of dailySix.items) expect(all.filter((i) => i === x.id), `${r} ${x.id}`).toHaveLength(1);
    }
    for (const x of dailySix.items) expect(youtubeId(DEFAULT_VIDEOS[x.id])).toBeTruthy();
  });
  it('a tired arm gets no bat or squeeze, a sore arm no bands, and pain none of it', () => {
    for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) {
      const tired = ids(planForRole('tired', r)), sore = ids(planForRole('sore', r));
      expect(tired).not.toContain('hammerTurns');
      expect(tired).not.toContain('fingertipSqueeze');
      for (const x of dailySix.items) expect(sore).not.toContain(x.id);
      expect(planForRole('pain', r).blocks).toEqual([]);
    }
  });
  it('comes before any throwing, with a focus too', () => {
    for (const r of ['bullpen', 'prep', 'strength', 'recover'] as const) {
      const { plan } = withTrack(planForRole('good', r), { main: 'velo', second: null }, r, 'good', { pct: 80, week: 3 } as never, '2027-02-10');
      const t = plan.blocks.map((b) => b.title);
      expect(t[1]).toBe(DAILY_TITLE);
      const throwing = ids(plan).findIndex((x) => /^(easyCatch|catchPlay|maxLongToss|pulldowns|pen[A-Z])/.test(x));
      if (throwing >= 0) expect(ids(plan).indexOf('fingertipSqueeze')).toBeLessThan(throwing);
    }
  });
  it('every exercise has a clip and a picture, except the ones that need only words', () => {
    const none = Object.keys(EX).filter((id) => !youtubeId(DEFAULT_VIDEOS[id] ?? ''));
    expect(none.sort()).toEqual(['easyCardio', 'intervals', 'landStrong', 'mixedGrips', 'movingTarget', 'oneEye', 'penArm', 'penArsenal', 'penCommand', 'penVelo', 'sprints']);
    for (const id of Object.keys(DEFAULT_VIDEOS)) expect(id === 'startRoutine' || !!EX[id], id).toBe(true);
  });
  it('asks only for the gear the team has', () => {
    expect(JSON.stringify(EX)).not.toMatch(/dumbbell|hammer(?!Turns)|cable (or|machine)|tube/i);
  });
  it('a weighted ball is only ever held: no throw, drill or bullpen names one', () => {
    for (const x of Object.values(EX)) if (/weighted/i.test(x.how)) {
      expect(['sideLyingEr', 'slowEr', 'proneYT', 'scaption', 'proneRowEr', 'forearmGrip', 'forearmSix']).toContain(x.id);
      expect(x.drill).toBeFalsy();
    }
  });
});
