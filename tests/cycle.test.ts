import { describe, expect, it } from 'vitest';
import { daysFromGamePlan, nextBullpen, planForRole, schedule, type Role } from '../src/plan/cycle';
import { bandSeries, hasArmStrength } from '../src/plan/plans';

// 2026-12-19 is a Saturday, 2026-12-23 a Wednesday.
describe('bullpen to bullpen', () => {
  it('lays out a full week: Sunday off, Monday strength, then bullpen to bullpen', () => {
    // From Sunday the 20th: off, strength, get ready, bullpen (Wed), recovery, get ready, bullpen (Sat).
    expect(schedule('2026-12-20', '2026-12-19').map((d) => d.role)).toEqual(['off', 'strength', 'prep', 'bullpen', 'recover', 'prep', 'bullpen']);
    expect(schedule('2026-12-21', '2026-12-19')).toHaveLength(7);
  });

  it('lays out Wednesday to Saturday as recovery, get ready, bullpen, then Sunday off', () => {
    expect(schedule('2026-12-24', '2026-12-23').slice(0, 4).map((d) => [d.date, d.role])).toEqual([['2026-12-24', 'recover'], ['2026-12-25', 'prep'], ['2026-12-26', 'bullpen'], ['2026-12-27', 'off']]);
  });

  it('on a practice day today is the bullpen', () => {
    expect(nextBullpen('2026-12-19')).toBe('2026-12-19');
    expect(schedule('2026-12-19', null)[0]).toEqual({ date: '2026-12-19', role: 'bullpen' });
  });

  it('his own recent bullpen on another day makes the next day recovery', () => {
    expect(schedule('2026-12-22', '2026-12-21')[0].role).toBe('recover'); // threw Monday, so Tuesday recovers
    expect(schedule('2026-12-22', '2026-11-01')[0].role).toBe('prep');
  });

  it('never lifts two days in a row, however many open days there are', () => {
    const lift = (r: Role) => r === 'strength' || r === 'recover';
    for (const from of ['2026-12-28', '2026-12-29', '2027-03-01']) {
      const days = schedule(from, null, []);
      expect(days.some((d) => lift(d.role))).toBe(true);
      days.slice(1).forEach((d, i) => expect(lift(d.role) && lift(days[i].role), d.date).toBe(false));
    }
    // A day keeps its role as the week goes by.
    expect(schedule('2026-12-29', null)[0].role).toBe(schedule('2026-12-28', null)[1].role);
  });

  it('is the same three steps six days a week, and nothing on Sunday', () => {
    for (const r of ['bullpen', 'recover', 'strength', 'prep'] as const) expect(planForRole('good', r).blocks.map((b) => b.title)).toEqual(['Warm up', 'Throw', 'After you throw']);
    for (const f of ['good', 'tired', 'sore'] as const) expect(planForRole(f, 'off').blocks).toEqual([]);
    expect(planForRole('good', 'off').headline).toMatch(/Day off\. No throwing/);
  });

  it('a higher check-in number gets a lighter version of the same day, and pain stops every day', () => {
    expect(planForRole('good', 'prep').blocks.flatMap((b) => b.items).some((x) => x.band)).toBe(true);
    expect(planForRole('sore', 'prep').blocks.flatMap((b) => b.items).some((x) => x.band)).toBe(false);
    expect(planForRole('sore', 'recover').blocks.flatMap((b) => b.items).some((x) => x.band)).toBe(false);
    for (const r of ['bullpen', 'recover', 'strength', 'prep'] as const) expect(planForRole('pain', r).stop).toBe(true);
    expect(JSON.stringify([planForRole('good', 'recover'), planForRole('tired', 'prep')])).not.toContain('\u2014');
  });

  it('bullpen day runs the warm-up in order: moving, light bands, catch, and stretches only after throwing', () => {
    const ids = planForRole('good', 'bullpen').blocks.flatMap((b) => b.items).map((x) => x.id);
    const at = (id: string) => ids.indexOf(id);
    for (const b of bandSeries) expect(ids).toContain(b.id);
    expect(at('buildUps')).toBeLessThan(at(bandSeries[0].id));
    expect(at('sleeperStretch')).toBeGreaterThan(at('pen'));
    expect(at(bandSeries[bandSeries.length - 1].id)).toBeLessThan(at('catchPlay'));
    expect(at('catchPlay')).toBeLessThan(at('pen'));
  });

  // A weighted ball is a hand weight for shoulder raises, or the optional easy reverse throw (tested in armCare). Never a forward throw.
  it('never prescribes weighted or plyo balls, pulldowns, run-and-guns or max-distance throws', () => {
    for (const f of ['good', 'tired', 'sore'] as const) for (const r of ['bullpen', 'recover', 'strength', 'prep'] as const) {
      const text = JSON.stringify(planForRole(f, r)).toLowerCase().replace('no max-distance', '').replaceAll('lightest weighted ball', '');
      for (const bad of ['weighted', 'plyo', 'pulldown', 'run and gun', 'run-and-gun', 'max-distance', 'max distance', 'crow hop']) expect(text).not.toContain(bad);
    }
  });
});

describe('days from the coach\u2019s game readiness plan', () => {
  const gp = {
    made: '2027-03-14', state: 'building' as const,
    next: { date: '2027-03-17', pitches: 35 },
    road: [{ date: '2027-03-17', pitches: 35 }, { date: '2027-03-21', pitches: 45 }],
    week: [
      { date: '2027-03-14', kind: 'off' as const }, { date: '2027-03-15', kind: 'catch' as const }, { date: '2027-03-16', kind: 'light' as const },
      { date: '2027-03-17', kind: 'outing' as const }, { date: '2027-03-18', kind: 'recovery' as const },
    ],
  };

  it('runs today through his next outing with what to throw each day', () => {
    const days = daysFromGamePlan(gp, '2027-03-14')!;
    expect(days.map((d) => d.role)).toEqual(['off', 'strength', 'prep', 'bullpen']);
    expect(days[3].throwing).toMatch(/35 pitches/);
    expect(days[0].throwing).toMatch(/No throwing/);
  });

  it('before the first practice the week follows the team schedule instead', () => {
    expect(daysFromGamePlan({ ...gp, made: '2026-12-20', week: gp.week.map((d) => ({ ...d, date: `2026-12-${Number(d.date.slice(8)) + 6}` })) }, '2026-12-20')).toBeNull();
  });

  it('falls back to the practice-day guess when the plan is old, missing or stopped', () => {
    expect(daysFromGamePlan(gp, '2027-03-19')).toBeNull();
    expect(daysFromGamePlan(null, '2027-03-14')).toBeNull();
    expect(daysFromGamePlan({ ...gp, state: 'stopped' }, '2027-03-14')).toBeNull();
  });

  it('an off day still gets its own plan, and pain still stops it', () => {
    expect(planForRole('good', 'off').headline).toMatch(/Day off/);
    for (const f of ['good', 'tired', 'sore'] as const) for (const r of ['bullpen', 'recover', 'strength', 'prep'] as const) expect(planForRole(f, r).blocks.flatMap((b) => b.items).length).toBeGreaterThan(0);
    expect(planForRole('pain', 'off').stop).toBe(true);
  });
});

describe('winter break', () => {
  it('has no team throwing days until Saturday, January 2', () => {
    const days = schedule('2026-12-30', null);
    expect(days.map((d) => d.role)).toEqual(['strength', 'prep', 'prep', 'bullpen', 'off', 'strength', 'prep']);
    expect(days[3].date).toBe('2027-01-02');
  });
});

describe('arm strength days', () => {
  it('full sets on Monday and Thursday, one light set on every other throwing day, and no weight room lifts in the day', () => {
    const week = schedule('2027-01-17', '2027-01-16').map((d) => [d.date, planForRole('good', d.role)] as const);
    const strong = week.filter(([, p]) => p.blocks.some(hasArmStrength));
    const light = week.filter(([, p]) => p.blocks.some((b) => b.items.some((x) => x.id === 'sideLyingEr' && x.dose === '1 x 10, light')));
    expect(light.map(([d]) => d)).toEqual(['2027-01-19', '2027-01-20', '2027-01-22', '2027-01-23']);
    expect(strong.map(([d]) => d)).toEqual(['2027-01-18', '2027-01-21']);
    expect(strong[0][1].blocks[2].items.map((x) => x.id)).toEqual(['sideLyingEr', 'proneYT', 'turnOverCurls', 'hammerTurns', 'wristCurls', 'sleeperStretch']);
    expect(JSON.stringify(week)).not.toMatch(/squat|hex bar|bench press/i);
  });
});
