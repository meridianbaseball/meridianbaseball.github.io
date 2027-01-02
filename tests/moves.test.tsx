import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A small stand-in for the server: two tables and the team lookup.
const srv = vi.hoisted(() => ({ rows: { team_exercises: [] as any[], exercise_videos: [] as any[] } as Record<string, any[]>, fail: false }));
vi.mock('../src/lib/playerApp', async (orig) => {
  const same = (a: any, b: any) => a.exercise_id === b.exercise_id && a.section === b.section;
  const sb = {
    rpc: async () => ({ data: 'team', error: null }),
    from: (t: string) => ({
      select: async () => (srv.fail ? { data: null, error: { message: 'down' } } : { data: srv.rows[t].map((r) => ({ ...r })), error: null }),
      upsert: async (r: any) => { const i = srv.rows[t].findIndex((x) => same(x, r)); if (i < 0) srv.rows[t].push({ created_at: String(srv.rows[t].length), ...r }); else srv.rows[t][i] = { ...srv.rows[t][i], ...r }; return { error: null }; },
      delete: () => ({ eq: async (_: string, id: string) => { srv.rows[t] = srv.rows[t].filter((x) => x.exercise_id !== id); return { error: null }; } }),
    }),
  };
  return { ...(await orig<object>()), playerAppOn: () => true, ensureCoach: async () => sb };
});
import { ExerciseVideos } from '../src/pages/ExerciseVideos';
import { SECTIONS, applyEdits, EditsContext, type Edit } from '../src/plan/moves';
import { VideoContext } from '../src/plan/videos';
import { StepList } from '../src/plan/StepList';
import { POST_GAME, StartDay } from '../src/plan/StartDay';
import { planForRole } from '../src/plan/cycle';
import { regularDay } from '../src/lib/track';
import { sorePlan, stateFromFeel } from '../src/lib/soreness';
import { waysFor, type Plan } from '../src/plan/plans';

const ids = (p: Plan) => p.blocks.flatMap((b) => b.items.map((x) => x.id));
const edit = (o: Partial<Edit>): Edit => ({ section: 'pre', exercise_id: 'x', name: null, dose: '', added: false, removed: false, ...o });
const roles = ['bullpen', 'recover', 'strength', 'prep'] as const;
const panel = (name: string) => within(screen.getByRole('region', { name }));

beforeEach(() => { srv.rows = { team_exercises: [], exercise_videos: [] }; srv.fail = false; localStorage.clear(); });
afterEach(() => cleanup());

describe('the lists', () => {
  it('hold exactly what the regular plan gives players', () => {
    const steps = [{ pct: 80, week: 4 }, { pct: 100, week: 8 }];
    const used = new Set(roles.flatMap((r) => steps.flatMap((s) => ['2027-02-10', '2027-02-20'].flatMap((d) => regularDay(planForRole('good', r), r, 'good', s as never, d).plan.blocks.flatMap((b) => b.items.flatMap((x) => [x.id, ...waysFor(x)]))))));
    const listed = SECTIONS.filter((s) => !s.id.includes('game')).flatMap((s) => s.base.map((x) => x.id));
    expect([...listed].sort()).toEqual([...used].sort());
  });
  it('pre game starts as the same list as pre throw', () => {
    const [pre, game] = ['pre', 'game'].map((id) => SECTIONS.find((s) => s.id === id)!.base.map((x) => x.id));
    expect(game.filter((x) => x !== 'startRoutine')).toEqual(pre);
  });
  it('post game starts as the same list as post throw, one light set', () => {
    const [post, after] = ['post', 'postgame'].map((id) => SECTIONS.find((s) => s.id === id)!.base.map((x) => x.id));
    expect(after).toEqual(post);
    expect(POST_GAME.items.flatMap((x) => [x.id, ...waysFor(x)])).toEqual(post);
    expect(POST_GAME.items.some((x) => /^3 x/.test(x.dose ?? ''))).toBe(false);
  });
});

describe('changes reach the day', () => {
  const day = (r: (typeof roles)[number]) => planForRole('good', r);
  it('delete and add are per section, rename is everywhere', () => {
    const edits = [edit({ exercise_id: 'karaoke', removed: true }), edit({ section: 'post', exercise_id: 'own-1', name: 'Band pull', dose: '2 x 10', added: true }), edit({ section: 'all', exercise_id: 'swoops', name: 'Scoops' }), edit({ exercise_id: 'reverseThrowBall', removed: true })];
    for (const r of roles) {
      const p = applyEdits(day(r), edits, true);
      expect(ids(p)).not.toContain('karaoke');
      expect(p.blocks.at(-1)!.items.at(-1)).toMatchObject({ id: 'own-1', name: 'Band pull', dose: '2 x 10' });
      expect(p.blocks[0].items.find((x) => x.id === 'swoops')!.name).toBe('Scoops');
      expect(p.blocks[0].items.some((x) => x.alt)).toBe(false);
      expect(p.blocks[0].note).not.toMatch(/About/);
      expect(p.blocks.map((b) => b.title)).toEqual(day(r).blocks.map((b) => b.title));
    }
    expect(day('prep').blocks[0].items[0].name).toBe('Easy jog');
  });
  it('a sore arm never gets added moves, and its throwing steps stay', () => {
    const edits = [edit({ section: 'pre', exercise_id: 'own-1', name: 'New', added: true }), edit({ section: 'post', exercise_id: 'own-2', name: 'New', added: true }), edit({ section: 'throw', exercise_id: 'easyCatch', removed: true }), edit({ section: 'post', exercise_id: 'hammerTurns', removed: true })];
    for (const f of ['tired', 'sore', 'pain'] as const) for (const r of roles) {
      const before = sorePlan(stateFromFeel(f), r)!;
      const p = applyEdits(before, edits, false);
      expect(ids(p).some((x) => x.startsWith('own-'))).toBe(false);
      expect(ids(p).includes('easyCatch')).toBe(ids(before).includes('easyCatch'));
      expect(ids(p)).not.toContain('hammerTurns');
    }
  });
  it('a section with everything deleted is not an empty step', () => {
    const all = SECTIONS.find((s) => s.id === 'post')!.base.map((x) => edit({ section: 'post', exercise_id: x.id, removed: true }));
    expect(applyEdits(day('prep'), all, true).blocks.map((b) => b.title)).toEqual(['Warm up', 'Throw']);
  });
  it('a player sees the added move with its video, or as a plain line', () => {
    const p = applyEdits(day('prep'), [edit({ exercise_id: 'own-1', name: 'With clip', added: true }), edit({ exercise_id: 'own-2', name: 'No clip', added: true })], true);
    render(<VideoContext.Provider value={{ 'own-1': 'https://youtu.be/abcdefghijk' }}><StepList blocks={p.blocks} /></VideoContext.Provider>);
    expect(screen.getByText('With clip').closest('details.ex-text')).toBeTruthy();
    expect(screen.getByText('No clip').closest('details.ex-text')).toBeNull();
  });
  it('pre game follows its own section on game day', () => {
    const game = { id: 'g', kind: 'game', date: '2027-03-25', start: '18:30', level: 'Varsity', title: 'x' } as never;
    const show = (edits: Edit[]) => render(<EditsContext.Provider value={edits}><StartDay day="2027-03-25" armOk events={[game]} /></EditsContext.Provider>);
    show([edit({ section: 'game', exercise_id: 'own-1', name: 'Wall slides', added: true }), edit({ section: 'game', exercise_id: 'karaoke', removed: true }), edit({ section: 'pre', exercise_id: 'skaters', removed: true }), edit({ section: 'game', exercise_id: 'startRoutine', removed: true }), edit({ section: 'all', exercise_id: 'pen', name: 'Mound' })]);
    expect(screen.getByText('Wall slides')).toBeTruthy();
    expect(screen.queryByText('Karaoke')).toBeNull();
    expect(screen.getByText('Side skaters')).toBeTruthy();
    expect(screen.queryByText(/Trevor Bauer/)).toBeNull();
    expect(screen.getByText('Get ready for the first hitter')).toBeTruthy();
  });
});

describe('post game', () => {
  const game = { id: 'g', kind: 'game', date: '2027-03-25', start: '18:30', level: 'Varsity', title: 'x' } as never;
  const show = (edits: Edit[], armOk = true) => render(<EditsContext.Provider value={edits}><StartDay day="2027-03-25" armOk={armOk} events={[game]} /></EditsContext.Provider>);
  it('follows its own section, not post throw', () => {
    show([edit({ section: 'postgame', exercise_id: 'own-1', name: 'Easy bike', added: true }), edit({ section: 'postgame', exercise_id: 'hammerTurns', removed: true }), edit({ section: 'post', exercise_id: 'sleeperStretch', removed: true })]);
    expect(screen.getByText('Pitched today?')).toBeTruthy();
    expect(screen.getByText('Easy bike')).toBeTruthy();
    expect(screen.queryByText('Bat turns')).toBeNull();
    expect(screen.getByText('Sleeper stretch')).toBeTruthy();
  });
  it('is not there when his arm is not at its normal', () => {
    show([], false);
    expect(screen.queryByText('Pitched today?')).toBeNull();
  });
});

describe('the coach page', () => {
  it('renames an added move in every section it is in', async () => {
    srv.rows.team_exercises = ['pre', 'game'].map((section, i) => ({ ...edit({ exercise_id: 'own-1', name: 'Wall slides', added: true }), section, dose: `${i}`, created_at: `${i}` }));
    const user = userEvent.setup();
    render(<ExerciseVideos />);
    await user.click(await screen.findByRole('heading', { name: 'Pre throw' }).then(() => panel('Pre throw').getByRole('button', { name: 'Edit Wall slides' })));
    fireEvent.change(panel('Pre throw').getByLabelText('Name'), { target: { value: 'Slides' } });
    await user.click(panel('Pre throw').getByRole('button', { name: 'Save' }));
    expect(await panel('Pre game, pitchers').findByText('Slides')).toBeTruthy();
    expect(srv.rows.team_exercises.map((r) => r.dose)).toEqual(['0', '1']);
  });
  it('has every section, with a picture of each move', async () => {
    const { container } = render(<ExerciseVideos />);
    await screen.findByRole('heading', { name: 'Pre throw' });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Pre throw', 'Throwing', 'Post throw', 'Pre game, pitchers', 'Post game, pitchers', 'Sore days']);
    expect(container.querySelectorAll('.move-still').length).toBeGreaterThan(20);
  });
  it('adds, renames, switches a video, deletes and puts back', async () => {
    const user = userEvent.setup();
    render(<ExerciseVideos />);
    await screen.findByRole('heading', { name: 'Pre game, pitchers' });
    await user.click(panel('Pre game, pitchers').getByRole('button', { name: 'Add new exercise' }));
    fireEvent.change(panel('Pre game, pitchers').getByLabelText('Name'), { target: { value: 'Wall slides' } });
    fireEvent.change(panel('Pre game, pitchers').getByLabelText('YouTube link'), { target: { value: 'https://example.com/x' } });
    await user.click(panel('Pre game, pitchers').getByRole('button', { name: 'Save' }));
    expect(await panel('Pre game, pitchers').findByText(/Paste a link from youtube/)).toBeTruthy();
    expect(srv.rows.team_exercises).toHaveLength(0);
    fireEvent.change(panel('Pre game, pitchers').getByLabelText('YouTube link'), { target: { value: 'https://youtu.be/abcdefghijk' } });
    await user.click(panel('Pre game, pitchers').getByRole('button', { name: 'Save' }));
    expect(await panel('Pre game, pitchers').findByText('Wall slides')).toBeTruthy();
    expect(panel('Pre throw').queryByText('Wall slides')).toBeNull();
    expect(srv.rows.exercise_videos[0].url).toBe('https://youtu.be/abcdefghijk');

    await user.click(panel('Pre throw').getByRole('button', { name: 'Edit Swoops' }));
    fireEvent.change(panel('Pre throw').getByLabelText('Name'), { target: { value: 'Scoops' } });
    fireEvent.change(panel('Pre throw').getByLabelText('YouTube link'), { target: { value: 'https://youtube.com/shorts/zzzzzzzzzzz' } });
    await user.click(panel('Pre throw').getByRole('button', { name: 'Save' }));
    expect(await panel('Pre throw').findByText('Scoops')).toBeTruthy();
    expect(panel('Pre game, pitchers').getByText('Scoops')).toBeTruthy();
    expect(srv.rows.exercise_videos.find((x) => x.exercise_id === 'swoops').url).toMatch(/zzz/);

    await user.click(panel('Pre throw').getByRole('button', { name: 'Delete Karaoke' }));
    await panel('Pre throw').findByRole('button', { name: 'Put back Karaoke' });
    expect(panel('Pre game, pitchers').getByRole('button', { name: 'Delete Karaoke' })).toBeTruthy();
    fireEvent.click(panel('Pre throw').getByRole('button', { name: 'Put back Karaoke' }));
    await waitFor(() => expect(panel('Pre throw').getByRole('button', { name: 'Delete Karaoke' })).toBeTruthy());
    await user.click(panel('Pre game, pitchers').getByRole('button', { name: 'Delete Wall slides' }));
    expect(await panel('Pre game, pitchers').findByRole('button', { name: 'Put back Wall slides' })).toBeTruthy();
  });
  it('will not edit a list that did not load', async () => {
    srv.fail = true;
    render(<ExerciseVideos />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add new exercise' })).toBeNull();
  });
});
