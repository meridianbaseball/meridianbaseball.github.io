import { describe, expect, it } from 'vitest';
import { FULL_ROW, bigDay, catchDay, daysLine, penLine, plus, ramp, suggestStart, weekStart, ROWS, type RampInput } from '../src/lib/ramp';
import { calendarCap } from '../src/lib/readiness';
import type { StartId } from '../src/types';
import { DEFAULTS, buildSchedule, weekday } from '../src/lib/schedule';
import { armState } from '../src/lib/soreness';
import { dayPlan } from '../src/plan/PlanPage';
import type { Plan } from '../src/plan/plans';
import { youtubeId } from '../src/plan/videos';

describe('road to the season', () => {
  it('before Jan 2 says when it starts and when 100% comes on schedule', () => {
    const r = ramp({ today: '2026-12-30', penDays: [], painDays: [], stopped: false });
    expect(r.state).toBe('not-started');
    expect(r.headline).toBe('Week 1');
    expect(r.fullPlanned).toBe('2027-02-21');
    expect(weekStart(FULL_ROW)).toBe('2027-02-21');
  });

  it('climbs one row per week with a bullpen and stays on track', () => {
    const pens = ['2027-01-02', '2027-01-06', '2027-01-09', '2027-01-13', '2027-01-16'];
    const r = ramp({ today: '2027-01-18', penDays: pens, painDays: [], stopped: false });
    expect(r.state).toBe('on-track');
    expect(r.row.week).toBe(3);
    expect(r.fullOn).toBe(r.fullPlanned);
    expect(penLine(r, '2027-01-20')).toMatch(/30 pitches at about 85%/);
  });

  it('a missed week repeats and pushes 100% back; two missed also step back', () => {
    const one = ramp({ today: '2027-01-18', penDays: ['2027-01-02', '2027-01-13'], painDays: [], stopped: false });
    expect(one.state).toBe('behind');
    expect(one.behind).toBe(1);
    expect(one.fullOn).toBe('2027-02-28');
    expect(one.why).toMatch(/never made up/);
    const two = ramp({ today: '2027-01-25', penDays: ['2027-01-02', '2027-01-06'], painDays: [], stopped: false });
    expect(two.row.week).toBe(1);
    expect(two.behind).toBe(3);
  });

  it('a sore week repeats, and pain stops it', () => {
    const r = ramp({ today: '2027-01-11', penDays: ['2027-01-02', '2027-01-06'], painDays: [], heldDays: ['2027-01-05'], stopped: false });
    expect(r.weeks.find((w) => w.week === 1)!.result).toBe('held');
    expect(ramp({ today: '2027-01-11', penDays: [], painDays: [], stopped: true }).state).toBe('stopped');
  });

});

describe('where he starts', () => {
  const go = (level: StartId, from: string, today = from, x: Partial<RampInput> = {}) => ramp({ today, penDays: [], painDays: [], stopped: false, start: { level, from }, ...x });

  it('steady catch, first practice Saturday Jan 2: the same road as everyone', () => {
    const r = go('catch', '2027-01-02');
    expect(r.state).toBe('on-track');
    expect(penLine(r, '2027-01-02')).toBe('Bullpen: Up to 20 pitches at about 80%.');
    expect(r.fullOn).toBe(r.fullPlanned);
  });
  it('steady catch, joining later: one 20-pitch bullpen the first week, then one step a week', () => {
    const r = go('catch', '2027-02-01');
    expect(r.headline).toBe('On his own start');
    expect(penLine(r, '2027-02-03')).toBeNull();
    expect(catchDay(r, '2027-02-03')).toMatchObject({ on: true });
    expect(penLine(r, '2027-02-06')).toMatch(/20 pitches at about 80%/);
    expect(penLine(r, '2027-02-10')).toMatch(/20 pitches at about 80%/);
    expect(penLine(r, '2027-02-17')).toMatch(/25 pitches/);
    expect(r.why).toMatch(/First game no sooner than/);
  });
  it('already throwing bullpens: starts at the count he is used to, never past the team and never at full effort', () => {
    const at = (pitches: number, from: string) => go('pens', from, from, { start: { level: 'pens', from, pitches } }).row;
    expect(bigDay(at(20, '2027-02-10'))).toBe(20);
    expect(bigDay(at(25, '2027-02-10'))).toBe(25);
    expect(at(30, '2027-02-10')).toMatchObject({ pct: 85 });
    expect(at(30, '2027-01-02').week).toBe(0);
  });
  it('some catch gets 2 weeks of catch and not throwing gets 4, building days and distance, with no bullpen in either', () => {
    for (const [level, n] of [['some', 2], ['none', 4]] as const) {
      const r = go(level, '2027-01-02');
      expect(r.state).toBe('catch');
      expect(r.own!.catchWeeks).toHaveLength(n);
      const end = plus('2027-01-02', n * 7);
      expect(r.own!.pensFrom).toBe(end);
      for (let d = '2027-01-02'; d < end; d = plus(d, 1)) expect([penLine(r, d), catchDay(r, d) !== null]).toEqual([null, true]);
      expect(penLine(r, end)).toMatch(/20 pitches/);
    }
    const w = go('none', '2027-01-02').own!.catchWeeks;
    expect(w.map((x) => x.days.length)).toEqual([3, 3, 4, 5]);
    expect(w.map((x) => x.feet)).toEqual([60, 75, 90, 120]);
  });
  it('a month before the first game and not throwing: no game until he is built for one', () => {
    const r = go('none', '2027-02-10');
    expect(r.own!.pensFrom).toBe('2027-03-10');
    expect(r.why).toMatch(/First game no sooner than the week of Sun, May 9, at about 45 pitches/);
  });
  it('a day off from throwing stays off when he checks in at 3, and pain wins over everything', () => {
    const r = go('none', '2027-02-01');
    const tue = catchDay(r, '2027-02-02');
    const sat = catchDay(r, '2027-02-06');
    const at = (scale: number, flag = '') => armState([{ date: '2027-02-02', scale, flag }], null, '2027-02-02');
    const has = (p: Plan) => p.blocks.some((b) => b.title === 'Throw');
    expect(has(dayPlan(at(1), null, 'prep', null, '2027-02-02', tue).plan)).toBe(false);
    expect(has(dayPlan(at(3), null, 'prep', null, '2027-02-02', tue).plan)).toBe(false);
    expect(JSON.stringify(dayPlan(at(1), null, 'bullpen', null, '2027-02-06', sat).plan)).toMatch(/25 throws, out to 60 feet/);
    expect(dayPlan(at(1, 'pain'), null, 'bullpen', null, '2027-02-06', sat).plan.stop).toBe(true);
  });
  it('a sore or painful catch week repeats, and pain still stops everything', () => {
    expect(go('some', '2027-01-02', '2027-01-12', { heldDays: ['2027-01-06'] }).own!.pensFrom).toBe('2027-01-23');
    const hurt = go('none', '2027-01-02', '2027-01-05', { painDays: ['2027-01-05'], stopped: true });
    expect([hurt.state, penLine(hurt, '2027-02-20'), catchDay(hurt, '2027-01-06')]).toEqual(['stopped', null, null]);
  });
  it('after his start he climbs, and only his own missed weeks count as behind', () => {
    const pens = ['2027-01-16', '2027-01-20'];
    expect(go('some', '2027-01-02', '2027-01-25', { penDays: pens }).headline).toBe('On his own start');
    const missed = go('some', '2027-01-02', '2027-02-01', { penDays: pens });
    expect(missed.headline).toBe('1 week behind his start');
  });
  it('reads his log: bullpens, steady catch, some catch, and says nothing when nothing is recorded', () => {
    expect(suggestStart(5, 2, 26)).toEqual({ level: 'pens', pitches: 25 });
    expect(suggestStart(7, 0, 0)).toEqual({ level: 'catch' });
    expect(suggestStart(2, 0, 0)).toEqual({ level: 'some' });
    expect(suggestStart(0, 0, 0)).toBeNull();
  });
});

describe('the count builds smoothly into the first game', () => {
  it('the biggest day never drops except in the lighter week, and never jumps by more than 10', () => {
    ROWS.slice(1).forEach((r, i) => {
      const step = bigDay(r) - bigDay(ROWS[i]);
      expect(step).toBeLessThanOrEqual(10);
      if (step < 0) expect(r.focus).toMatch(/^Lighter on purpose/);
    });
    expect(Math.max(...ROWS.map(bigDay))).toBe(bigDay(ROWS.at(-1)!));
  });

  it('two days added together never jump by more than 10 a week once both days are on', () => {
    const sum = (r: (typeof ROWS)[number]) => (r.early?.n ?? 0) + (r.late?.n ?? 0);
    ROWS.slice(2).forEach((r, i) => expect(sum(r) - sum(ROWS[i + 1])).toBeLessThanOrEqual(10));
  });

  it('gives each day its own number, never the Wednesday count on Saturday', () => {
    const pens = ['2027-01-02', '2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27', '2027-02-03', '2027-02-10'];
    const r = ramp({ today: '2027-02-17', penDays: pens, painDays: [], stopped: false });
    expect(daysLine(r.row)).toBe('35 Wednesday, 15 easy Saturday');
    expect(penLine(r, '2027-02-17')).toBe('Bullpen: Up to 35 pitches at 90 to 95%.');
    expect(penLine(r, '2027-02-20')).toBe('Bullpen: Up to 15 pitches at about 80%.');
    expect(penLine(r, '2027-02-27')).toBe('Bullpen: Up to 20 pitches to live hitters at 100%.');
  });

  it('the team schedule and the rest spacing use the same counts', () => {
    const open = buildSchedule(DEFAULTS, []).filter((e) => e.kind === 'open');
    expect(open.length).toBeGreaterThan(0);
    for (const e of open) {
      const row = ROWS.find((r) => e.date >= weekStart(r.week) && e.date < weekStart(r.week + 1))!;
      expect(e.plan).toContain(`Bullpen up to ${(weekday(e.date) >= 4 ? row.late : row.early)!.n} pitches`);
      expect(calendarCap(e.date)).toBe(bigDay(row));
    }
  });
});

describe('youtube links', () => {
  it('reads the video id from the usual link shapes and refuses other sites', () => {
    expect(youtubeId('https://youtu.be/abcDEF12345')).toBe('abcDEF12345');
    expect(youtubeId('https://www.youtube.com/watch?v=abcDEF12345&t=3')).toBe('abcDEF12345');
    expect(youtubeId('https://youtube.com/shorts/abcDEF12345')).toBe('abcDEF12345');
    expect(youtubeId('https://vimeo.com/123')).toBeNull();
    expect(youtubeId('not a link')).toBeNull();
  });
});
