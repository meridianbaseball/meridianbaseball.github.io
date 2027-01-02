import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PitchLibrary } from '../src/components/PitchBook';
import data from '../src/grips/data.json';
import { GRIPS, approved, spinGoal, standing, toCheck, type Review, type Reviews } from '../src/lib/grips';
import { PITCHES } from '../src/lib/pitches';
import { pitchSpeed } from '../src/lib/pitchGap';
import type { BullpenSummary } from '../src/lib/playerApp';

afterEach(() => cleanup());
const poses = data.pitches as Record<string, { contact: Record<string, number[]>; p: number[]; seam: number[] }>;
const ok = (id: string, rev = GRIPS[id].rev): Reviews => ({ [id]: { pitch_id: id, rev, status: 'ok', note: '' } });
const card = (name: string) => screen.getByText(name, { selector: '.fold-title' }).closest('details')!;
const open = async (name: string) => { await userEvent.click(within(card(name)).getByText(name, { selector: '.fold-title' })); return within(card(name)); };

describe('the grips', () => {
  it('every pitch has one, and every hold has a hand pose', () => {
    expect(Object.keys(GRIPS).sort()).toEqual(PITCHES.map((p) => p.id).sort());
    for (const g of Object.values(GRIPS)) for (const k of [g.key, ...(g.ways ?? []).map((w) => w.key)]) expect(poses[k]?.p.length, k).toBe(30);
    for (const g of Object.values(GRIPS)) for (const p of g.pros) expect(p.url).toMatch(/^https:/);
  });
  it('middle finger and thumb split the ball wherever the words say so', () => {
    for (const [id, g] of Object.entries(GRIPS)) if (g.half) for (const k of [g.key, ...(g.ways ?? []).map((w) => w.key)]) {
      const { middle, thumb } = poses[k].contact;
      // Side to side they are opposite: one line through the middle of the ball. 2 degrees on a ball is about 1 mm.
      expect(Math.abs(Math.asin(middle[0]) + Math.asin(thumb[0])) * 180 / Math.PI, `${id} ${k}`).toBeLessThan(3);
    }
  });
  it('spin goals scale with speed, and stay blank without a real number', () => {
    expect(spinGoal(GRIPS.fourSeam.spin, 80)).toEqual([1900, 2050]);
    expect(spinGoal(GRIPS.curve.spin, 68)).toEqual([2050, 2350]);
    for (const id of ['knuckleball', 'screwball', 'eephus', 'palmball', 'forkball', 'splinker', 'deathBall', 'slurve']) expect(spinGoal(GRIPS[id].spin, 80), id).toBeNull();
  });
  it('starts from his own radar speed', () => {
    const pen = (types: BullpenSummary['types']): BullpenSummary => ({ date: '2027-01-02', live: false, thrown: 20, scored: 0, targets: 0, zone: 0, reads: 0, meanMph: null, highMph: null, effort: '', types, motions: [] });
    const t = (type: string, reads: number, meanMph: number) => ({ type, thrown: reads, scored: 0, targets: 0, zone: 0, reads, highMph: meanMph, meanMph });
    expect(pitchSpeed('fourSeam', [pen([t('Fastball', 8, 78)])])).toEqual({ mph: 78, measured: true });
    expect(pitchSpeed('curve', [pen([t('Fastball', 8, 80), t('Curveball', 6, 66)])])).toEqual({ mph: 66, measured: true });
    expect(pitchSpeed('curve', [pen([t('Fastball', 8, 80), t('Curveball', 2, 60)])])).toMatchObject({ measured: false });
    expect(pitchSpeed('curve', [])).toBeNull();
  });
});

describe('approval', () => {
  it('covers only the exact picture that was checked', () => {
    expect(approved({}, 'curve')).toBe(false);
    expect(approved(ok('curve'), 'curve')).toBe(true);
    expect(approved(ok('curve', GRIPS.curve.rev + 1), 'curve')).toBe(false);
    expect(standing(ok('curve', 99), 'curve')).toBe('check');
    expect(toCheck(ok('curve'))).toBe(PITCHES.length - 1);
  });
  it('a player sees words until a grip is approved, and never the check buttons', async () => {
    render(<PitchLibrary reviews={ok('curve')} />);
    const no = await open('Slider');
    expect(no.getByText('Grip:')).toBeTruthy();
    expect(no.queryByText(/Ways to hold it/)).toBeNull();
    const yes = await open('Curveball');
    expect(yes.getByText('Ways to hold it')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
  it('a coach approves one, or sends it back with a note', async () => {
    const onReview = vi.fn(async (_: Review) => undefined);
    const { rerender } = render(<PitchLibrary reviews={{}} check={{ onReview }} />);
    expect(screen.getByText('24 of 24 grips to check')).toBeTruthy();
    let c = await open('Curveball');
    await userEvent.click(c.getByRole('button', { name: 'Approve' }));
    expect(onReview).toHaveBeenLastCalledWith({ pitch_id: 'curve', rev: GRIPS.curve.rev, status: 'ok', note: '' });
    await userEvent.click(c.getByRole('button', { name: 'Needs a fix' }));
    await userEvent.type(c.getByLabelText(/wrong with it/), 'Thumb higher');
    await userEvent.click(c.getByRole('button', { name: 'Save' }));
    const fix: Review = { pitch_id: 'curve', rev: GRIPS.curve.rev, status: 'fix', note: 'Thumb higher' };
    expect(onReview).toHaveBeenLastCalledWith(fix);
    rerender(<PitchLibrary reviews={{ curve: fix }} check={{ onReview }} />);
    c = within(card('Curveball'));
    expect(c.getByText('Needs a fix', { selector: '.fold-value' })).toBeTruthy();
    expect(c.getByText('Thumb higher')).toBeTruthy();
  });
});
