import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A small stand-in server both coaches' phones talk to.
type Row = Record<string, unknown> & { id: string };
const server = vi.hoisted(() => ({ items: [] as Array<Record<string, unknown>>, shared: null as null | { data: unknown }, clock: 0, uid: 'u1', calls: [] as unknown[] }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: server.uid }, access_token: 't' } } }) },
    rpc: async () => ({ data: 'team-1', error: null }),
    from: (table: string) => {
      if (table === 'coaches') return { select: () => ({ order: async () => ({ data: [{ user_id: 'u1', name: 'Pitching coach', is_owner: true }, { user_id: 'u2', name: 'Coach Two', is_owner: false }], error: null }) }) };
      if (table === 'team_schedule') return {
        upsert: async (v: { data: unknown }) => { server.shared = JSON.parse(JSON.stringify(v)); return { data: null, error: null }; },
        delete: () => ({ eq: async () => { server.shared = null; return { data: null, error: null }; } }),
      };
      return {
        select: () => ({
          order: () => ({ limit: async () => ({ data: [{ updated_at: String(server.clock) }], count: server.items.length, error: null }) }),
          limit: async () => ({ data: JSON.parse(JSON.stringify(server.items)), error: null }),
        }),
        upsert: async (rows: Row[]) => { server.clock++; for (const r of rows) { server.items = server.items.filter((x) => x.id !== r.id); server.items.push(JSON.parse(JSON.stringify(r))); } return { data: null, error: null }; },
        delete: () => ({ in: async (_: string, ids: string[]) => { server.clock++; server.items = server.items.filter((x) => !ids.includes(x.id as string)); return { data: null, error: null }; } }),
      };
    },
  }),
}));

import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { SchedulePage } from '../src/pages/Schedule';
import { TeamSchedule, NextUp } from '../src/components/ScheduleList';
import {
  DEFAULTS, GAMES, buildChanges, buildSchedule, checks, forSharing, giveTurns, isOut, turnCount, practiceDaysBefore, weekday, type Away, type SchedEvent, type SharedSchedule,
} from '../src/lib/schedule';
import { coachInvite, readInvite } from '../src/lib/coachInvite';
import { schedule } from '../src/plan/cycle';
import { throwingDates } from '../src/plan/PlanPage';

const S = { ...DEFAULTS, wedStart1: '15:30', wedStart2: '17:00', weekdayStart: '15:30' };
const away = (from: string, to: string, freeBefore = ''): Away => ({ id: from, who: 'Coach Rouse', from, to, freeBefore });

beforeEach(async () => { localStorage.clear(); server.shared = null; server.items = []; server.uid = 'u1'; await clearAll(db); });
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
  it('gives two-player turns after open throwing, never at the same time', () => {
    const turns = built.filter((e) => e.kind === 'lesson');
    expect(turns).toHaveLength(16 * 3);
    expect(turns.every((e) => e.date < '2027-02-26' && e.title && e.plan)).toBe(true);
    expect(checks(built, []).some((c) => /overlap/.test(c.text))).toBe(false);
    expect(turns.filter((e) => e.date === '2027-01-06').map((e) => e.start)).toEqual(['18:30', '18:50', '19:10']);
    const l = turns[0];
    expect(checks([...built, { ...l, id: 'x' }], []).some((c) => /overlap/.test(c.text))).toBe(true);
  });
  it('deals turns evenly, keeps names a coach picked, and never the same pitcher twice in a day', () => {
    const names = Array.from({ length: 17 }, (_, i) => `P${i}`);
    const mine = built.map((e) => (e.id === 't-2027-01-06-2' ? { ...e, players: ['P3', 'P9'] } : e));
    const dealt = new Map(giveTurns(mine, names, '2026-12-29').map((e) => [e.id, e]));
    const all = mine.map((e) => dealt.get(e.id) ?? e);
    const n = [...turnCount(all, names).values()];
    expect(n.reduce((a, b) => a + b)).toBe(96);
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
    expect(all.find((e) => e.id === 't-2027-01-06-2')!.players).toEqual(['P3', 'P9']);
    for (const d of new Set(all.map((e) => e.date))) {
      const day = all.filter((e) => e.kind === 'lesson' && e.date === d).flatMap((e) => e.players!);
      expect(new Set(day).size).toBe(day.length);
    }
    expect(JSON.stringify(forSharing(all, []))).not.toMatch(/P3|lesson/);
  });
  it('moves a Wednesday to Tuesday and finishes Saturday early when he is only free mornings', () => {
    const b = buildSchedule(S, [away('2027-02-10', '2027-02-14', '09:00')]);
    expect(b.filter((e) => e.date === '2027-02-09' && e.kind === 'open')).toHaveLength(2);
    expect(b.some((e) => e.date === '2027-02-10')).toBe(false);
    const sat = b.find((e) => e.date === '2027-02-13')!;
    expect([sat.start, sat.end]).toEqual(['07:30', '09:00']);
  });
  it('works with no times filled in', () => {
    const b = buildSchedule(DEFAULTS, [away('2027-02-10', '2027-02-14', '09:00')]);
    expect(b.find((e) => e.date === '2027-02-09')!.start).toBe('');
  });
  it('building again keeps what a coach changed, and the past', () => {
    const first = buildChanges([], [], S, '2026-12-29').put;
    const mine = first.map((e) => (e.id === 'b-2027-01-06-1' ? { ...e, title: 'Mine', built: false } : e));
    const { put, drop } = buildChanges(mine, [], { ...S, satStart: '10:00' }, '2027-01-04');
    const ids = put.map((e) => e.id);
    expect(ids).not.toContain('b-2027-01-06-1');
    expect(ids).not.toContain('b-2027-01-02-1');
    expect(put.find((e) => e.id === 'b-2027-01-09-1')!.start).toBe('10:00');
    expect(drop).toEqual([]);
  });
  it('gives every practice a plan that fills its time', () => {
    for (const e of built.filter((x) => x.kind === 'open' || x.kind === 'practice')) {
      expect(e.blocks!.reduce((n, b) => n + b.min, 0)).toBe(e.kind === 'open' ? 90 : 120);
      expect(e.blocks!.every((b) => b.title && b.detail)).toBe(true);
    }
  });
});

describe('checks', () => {
  const built = buildSchedule(S, []);
  const text = (...a: Parameters<typeof checks>) => checks(...a).map((c) => c.text).join('\n');
  it('flags Sundays, long days and a missed practice day', () => {
    expect(text(built, [])).toMatch(/Exactly 10 practice days/);
    const p = built.find((e) => e.date === '2027-03-01')!;
    expect(text(built.filter((e) => e !== p), [])).toMatch(/Only 9 practice days/);
    expect(text([...built, { ...p, id: 'x', date: '2027-02-28' }], [])).toMatch(/Sunday practice: Feb 28/);
    expect(text([...built, { ...p, id: 'x', start: '18:00', end: '19:30' }], [])).toMatch(/3 hours of practice in a day: Mar 1/);
  });
  it('counts at most six practice days in a week', () => {
    const p = built.find((e) => e.date === '2027-03-01')!;
    expect(practiceDaysBefore([...built, { ...p, id: 'x', date: '2027-02-28' }], '2027-03-10')).toBe(10);
  });
  it('lists games and practices a coach misses', () => {
    expect(text(built, [away('2027-03-10', '2027-03-12')])).toMatch(/out for 2 games: Mar 10 vs Borah, Mar 11 vs Kuna/);
    expect(isOut(away('2027-02-13', '2027-02-13', '09:00'), { date: '2027-02-13', start: '07:30', end: '09:00' })).toBe(false);
    expect(isOut(away('2027-02-13', '2027-02-13', '09:00'), { date: '2027-02-13', start: '', end: '' })).toBe(true);
  });
});

describe('coaches planning together', () => {
  const stored = (id: string) => server.items.find((x) => x.id === id)?.data as SchedEvent | undefined;
  it('one coach builds, another changes it, and players get it without coach details', async () => {
    localStorage.setItem('playerApp.coachLogin', '{"username":"c","password":"p"}');
    const u = userEvent.setup();
    render(<SchedulePage />);
    await u.click(await screen.findByRole('button', { name: 'Add my days out' }));
    await u.type(screen.getByLabelText('First day out'), '2027-02-17');
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Coach Rouse out Feb 17');
    await u.click(screen.getByRole('button', { name: 'Build the schedule' }));
    await screen.findByRole('button', { name: /^Sat ?2\D/ });
    expect(stored('b-2027-02-17-1')!.date).toBe('2027-02-16'); // held the day before he is out
    await u.click(screen.getByRole('button', { name: /^Sat ?2\D/ }));
    expect(screen.getByText(/No teaching and no running drills/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Show to players' }));
    await waitFor(() => expect(server.shared).toBeTruthy(), { timeout: 3000 });
    expect(JSON.stringify(server.shared)).not.toMatch(/coachNote|groupMin|"teach"|lead/);
    cleanup();

    server.uid = 'u2';
    render(<SchedulePage />);
    await u.click(await screen.findByRole('button', { name: /^Sat ?2\D/ }));
    await u.click(screen.getByRole('button', { name: 'I can\u2019t make it' }));
    expect(document.querySelector('.who-out')!.textContent).toBe('Out: Coach Two');
    await u.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByLabelText('What').closest('form')!;
    await u.clear(within(form).getByLabelText('Part 2 minutes'));
    await u.type(within(form).getByLabelText('Part 2 minutes'), '20');
    await u.selectOptions(within(form).getByLabelText('Who runs it'), 'Coach Two');
    await u.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(stored('b-2027-01-02-1')!.blocks![1].min).toBe(20));
    expect(stored('b-2027-01-02-1')!).toMatchObject({ lead: 'Coach Two', built: false, end: '09:45' });
    await screen.findByText('Last change: Coach Two');
    await u.click(screen.getAllByRole('button', { name: 'I\u2019ll take it' })[0]);
    await waitFor(() => expect(stored('t-2027-01-02-1')!.lead).toBe('Coach Two'));
    await u.click(screen.getByText('Whose turn it is'));
    await u.type(screen.getByLabelText(/First name and last initial/), 'Avery S., Blake T., Casey R.');
    await u.click(screen.getByRole('button', { name: 'Add pitchers' }));
    await u.click(await screen.findByRole('button', { name: 'Give out turns evenly' }));
    await waitFor(() => expect(stored('t-2027-01-02-1')!.players).toEqual(['Avery S.', 'Blake T.']));
    expect(stored('t-2027-01-02-1')!.lead).toBe('Coach Two');
    // The first coach's days out and build are untouched.
    expect(server.items.filter((x) => x.kind === 'away')).toHaveLength(1);
  });
  it('makes a link that signs a coach in', () => {
    const text = coachInvite('coachsam', 'abcd-efgh-jkmn', 'https://example.org/#/schedule');
    const url = new URL(text.split('\n')[1]);
    expect(url.pathname).toBe('/staff.html');
    expect(readInvite(url.hash)).toEqual({ username: 'coachsam', password: 'abcd-efgh-jkmn' });
    expect(readInvite('#schedule')).toBeNull();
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
