import { describe, expect, it } from 'vitest';
import { withPen } from '../src/plan/PlanPage';
import { armState, armStateOn, holdFrom, sorePlan, soreWord, type Entry } from '../src/lib/soreness';
import { SCALE, SCALE_WORDS, shown, toStored } from '../src/lib/armScale';
import { fullEffort, pitchMix, regularDay, weekCounts } from '../src/lib/track';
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
  it('no bullpen, drills or full arm strength on the way back or at a 3', () => {
    const states = [armState([e(MON, 3)], null, MON), ...[1, 2, 3].map((step) => ({ stage: 'back' as const, step, of: 3, afterPain: true, twice: false }))];
    for (const s of states) for (const r of roles) {
      const p = sorePlan(s, r)!;
      expect(ids(p).some((x) => /^pen/.test(x))).toBe(false);
      if (s.stage === 'light') expect(p.blocks.flatMap((b) => b.items).some((x) => /3 x 10/.test(x.dose ?? '') && x.id !== 'bodySplitSquat')).toBe(false);
      else for (const id of ids(p)) expect(['rocker', 'walkingWindup', 'proneYT', 'sideLyingEr', 'landStrong', 'penVelo']).not.toContain(id);
    }
  });
  const at3 = (areas: string[], before?: string[]) => armState([...(before ? [{ ...e(TUE, 3), areas: before }] : []), { ...e(WED, 3), areas }], null, WED);
  it('a 3 still throws every day, and a bullpen day turns into an arm care day', () => {
    for (const r of ['bullpen', 'recover', 'strength', 'prep'] as Role[]) expect(ids(sorePlan(at3([]), r)!)).toContain('easyCatch');
    const p = sorePlan(at3(['Elbow']), 'bullpen')!;
    expect(p.headline).toBe('Arm care day. Easy catch, no bullpen.');
    expect(ids(p)).toEqual(expect.arrayContaining(['sideLyingEr', 'sleeperStretch', 'bodySplitSquat']));
    expect(soreWord(at3([]), 'bullpen')).toBe('Care');
  });
  it('never picks exercises from where it hurts', () => {
    expect(sorePlan(at3(['Elbow']), 'bullpen')).toEqual(sorePlan(at3(['Shoulder']), 'bullpen'));
  });
  it('the same spot at two check-ins in a row goes to the athletic trainer, with no arm set', () => {
    const s = at3(['Elbow', 'Back'], ['Elbow']);
    expect(s.spot).toBe('Elbow');
    expect(JSON.stringify(sorePlan(s, 'bullpen'))).toMatch(/Same spot \(elbow\).*See the athletic trainer before you throw/);
    expect(JSON.stringify(sorePlan(s, 'prep'))).toMatch(/See the athletic trainer before you throw/);
    expect(ids(sorePlan(s, 'bullpen')!)).not.toContain('sideLyingEr');
    expect(at3(['Elbow'], ['Shoulder']).spot).toBeUndefined();
  });
  it('nothing he reads blames him for being sore', () => {
    for (const s of [sore, around, at3(['Elbow'], ['Elbow']), at3([])]) for (const r of roles) expect(JSON.stringify(sorePlan(s, r))).not.toMatch(/fall(ing|en)? behind|you.re behind|missed too|your fault|should have|didn.t do/i);
  });
  it('names the day on the strip, and leaves normal days alone', () => {
    expect(soreWord(sore, 'bullpen')).toBe('Rest');
    expect(soreWord(armState([e(MON, 1)], null, MON), 'bullpen')).toBeNull();
  });
});

describe('the regular plan', () => {
  const STEP = { pct: 100, week: 8 };
  const day = (x: boolean, r: Role, d: string, pct: number, week = 7) => regularDay(planForRole('good', r), x, r, 'good', { pct, week }, d).plan;
  it('catch builds to the bullpen, ends with changeups, and nobody is told to change targets', () => {
    const how = (r: Role, pct: number, d = '2027-01-20') => day(false, r, d, pct, 2).blocks[1].items;
    expect(how('bullpen', 80)[0].how).toMatch(/about 80%, same as your bullpen.*changeup grip for the last 5/);
    expect(how('bullpen', 80)[1].how).toMatch(/About 80% effort/);
    expect(how('bullpen', 100, '2027-02-24')[0].how).toMatch(/about 90%/);
    for (const r of ['recover', 'prep', 'strength'] as Role[]) expect(how(r, 80)[0].how).toMatch(/Easy effort.*last 5 throws/);
    expect(JSON.stringify([how('bullpen', 80), how('prep', 80)])).not.toMatch(/target|spot/i);
  });
  it('never adds a step, and hard days are only Wednesday and Saturday', () => {
    for (const x of [true, false]) for (const r of roles) for (const d of ['2027-02-10', '2027-02-13']) {
      const p = day(x, r, d, STEP.pct, STEP.week);
      expect(p.blocks.length).toBe(planForRole('good', r).blocks.length);
      expect(ids(p).some((y) => /^(pen|maxLongToss|pulldowns)/.test(y))).toBe(r === 'bullpen');
    }
  });
  it('arm strength twice a week, always after throwing', () => { expect(weekCounts(false).strength).toBe(2); });
  it('full speed on the mound starts at 90% with 5 fastballs, Wednesdays only, and breaking balls start at step 3', () => {
    expect(fullEffort({ pct: 85, week: 5 }, '2027-02-03')).toBeNull();
    expect(fullEffort({ pct: 90, week: 6 }, '2027-02-10')).toBe('last5');
    expect(fullEffort({ pct: 90, week: 6 }, '2027-02-13')).toBeNull();
    expect(fullEffort({ pct: 95, week: 7 }, '2027-02-17')).toBe('all');
    expect(pitchMix({ pct: 85, week: 2 })).toMatch(/changeup only/);
    expect(pitchMix({ pct: 85, week: 3 })).toMatch(/breaking/);
    expect(pitchMix({ pct: 95, week: 7 })).toMatch(/All/);
  });
  it('max long toss from 90% for everyone, pulldowns from 95% only with extras, Saturdays only, one kind a day', () => {
    const SATF = '2027-02-13';
    expect(ids(day(true, 'bullpen', SATF, 85))).not.toContain('maxLongToss');
    expect(ids(day(true, 'bullpen', SATF, 90))).toContain('maxLongToss');
    expect(ids(day(true, 'bullpen', SATF, 95))).toContain('pulldowns');
    expect(ids(day(true, 'bullpen', SATF, 95))).not.toContain('maxLongToss');
    expect(ids(day(false, 'bullpen', SATF, 95))).toContain('maxLongToss');
    for (const [d, pct] of [['2027-02-17', 95], ['2027-02-27', 100], ['2027-03-20', 100]] as Array<[string, number]>) for (const id of ['pulldowns', 'maxLongToss']) expect(ids(day(true, 'bullpen', d, pct))).not.toContain(id);
  });
  it('the bullpen after hard throws is short and easy, whatever the road says', () => {
    const p = withPen(day(true, 'bullpen', '2027-02-20', 95), 'Bullpen: 2 bullpens of 35 pitches at 90 to 95%.');
    expect(p.blocks.find((b) => b.title === 'Throw')!.items.at(-1)!.dose).toMatch(/15 pitches/);
    expect(JSON.stringify(p)).not.toMatch(/of 35/);
  });
  it('never weighted, plyo or one-arm heavy balls', () => {
    for (const x of [true, false]) for (const r of roles) {
      const text = JSON.stringify(day(x, r, '2027-02-13', STEP.pct, STEP.week)).toLowerCase().replaceAll('lightest weighted ball', '');
      for (const bad of ['weighted', 'plyo', '\u2014']) expect(text).not.toContain(bad);
    }
  });
});
