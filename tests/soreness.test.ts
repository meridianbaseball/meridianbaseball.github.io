import { describe, expect, it } from 'vitest';
import { withPen } from '../src/plan/PlanPage';
import { armState, armStateOn, holdFrom, sorePlan, soreWord, type Entry } from '../src/lib/soreness';
import { SCALE, SCALE_WORDS, shown, toStored } from '../src/lib/armScale';
import { drillFor, fullEffort, pitchMix, weekCounts, withTrack, TRACKS } from '../src/lib/track';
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
      expect(ids(p).some((x) => /^pen/.test(x))).toBe(false);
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
  it('velocity and arm health get one catch-day drill, five throws; the others just play catch', () => {
    expect(TRACKS.map((t) => drillFor(t.id)?.dose ?? null)).toEqual(['5 throws', '5 throws', null, null]);
  });
  it('catch builds to the bullpen, ends with changeups on a normal arm, and nobody is told to change targets', () => {
    const how = (main: 'command' | 'arm' | 'velo', r: Role, pct: number, d = '2027-01-20') => withTrack(planForRole('good', r), { main, second: null }, r, 'good', { pct, week: 2 }, d).plan.blocks[1].items;
    expect(how('command', 'bullpen', 80)[0].how).toMatch(/about 80%, same as your bullpen.*changeup grip for the last 5/);
    expect(how('command', 'bullpen', 80)[1].how).toMatch(/About 80% effort/);
    expect(how('command', 'bullpen', 100, '2027-02-24')[0].how).toMatch(/about 90%/);
    expect(how('arm', 'bullpen', 80)[0].how).toMatch(/smooth and easy/);
    for (const r of ['recover', 'prep', 'strength'] as Role[]) expect(how('command', r, 80)[0].how).toMatch(/Easy effort.*last 5 throws/);
    expect(JSON.stringify([how('command', 'bullpen', 80), how('command', 'prep', 80)])).not.toMatch(/target|spot/i);
  });
  it('a focus changes the day but never adds a step, and hard days are only Wednesday and Saturday', () => {
    for (const t of [null, ...TRACKS]) for (const r of roles) for (const d of ['2027-02-10', '2027-02-13']) {
      const p = withTrack(planForRole('good', r), t && { main: t.id, second: null }, r, 'good', STEP, d).plan;
      expect(p.blocks.length).toBe(planForRole('good', r).blocks.length);
      expect(ids(p).some((x) => /^(pen|maxLongToss|pulldowns)/.test(x))).toBe(r === 'bullpen');
    }
  });
  it('arm strength twice a week, always after throwing', () => {
    for (const t of TRACKS) expect(weekCounts({ main: t.id, second: null }).strength).toBe(2);
  });
  it('full speed on the mound starts at 90% with 5 fastballs, Wednesdays only, and breaking balls start at step 3', () => {
    expect(fullEffort({ pct: 85, week: 5 }, '2027-02-03')).toBeNull();
    expect(fullEffort({ pct: 90, week: 6 }, '2027-02-10')).toBe('last5');
    expect(fullEffort({ pct: 90, week: 6 }, '2027-02-13')).toBeNull();
    expect(fullEffort({ pct: 95, week: 7 }, '2027-02-17')).toBe('all');
    expect(pitchMix({ pct: 85, week: 2 })).toMatch(/changeup only/);
    expect(pitchMix({ pct: 85, week: 3 })).toMatch(/breaking/);
    expect(pitchMix({ pct: 95, week: 7 })).toMatch(/All/);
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
    expect(p.blocks.find((b) => b.title === 'Throw')!.items.at(-1)!.dose).toMatch(/15 pitches/);
    expect(JSON.stringify(p)).not.toMatch(/of 35/);
  });
  it('never weighted, plyo or one-arm heavy balls', () => {
    for (const t of TRACKS) for (const r of roles) {
      const text = JSON.stringify(withTrack(planForRole('good', r), { main: t.id, second: null }, r, 'good', STEP, '2027-02-13').plan).toLowerCase().replaceAll('lightest weighted ball', '');
      for (const bad of ['weighted', 'plyo', '\u2014']) expect(text).not.toContain(bad);
    }
  });
});
