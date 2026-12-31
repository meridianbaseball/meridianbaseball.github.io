import { describe, expect, it } from 'vitest';
import { FULL_ROW, bigDay, capMph, daysLine, penLine, ramp, weekStart, ROWS } from '../src/lib/ramp';
import { calendarCap } from '../src/lib/readiness';
import { DEFAULTS, buildSchedule, weekday } from '../src/lib/schedule';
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

  it('radar cap is a percent of his top fastball, never at 100%', () => {
    expect(capMph(78, ROWS[0])).toBe(62);
    expect(capMph(null, ROWS[0])).toBeNull();
    expect(capMph(78, ROWS[FULL_ROW])).toBeNull();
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

  it('the team schedule and Game readiness use the same counts', () => {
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
