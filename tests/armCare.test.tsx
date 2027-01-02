import { describe, expect, it } from 'vitest';
import { AFTER_DAILY, EX, OTHER_WAYS, PLAIN, armStrength, armWarmup, bandSeries, elbowSet, waysFor } from '../src/plan/plans';
import { render } from '@testing-library/react';
import { ExerciseItems } from '../src/plan/StepList';
import { planForRole } from '../src/plan/cycle';
import { regularDay } from '../src/lib/track';
import { DEFAULT_VIDEOS, clipOf, youtubeId } from '../src/plan/videos';

const ids = (p: { blocks: Array<{ items: Array<{ id: string }> }> }) => p.blocks.flatMap((b) => b.items.map((x) => x.id));
describe('arm care is two jobs', () => {
  it('the warm-up is moving first, then light bands, then one squeeze carry, first on every throwing or lifting day', () => {
    expect(armWarmup.map((x) => x.id)).toEqual(['jog', 'swoops', 'karaoke', 'skaters', 'hipTurns', 'buildUps', ...bandSeries.map((x) => x.id), 'squeezeCarry']);
    for (const r of ['recover', 'strength', 'prep'] as const) expect(planForRole('good', r).blocks[0].items).toEqual(armWarmup);
    expect(planForRole('good', 'bullpen').blocks[0].items).toEqual([...armWarmup, EX.firmFrontLeg]);
    for (const r of ['bullpen', 'prep', 'strength', 'recover'] as const) {
      const { plan } = regularDay(planForRole('good', r), r, 'good', { pct: 80, week: 4 } as never, '2027-02-10');
      const throwing = ids(plan).findIndex((x) => /^(easyCatch|catchPlay|maxLongToss|pulldowns|pen[A-Z])/.test(x));
      expect(ids(plan).indexOf('reverseThrow')).toBeLessThan(throwing);
    }
  });
  it('a tired or just-back arm skips the hard squeeze, and nobody sprints all-out', () => {
    expect(ids(planForRole('tired', 'recover'))).not.toContain('squeezeCarry');
    expect(ids(planForRole('tired', 'recover'))).toContain('reverseThrow');
    expect(EX.buildUps.how).toMatch(/Never all-out/);
  });
  it('the front leg drill is only on a hard day with a normal arm, and never says lock', () => {
    for (const f of ['good', 'tired', 'sore', 'pain'] as const) for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) expect(ids(planForRole(f, r)).includes('firmFrontLeg')).toBe(f === 'good' && r === 'bullpen');
    expect(JSON.stringify(EX.firmFrontLeg)).not.toMatch(/\block/i);
  });
  it('arm work is one light set every day, is is after throwing, and only on a normal arm', () => {
    for (const x of armStrength) {
      expect(ids(planForRole('good', 'off'))).not.toContain(x.id);
      for (const r of ['bullpen', 'recover', 'strength', 'prep'] as const) {
        const { blocks } = planForRole('good', r);
        expect(blocks[2].items.find((y) => y.id === x.id)?.dose).toMatch(/^1 x 10.*light$/);
      }
      for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) for (const f of ['tired', 'sore', 'pain'] as const) expect(ids(planForRole(f, r))).not.toContain(x.id);
    }
    for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) for (const x of bandSeries) expect(ids(planForRole('sore', r))).not.toContain(x.id);
  });
  it('the elbow set is never on a tired, sore or hurting arm', () => {
    for (const x of elbowSet) for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) for (const f of ['tired', 'sore', 'pain'] as const) expect(ids(planForRole(f, r))).not.toContain(x.id);
  });
  it('a link can play just one part of a video', () => {
    expect(clipOf('https://www.youtube.com/watch?v=8Knc6HEjxwk&t=95&end=120')).toBe('&start=95&end=120');
    expect(clipOf('https://youtu.be/8Knc6HEjxwk?t=1m35s')).toBe('&start=95');
    expect(clipOf('https://www.youtube.com/watch?v=8Knc6HEjxwk&end=x')).toBe('');
  });
  it('every exercise has a clip and a picture, except the ones that need only words', () => {
    const none = Object.keys(EX).filter((id) => !youtubeId(DEFAULT_VIDEOS[id] ?? ''));
    // Claude's other ways to do a move are shown by their animation alone.
    const own = Object.values(OTHER_WAYS).flat().filter((id) => id !== 'shoulderStretch');
    expect(none.sort()).toEqual(['easyCardio', ...PLAIN, ...own].sort());
    for (const id of Object.keys(DEFAULT_VIDEOS).filter((x) => !x.startsWith('pitch-'))) expect(id === 'startRoutine' || !!EX[id], id).toBe(true);
  });
  it('the ball reverse throw is an option on a normal arm only, never a step of its own', () => {
    for (const f of ['good', 'tired', 'sore', 'pain'] as const) for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) {
      const items = planForRole(f, r).blocks.flatMap((b) => b.items);
      expect(items.some((x) => x.id === 'reverseThrowBall')).toBe(false);
      expect(items.some((x) => x.alt)).toBe(f === 'good' && r !== 'off');
    }
    expect(bandSeries.some((x) => x.alt)).toBe(false);
    expect(EX.reverseThrowBall.how).toMatch(/instead of the band, not both.*Easy effort/);
    expect(waysFor(armWarmup.find((x) => x.id === 'reverseThrow')!)).toEqual(['reverseThrowBall']);
  });
  it('ordinary throwing is one plain line, with no video and no drawing', () => {
    const { container, getByText } = render(<ExerciseItems items={[EX.catchPlay, EX.pen]} />);
    expect(container.querySelectorAll('.move-still, .vid-mark, details')).toHaveLength(0);
    expect(getByText(EX.catchPlay.how)).toBeTruthy();
  });
  it('every move shows its picture; one with only a video shows the play mark', () => {
    const { container } = render(<ExerciseItems items={[EX.swoops, EX.easyCardio, EX.elbowBands]} />);
    expect(container.querySelectorAll('.move-still')).toHaveLength(2);
    expect(container.querySelectorAll('.ex-play')).toHaveLength(1);
    expect(container.querySelectorAll('.vid-mark')).toHaveLength(1);
  });
  it('every exercise says why it matters in one short line, with no promise about injuries or speed', () => {
    for (const x of Object.values(EX)) {
      expect(x.why.length, x.id).toBeGreaterThan(15);
      expect(x.why.length, x.id).toBeLessThan(90);
      expect(x.why, x.id).not.toMatch(/injur|prevent|mph|\u2014/i);
    }
  });
  it('asks only for the gear the team has, and the daily arm routine needs only bands, a bat or dumbbells', () => {
    for (const x of AFTER_DAILY.items) if (!/band|bat|dumbbell/i.test(x.name + x.how)) expect(['proneYT', 'pushUpPlus', 'sleeperStretch']).toContain(x.id);
    expect(EX.barHang.how).toMatch(/feet on the box the whole time/);
    expect(JSON.stringify(EX)).not.toMatch(/hammer(?!Turns)|cable (or|machine)|tube/i);
  });
  it('a weighted ball is only held, except the easy reverse throw a player may pick instead of the band', () => {
    for (const x of Object.values(EX)) if (/weighted/i.test(x.how)) {
      expect(['sideLyingEr', 'proneYT', 'reverseThrowBall']).toContain(x.id);
      expect(x.drill).toBeFalsy();
    }
  });
});
