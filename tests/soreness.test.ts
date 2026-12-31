import { describe, expect, it } from 'vitest';
import { withPen } from '../src/plan/PlanPage';
import { armState, armStateOn, holdFrom, sorePlan, soreWord, type Entry } from '../src/lib/soreness';
import { SCALE, SCALE_WORDS, shown, toStored } from '../src/lib/armScale';
import { drillsFor, phaseOn, withTrack, TRACKS } from '../src/lib/track';
import { planForRole, type Role } from '../src/plan/cycle';

const e = (date: string, scale: number | null, flag = ''): Entry => ({ date, scale, flag });
const roles: Role[] = ['bullpen', 'recover', 'strength', 'prep', 'off'];
const ids = (p: { blocks: Array<{ items: Array<{ id: string }> }> }) => p.blocks.flatMap((b) => b.items.map((x) => x.id));
// Mon Jan 11 2027
const [MON, TUE, WED, THU, FRI, SAT, SUN, MON2] = ['11', '12', '13', '14', '15', '16', '17', '18'].map((d) => `2027-01-${d}`);

describe('the locked scale', () => {
  it('0 to 2 full, 3 to 4 lighter, 5 or more recovery', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map((n) => armState([e(MON, n)], null, MON).stage)).toEqual(['full', 'full', 'full', 'light', 'light', 'sore', 'sore', 'sore']);
  });
  it('he taps 1 to 5: 1 and 2 full, 3 lighter, 4 and 5 no throwing, and old 0 to 10 answers read on the same scale', () => {
    expect(SCALE.map((n) => armState([e(MON, toStored(n))], null, MON).stage)).toEqual(['full', 'full', 'light', 'sore', 'sore']);
    for (const n of SCALE) expect(shown(toStored(n))).toBe(n);
    for (let old = 0; old <= 10; old++) {
      const same = { full: [1, 2], light: [3], sore: [4, 5] } as Record<string, number[]>;
      expect(same[armState([e(MON, old)], null, MON).stage]).toContain(shown(old));
    }
  });
  it('the words by each number never say what happens to him', () => {
    for (const n of SCALE) expect(SCALE_WORDS[n]).not.toMatch(/throw|bullpen|trainer|rest/i);
  });
  it('pain stops at any number', () => {
    expect(armState([e(MON, 1, 'pain')], null, MON).stage).toBe('stop');
  });
});

describe('the next few days', () => {
  it('a 5 or more: two easy throwing days, then the full plan; Sunday does not count', () => {
    const h = [e(THU, 6)];
    expect(armState([...h, e(FRI, 2)], null, FRI)).toMatchObject({ stage: 'back', step: 1, of: 2 });
    expect(armState([...h, e(FRI, 2), e(SAT, 1)], null, SAT)).toMatchObject({ stage: 'back', step: 2 });
    expect(armState([...h, e(FRI, 2), e(SAT, 1), e(MON2, 0)], null, MON2).stage).toBe('full');
    expect(armState([e(SAT, 6), e(SUN, 1), e(MON2, 1)], null, MON2)).toMatchObject({ stage: 'back', step: 1 });
  });
  it('a 3 or 4 on the way back is a lighter day and does not move him forward; another 5 starts over', () => {
    expect(armState([e(MON, 5), e(TUE, 3)], null, TUE).stage).toBe('light');
    expect(armState([e(MON, 5), e(TUE, 3), e(WED, 2)], null, WED)).toMatchObject({ stage: 'back', step: 1 });
    expect(armState([e(MON, 5), e(TUE, 1), e(WED, 5), e(THU, 1)], null, THU)).toMatchObject({ stage: 'back', step: 1 });
  });
  it('two in a row at 5 or more sends him to the athletic trainer', () => {
    const s = armState([e(MON, 5), e(TUE, 6)], null, TUE);
    expect(s.twice).toBe(true);
    expect(JSON.stringify(sorePlan(s, 'recover'))).toMatch(/athletic trainer before you throw/);
  });
  it('after pain a good number does not bring throwing back, only a coach recording that he was cleared', () => {
    const h = [e(MON, null, 'pain')];
    expect(armState([...h, e(TUE, 0)], null, TUE).stage).toBe('around');
    expect(armState([...h, e(TUE, 0)], { open: true, cleared: null }, TUE).stage).toBe('around');
    expect(armState([e(MON, null, 'pain'), e(MON, 0)], null, MON).stage).toBe('around');
    const c = { open: false, cleared: TUE };
    expect(armState([...h, e(TUE, 0)], c, TUE)).toMatchObject({ stage: 'back', step: 1, of: 3, afterPain: true });
    expect(armState([...h, e(TUE, 0), e(WED, 0), e(THU, 1), e(FRI, 1)], c, FRI).stage).toBe('full');
    expect(armState([...h, e(TUE, 0), e(WED, null, 'pain'), e(THU, 0)], c, THU).stage).toBe('around');
  });
  it('days ahead assume good check-ins, and a hold stays a hold', () => {
    const h = [e(THU, 6)];
    expect([FRI, SAT, MON2].map((d) => armStateOn(h, null, THU, d).stage)).toEqual(['back', 'back', 'full']);
    expect(armStateOn([e(THU, null, 'pain')], null, THU, MON2).stage).toBe('around');
  });
  it('reads the coach phone\u2019s holds', () => {
    const c = { athleteId: 'a', date: MON, at: '', kind: 'pain' as const, blocking: true, note: '', sessionId: null, followUpDate: TUE, followUpDoneAt: null, followUpNote: '', resolvedNote: '' };
    expect(holdFrom([{ ...c, resolvedAt: null }])).toEqual({ open: true, cleared: null });
    expect(holdFrom([{ ...c, resolvedAt: `${WED}T18:00:00Z` }])).toEqual({ open: false, cleared: WED });
  });
});

describe('what is on those days', () => {
  const sore = armState([e(MON, 6)], null, MON);
  const around = armState([e(MON, 0)], { open: true, cleared: null }, MON);
  it('no throwing, bands, dumbbells or weight on the arm while sore or waiting', () => {
    for (const s of [sore, around]) for (const r of roles) {
      for (const id of ids(sorePlan(s, r)!)) expect(['easyCardio', 'openBooks', 'hip9090', 'shoulderStretch', 'balanceReach', 'rollDown', 'deadBug', 'singleLegBridge', 'sideLyingLegLift', 'bodySplitSquat']).toContain(id);
    }
    expect(ids(sorePlan(around, 'strength')!)).not.toContain('shoulderStretch');
  });
  it('no bullpen, drills or arm strength on the way back or on a lighter day', () => {
    const states = [armState([e(MON, 3)], null, MON), ...[1, 2, 3].map((step) => ({ stage: 'back' as const, step, of: 3, afterPain: true, twice: false }))];
    for (const s of states) for (const r of roles) {
      const p = sorePlan(s, r)!;
      expect(p.blocks.some((b) => b.title === 'Throwing')).toBe(false);
      for (const id of ids(p)) expect(['rocker', 'walkingWindup', 'proneYT', 'sideLyingEr', 'landStrong', 'penVelo']).not.toContain(id);
    }
  });
  it('names the day on the strip, and leaves normal days alone', () => {
    expect(soreWord(sore, 'bullpen')).toBe('Rest');
    expect(soreWord(armState([e(MON, 1)], null, MON), 'bullpen')).toBeNull();
  });
});

describe('the workouts for each focus', () => {
  const STEP = { pct: 100, week: 8 };
  it('two drills a day, ten throws, and no plain or made-up equipment', () => {
    for (const t of TRACKS) for (const easy of [true, false]) {
      const d = drillsFor(t.id, easy, STEP);
      expect(d).toHaveLength(2);
      for (const x of d) expect(x.dose).toBe('5 throws');
    }
    expect(drillsFor('arsenal', false, { pct: 80, week: 1 }).map((x) => x.id)).not.toContain('mixedGrips');
  });
  it('arm strength is the same five moves on Monday and Thursday, after the lift, plus Saturday for arm health', () => {
    const WEEK: Array<[string, Role]> = [['2027-01-11', 'strength'], ['2027-01-12', 'prep'], ['2027-01-13', 'bullpen'], ['2027-01-14', 'recover'], ['2027-01-15', 'prep'], ['2027-01-16', 'bullpen']];
    for (const t of TRACKS) {
      const on = WEEK.filter(([d, r]) => {
        const p = withTrack(planForRole('good', r), { main: t.id, second: null }, r, 'good', { pct: 70, week: 2 }, d).plan;
        const at = p.blocks.findIndex((b) => b.title === 'Arm strength');
        if (at < 0) return false;
        expect(p.blocks[at].items.map((x) => x.id)).toEqual(['sideLyingEr', 'proneYT', 'oneArmRow', 'hammerTurns', 'wristCurls']);
        for (const early of ['Warm-up', 'Throwing', 'Catch play', 'Lift, upper body']) expect(p.blocks.findIndex((b) => b.title === early)).toBeLessThan(at);
        return true;
      }).map(([d]) => d.slice(8));
      expect(on).toEqual(t.id === 'arm' ? ['11', '14', '16'] : ['11', '14']);
    }
  });
  it('lifting moves from build to strength to season by date', () => {
    expect(['2027-01-05', '2027-01-30', '2027-01-31', '2027-02-26'].map((d) => phaseOn(d).id)).toEqual(['build', 'build', 'strength', 'season']);
    const lift = (d: string) => withTrack(planForRole('good', 'bullpen'), { main: 'velo', second: null }, 'bullpen', 'good', STEP, d).plan.blocks.find((b) => b.title === 'Lift, legs')!.items[0].dose;
    expect([lift('2027-01-06'), lift('2027-02-03')]).toEqual(['3 x 8', '4 x 5']);
  });
  const day = (main: 'velo' | 'command' | 'arsenal' | 'arm', d: string, pct: number, r: Role = 'bullpen') => ids(withTrack(planForRole('good', r), { main, second: null }, r, 'good', { pct, week: 7 }, d).plan);
  it('max long toss from 90% and pulldowns from 95%, Saturdays only, one kind a day, never for arm health', () => {
    const SATF = '2027-02-13';
    expect(day('velo', SATF, 85)).not.toEqual(expect.arrayContaining(['maxLongToss']));
    expect(day('velo', SATF, 90)).toContain('maxLongToss');
    expect(day('velo', SATF, 95)).toContain('pulldowns');
    expect(day('velo', SATF, 95)).not.toContain('maxLongToss');
    expect(day('command', SATF, 95)).toContain('maxLongToss');
    for (const x of [day('arm', SATF, 100), day('velo', '2027-02-17', 95), day('velo', '2027-02-27', 100), day('velo', '2027-03-20', 100)]) for (const id of ['pulldowns', 'maxLongToss']) expect(x).not.toContain(id);
  });
  it('the bullpen after hard throws is short and easy, whatever the road says', () => {
    const p = withPen(withTrack(planForRole('good', 'bullpen'), { main: 'velo', second: null }, 'bullpen', 'good', { pct: 95, week: 7 }, '2027-02-20').plan, 'Bullpen: 2 bullpens of 35 pitches at 90 to 95%.');
    expect(p.blocks.find((b) => b.title === 'Easy bullpen')!.note).toMatch(/15 pitches/);
    expect(JSON.stringify(p)).not.toMatch(/of 35/);
  });
  it('never weighted, plyo or one-arm heavy balls', () => {
    for (const t of TRACKS) for (const r of roles) {
      const text = JSON.stringify(withTrack(planForRole('good', r), { main: t.id, second: null }, r, 'good', STEP, '2027-02-13').plan).toLowerCase().replaceAll('lightest weighted ball', '');
      for (const bad of ['weighted', 'plyo', '\u2014']) expect(text).not.toContain(bad);
    }
  });
});
