import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ shared: null as null | { team_id: string; data: unknown } }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u' }, access_token: 't' } } }) },
    rpc: async () => ({ data: 'team-1', error: null }),
    from: () => ({
      upsert: async (v: { team_id: string; data: unknown }) => { server.shared = JSON.parse(JSON.stringify(v)); return { data: null, error: null }; },
      select: () => ({ maybeSingle: async () => ({ data: server.shared, error: null }) }),
    }),
  }),
}));

import { db } from '../src/db';
import { clearAll, exportAll, importAll } from '../src/lib/backup';
import { SchedulePage } from '../src/pages/Schedule';
import { TeamSchedule, NextUp } from '../src/components/ScheduleList';
import {
  DEFAULTS, GAMES, applyBuild, buildSchedule, checks, forSharing, isOut, plannedGroupMin, practiceDaysBefore, weekday, type Away, type SharedSchedule,
} from '../src/lib/schedule';
import { schedule } from '../src/plan/cycle';
import { throwingDates } from '../src/plan/PlanPage';

const S = { ...DEFAULTS, wedStart1: '15:30', wedStart2: '17:00', weekdayStart: '15:30' };
const away = (from: string, to: string, freeBefore = ''): Away => ({ id: from, who: 'Coach Rouse', from, to, freeBefore });

beforeEach(async () => { localStorage.clear(); server.shared = null; await clearAll(db); });
afterEach(cleanup);

describe('schedule builder', () => {
  const built = buildSchedule(S, []);
  it('has exactly ten practice days before the opener, no Sundays, all 18 varsity games', () => {
    expect(practiceDaysBefore(built, '2027-03-10')).toBe(10);
    expect(built.filter((e) => e.kind !== 'date' && weekday(e.date) === 0)).toEqual([]);
    expect(built.filter((e) => e.kind === 'game' && e.level === 'Varsity')).toHaveLength(18);
    expect(new Set(built.map((e) => e.id)).size).toBe(built.length);
  });
  it('never practices on a varsity game day, before Feb 26 or after three straight game days', () => {
    const games = new Set(GAMES.filter((g) => g[5] === 'Varsity').map((g) => g[0]));
    for (const e of built.filter((x) => x.kind === 'practice')) { expect(games.has(e.date)).toBe(false); expect(e.date >= '2027-02-26').toBe(true); }
    expect(built.some((e) => e.date === '2027-04-09')).toBe(false);
    expect(built.some((e) => e.kind === 'open' && e.date >= '2027-02-26')).toBe(false);
  });
  it('keeps group coaching under ten hours and spends none while the coach is out', () => {
    expect(plannedGroupMin(built)).toBe(14 * 30);
    const b = buildSchedule(S, [away('2027-02-15', '2027-02-18')]);
    expect(b.filter((e) => e.date === '2027-02-17').every((e) => e.groupMin === 0)).toBe(true);
    expect(plannedGroupMin(b)).toBe(13 * 30);
  });
  it('moves a Wednesday to Tuesday and finishes Saturday early when he is only free mornings', () => {
    const b = buildSchedule(S, [away('2027-02-10', '2027-02-14', '09:00')]);
    expect(b.filter((e) => e.date === '2027-02-09' && e.kind === 'open')).toHaveLength(2);
    expect(b.some((e) => e.date === '2027-02-10')).toBe(false);
    const sat = b.find((e) => e.date === '2027-02-13')!;
    expect([sat.start, sat.end, sat.groupMin]).toEqual(['07:30', '09:00', 30]);
  });
  it('works with no times filled in', () => {
    const b = buildSchedule(DEFAULTS, [away('2027-02-10', '2027-02-14', '09:00')]);
    expect(b.find((e) => e.date === '2027-02-09')!.start).toBe('');
  });
  it('building again keeps what the coach changed, and the past', async () => {
    await applyBuild(db, S, '2026-12-29');
    await db.schedule.update('b-2027-01-06-1', { title: 'Mine', built: false });
    await applyBuild(db, { ...S, satStart: '10:00' }, '2027-01-04');
    expect((await db.schedule.get('b-2027-01-06-1'))!.title).toBe('Mine');
    expect((await db.schedule.get('b-2027-01-02-1'))!.start).toBe('09:00');
    expect((await db.schedule.get('b-2027-01-09-1'))!.start).toBe('10:00');
  });
});

describe('checks', () => {
  const built = buildSchedule(S, []);
  const text = (...a: Parameters<typeof checks>) => checks(...a).map((c) => c.text).join('\n');
  it('flags hours over ten, Sundays, long days and a missed practice day', () => {
    expect(text(built, [], 4)).toMatch(/11 hours, over the 10/);
    expect(text(built, [], 3)).not.toMatch(/over the 10/);
    expect(text(built, [], null)).toMatch(/already used/);
    expect(text(built, [], 0)).toMatch(/Exactly 10 practice days/);
    const p = built.find((e) => e.date === '2027-03-01')!;
    expect(text(built.filter((e) => e !== p), [], 0)).toMatch(/Only 9 practice days/);
    expect(text([...built, { ...p, id: 'x', date: '2027-02-28' }], [], 0)).toMatch(/Sunday practice: Feb 28/);
    expect(text([...built, { ...p, id: 'x', start: '18:00', end: '19:30' }], [], 0)).toMatch(/3 hours of practice in a day: Mar 1/);
  });
  it('counts at most six practice days in a week', () => {
    const p = built.find((e) => e.date === '2027-03-01')!;
    expect(practiceDaysBefore([...built, { ...p, id: 'x', date: '2027-02-28' }], '2027-03-10')).toBe(10);
  });
  it('lists games and practices a coach misses', () => {
    expect(text(built, [away('2027-03-10', '2027-03-12')], 0)).toMatch(/out for 2 games: Mar 10 vs Borah, Mar 11 vs Kuna/);
    expect(isOut(away('2027-02-13', '2027-02-13', '09:00'), { date: '2027-02-13', start: '07:30', end: '09:00' })).toBe(false);
    expect(isOut(away('2027-02-13', '2027-02-13', '09:00'), { date: '2027-02-13', start: '', end: '' })).toBe(true);
  });
});

describe('schedule page', () => {
  it('adds days out, builds, edits, and shares without coach notes', async () => {
    localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}');
    const u = userEvent.setup();
    render(<SchedulePage />);
    await u.click(await screen.findByRole('button', { name: 'Add days out' }));
    await u.type(screen.getByLabelText('First day out'), '2027-02-17');
    await u.type(screen.getByLabelText('Last day out'), '2027-02-17');
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Coach Rouse out Feb 17');
    await u.click(screen.getByRole('button', { name: 'Build the schedule' }));
    await screen.findByText(/^Built \d+ days/);
    expect(await screen.findAllByText('vs Borah')).toHaveLength(1);
    await u.click(screen.getByText('vs Borah'));
    const form = screen.getByLabelText('What').closest('form')!;
    await u.clear(within(form).getByLabelText('Place'));
    await u.type(within(form).getByLabelText('Place'), 'Main field');
    await u.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await db.schedule.get('g-2027-03-10-Varsity'))!.built).toBe(false));
    await u.click(screen.getByRole('button', { name: 'Share with players and coaches' }));
    await screen.findByText(/Shared\./);
    const sent = JSON.stringify(server.shared);
    expect(sent).toContain('Main field');
    expect(sent).not.toMatch(/coachNote|groupMin|group coaching/i);
    expect(screen.getByRole('button', { name: 'Share with players and coaches' })).toHaveProperty('disabled', true);
  });
  it('is in the backup', async () => {
    await applyBuild(db, S, '2026-12-29');
    await db.away.add(away('2027-02-17', '2027-02-17'));
    const n = await db.schedule.count();
    const json = await exportAll(db);
    await clearAll(db);
    await importAll(db, json);
    expect([await db.schedule.count(), await db.away.count()]).toEqual([n, 1]);
  });
});

describe('what players see', () => {
  const shared: SharedSchedule = forSharing(buildSchedule(S, []), [away('2027-02-17', '2027-02-17')]);
  it('lists days, plans and coaches out, with the next thing on Today', () => {
    render(<><NextUp data={shared} today="2027-01-01" onOpen={() => undefined} /><TeamSchedule data={shared} loading={false} today="2027-02-17" /></>);
    expect(screen.getByText('Sat, Jan 2, 9:00 AM')).toBeTruthy();
    expect(screen.getAllByText('Coach Rouse out').length).toBe(1);
    expect(screen.queryByText(/Catch play out to 90/)).toBeNull();
  });
  it('his week shows bullpens on the days the team throws, not always Wednesday', () => {
    const dates = throwingDates(forSharing(buildSchedule(S, [away('2027-02-10', '2027-02-11')]), []));
    const roles = Object.fromEntries(schedule('2027-02-08', null, undefined, undefined, dates).map((d) => [d.date, d.role]));
    expect(roles['2027-02-09']).toBe('bullpen');
    expect(roles['2027-02-10']).toBe('recover');
    expect(roles['2027-02-13']).toBe('bullpen');
    expect(roles['2027-02-14']).toBe('off');
  });
});
