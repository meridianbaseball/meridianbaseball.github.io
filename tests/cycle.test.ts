import { describe, expect, it } from 'vitest';
import { carryFromYesterday, daysFromGamePlan, nextBullpen, planForRole, schedule, withCarry } from '../src/plan/cycle';
import { bandSeries, dailySix, matFlow } from '../src/plan/plans';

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

  it('a missed arm strength set or mat flow moves to today once, never onto a bullpen day, the day before one, or Sunday', () => {
    expect(carryFromYesterday('recover', null, 'strength', 'good')?.line).toMatch(/^Yesterday.s mat flow moved to today/); // today already has arm strength
    expect(carryFromYesterday('recover', 'all', 'strength', 'good')).toBeNull();
    expect(carryFromYesterday('recover', 'some', 'strength', 'good')).toBeNull();
    // Thursday missed, Friday gets ready for Saturday: mat flow moves, arm strength is skipped.
    const fri = carryFromYesterday('recover', 'none', 'prep', 'good');
    expect(fri?.moved?.items.map((x) => x.id)).toEqual(matFlow.map((x) => x.id));
    expect(carryFromYesterday('strength', null, 'prep', 'good')?.line).toMatch(/arm strength is skipped/);
    expect(carryFromYesterday('strength', null, 'bullpen', 'good')?.moved).toBeNull();
    expect(carryFromYesterday('recover', null, 'bullpen', 'good')?.moved).toBeNull();
    expect(carryFromYesterday('bullpen', null, 'recover', 'good')).toBeNull();
    expect(carryFromYesterday('recover', null, 'strength', 'sore')).toBeNull();
    const plan = withCarry(planForRole('good', 'strength'), carryFromYesterday('recover', null, 'strength', 'good'));
    expect(plan.blocks.at(-1)?.title).toBe('From yesterday');
  });

  it('recovery day has the mat flow; sore skips side plank and bird dog; Sunday has only the optional daily six and mat flow', () => {
    expect(planForRole('good', 'recover').blocks.some((b) => b.title === 'Mat flow')).toBe(true);
    const sore = planForRole('sore', 'recover').blocks.flatMap((b) => b.items).map((x) => x.id);
    expect(sore).toContain('deadBug');
    expect(sore).not.toContain('sidePlank');
    expect(sore).not.toContain('birdDog');
    const off = planForRole('good', 'off');
    expect(off.headline).toMatch(/Day off\. No throwing/);
    expect(off.blocks.flatMap((b) => b.items).every((x) => [...matFlow, ...dailySix.items].some((m) => m.id === x.id))).toBe(true);
  });

  it('dead bug every day right after the moving warm-up', () => {
    const ids = planForRole('good', 'bullpen').blocks.flatMap((b) => b.items).map((x) => x.id);
    expect(ids.indexOf('deadBug')).toBe(ids.indexOf('dynamic') + 1);
  });

  it('throwing drills only on a Good day', () => {
    const items = (f: 'good' | 'tired' | 'sore', r: 'prep' | 'bullpen') => planForRole(f, r).blocks.flatMap((b) => b.items);
    expect(items('good', 'prep').some((x) => x.drill)).toBe(true);
    expect(items('good', 'bullpen').some((x) => x.drill)).toBe(true);
    for (const f of ['tired', 'sore'] as const) for (const r of ['prep', 'bullpen'] as const) expect(items(f, r).some((x) => x.drill)).toBe(false);
  });

  it('a higher check-in number gets a lighter version of the same day, and pain stops every day', () => {
    expect(planForRole('good', 'prep').blocks.flatMap((b) => b.items).some((x) => x.band)).toBe(true);
    expect(planForRole('sore', 'prep').blocks.flatMap((b) => b.items).some((x) => x.band)).toBe(false);
    expect(planForRole('sore', 'recover').blocks.flatMap((b) => b.items).some((x) => x.band)).toBe(false);
    for (const r of ['bullpen', 'recover', 'strength', 'prep'] as const) expect(planForRole('pain', r).stop).toBe(true);
    expect(JSON.stringify([planForRole('good', 'recover'), planForRole('tired', 'prep')])).not.toContain('\u2014');
  });

  it('bullpen day runs the full warm-up in order: moving, mobility, full band series, then throwing warm-up', () => {
    const ids = planForRole('good', 'bullpen').blocks.flatMap((b) => b.items).map((x) => x.id);
    const at = (id: string) => ids.indexOf(id);
    for (const b of bandSeries) expect(ids).toContain(b.id);
    expect(at('dynamic')).toBeLessThan(at('openBooks'));
    expect(at('openBooks')).toBeLessThan(at(bandSeries[0].id));
    expect(at(bandSeries[bandSeries.length - 1].id)).toBeLessThan(at('catchPlay'));
    expect(at('catchPlay')).toBeLessThan(at('rocker'));
  });

  // The lightest weighted ball is allowed only as a hand weight for shoulder raises, never in a throw.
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
    for (const f of ['good', 'tired', 'sore'] as const) for (const r of ['bullpen', 'recover', 'strength', 'prep', 'off'] as const) expect(planForRole(f, r).blocks.flatMap((b) => b.items).length).toBeGreaterThan(0);
    expect(planForRole('pain', 'off').stop).toBe(true);
  });
});

describe('winter break', () => {
  it('has no team throwing days until Saturday, January 2', () => {
    const days = schedule('2026-12-30', null);
    expect(days.map((d) => d.role)).toEqual(['strength', 'strength', 'prep', 'bullpen', 'off', 'strength', 'prep']);
    expect(days[3].date).toBe('2027-01-02');
  });
});

describe('squeeze carry', () => {
  it('is in every full throwing-day warm-up, one carry per arm, and not on sore days', async () => {
    const { planForRole } = await import('../src/plan/cycle');
    for (const role of ['bullpen', 'prep'] as const) expect(planForRole('good', role).blocks[0].items.some((x) => x.id === 'squeezeCarry')).toBe(true);
    expect(JSON.stringify(planForRole('sore', 'bullpen'))).not.toContain('squeezeCarry');
  });
});

describe('lift day', () => {
  it('lists the strength lifts with body-weight goals by level', async () => {
    const { lifts, EX } = await import('../src/plan/plans');
    expect(lifts.map((x) => x.id)).toEqual(['trapBar', 'squat', 'splitSquat', 'chinUps', 'pushUps', 'core']);
    expect(EX.trapBar.how).toContain('1.25x, 1.5x, 1.75x and 2x your body weight');
    expect(EX.squat.how).toContain('1.75x to 2x your body weight');
  });
});
