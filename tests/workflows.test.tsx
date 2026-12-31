import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll, exportAll, importAll } from '../src/lib/backup';
import { boiseDate, prettyDate } from '../src/lib/bullpen';
import { seedFictional } from '../src/lib/seed';
import { gradYearFromGrade, parseGradeAnswer } from '../src/lib/grade';
import { FIELDS } from '../src/lib/intake';

async function go(path: string) {
  await act(async () => {
    window.location.hash = path;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

beforeEach(async () => {
  await clearAll(db);
  window.location.hash = '#/roster';
});
afterEach(() => cleanup());

describe('roster', () => {
  it('shows the fictional roster and filters it', async () => {
    await seedFictional(db);
    render(<App />);
    expect(await screen.findByText('12 of 12')).toBeTruthy();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Search roster'), 'jack');
    expect(await screen.findByText('2 of 12')).toBeTruthy(); // Jack Thornton and Jackson (Jax) Reyes
    await user.clear(screen.getByLabelText('Search roster'));
    await user.click(screen.getByRole('button', { name: 'Freshman' }));
    expect(await screen.findByText('3 of 12')).toBeTruthy();
  });

  it('adds a player with a grade, with no memory aid or notice fields', async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add player' }));
    await user.type(await screen.findByLabelText('First name'), 'Riley');
    await user.type(screen.getByLabelText('Last name'), 'Stone');
    await user.selectOptions(screen.getByLabelText('Grade'), 'Junior');
    expect(screen.queryByLabelText('Memory aid')).toBeNull();
    expect(screen.queryByText(/something you notice/i)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('1 of 1')).toBeTruthy();
    expect(document.querySelector('.card-meta')!.textContent).toContain('Junior');
    const saved = (await db.athletes.toArray())[0];
    expect(saved.gradYear).toBe(gradYearFromGrade(11));
  });

  it('a coach profile lives under Coaches, out of the player count, Stats and the name trainer', async () => {
    await seedFictional(db);
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add a coach profile' }));
    expect(await screen.findByText('New coach profile')).toBeTruthy();
    await user.type(screen.getByLabelText('First name'), 'Coach');
    await user.type(screen.getByLabelText('Last name'), 'Tester');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('12 of 12')).toBeTruthy();
    const coaches = screen.getByRole('heading', { name: 'Coaches' }).closest('section')!;
    expect(within(coaches as HTMLElement).getByText('Tester')).toBeTruthy();
    const saved = (await db.athletes.toArray()).find((a) => a.lastName === 'Tester')!;
    expect(saved.staff).toBe(true);
  });

  it('asks for a confirmation before adding a second player with the same name', async () => {
    await db.athletes.add({ id: 'a1', firstName: 'Sam', lastName: 'Lee', preferredName: '', pronunciation: '', birthDate: '', gradYear: null, level: '', jersey: '', throws: '', positions: [], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '', fictional: true, archived: false, createdAt: '', updatedAt: '' });
    render(<App />);
    await go('/athlete/new');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('First name'), 'Sam');
    await user.type(screen.getByLabelText('Last name'), 'Lee');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toContain('press Save again');
    expect(await db.athletes.count()).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await db.athletes.count()).toBe(2));
  });
});

describe('memory trainer', () => {
  it('learns new athletes, scores a typed answer and schedules reviews', async () => {
    await seedFictional(db);
    render(<App />);
    await go('/train');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Learn 5 new players/ }));
    // Study screen shows the name, then the test asks for it.
    const heading = await screen.findByRole('heading', { level: 1 });
    const name = heading.textContent!;
    await user.click(screen.getByRole('button', { name: 'Test me' }));
    await user.type(await screen.findByLabelText('His name'), name.split(' ')[0]);
    await user.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Correct')).toBeTruthy();
    expect(await db.memory.count()).toBe(2);
    expect((await db.reviews.toArray())[0]).toMatchObject({ correct: true, mode: 'learn' });

    // A wrong answer that is another athlete's name is logged as a mix-up.
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const heading2 = await screen.findByRole('heading', { level: 1 });
    const other = (await db.athletes.toArray()).find((a) => !heading2.textContent!.startsWith(a.preferredName || a.firstName))!;
    await user.click(screen.getByRole('button', { name: 'Test me' }));
    await user.type(await screen.findByLabelText('His name'), `${other.firstName} ${other.lastName}`);
    await user.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Not quite')).toBeTruthy();
    expect(await db.confusions.count()).toBe(1);
  });
});

function csv(rows: Record<string, string>[]): string {
  const headers = FIELDS.map((f) => f.question);
  const esc = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h] ?? '')).join(','))].join('\n');
}
const Q = (id: string) => FIELDS.find((f) => f.id === id)!.question;

describe('backup', () => {
  it('round-trips athletes, photos and progress', async () => {
    await seedFictional(db);
    await db.reviews.add({ cardId: 'x', athleteId: 'demo-mason-brooks', direction: 'f2n', at: '2026-12-12', correct: true, responseMs: 1500, rating: 3, answeredAthleteId: null, mode: 'daily' });
    const json = await exportAll(db);
    await clearAll(db);
    expect(await db.athletes.count()).toBe(0);
    const r = await importAll(db, json);
    expect(r.athletes).toBe(12);
    const mason = await db.athletes.get('demo-mason-brooks');
    expect(mason?.photo?.type).toBe('image/svg+xml');
    expect((await mason!.photo!.text()).startsWith('<svg')).toBe(true);
    expect(await db.reviews.count()).toBe(1);
    await expect(importAll(db, '{"format":"other"}')).rejects.toThrow('not a Meridian Baseball backup');
  });
});

describe('practice bullpen', () => {
  it('charts any pitcher by name: switch, pause and resume, results on his page', async () => {
    await seedFictional(db);
    render(<App />);
    await go('/practice'); // the old address opens Chart;
    const user = userEvent.setup();

    // One setting for everyone: 12 pitches each. Check-in is optional.
    const each = await screen.findByLabelText('Most pitches per pitcher');
    await user.clear(each);
    await user.type(each, '12');
    await user.click(await screen.findByRole('button', { name: /Mason Brooks/ }));
    expect((await db.sessions.toArray())[0].ceiling).toBe(12); // the practice-wide number reaches his card
    await user.click(await screen.findByRole('button', { name: 'Skip' }));
    await user.type(await screen.findByLabelText('Radar mph for this pitch'), '74');
    await user.click(screen.getByRole('button', { name: 'T Target' }));
    expect((await screen.findByRole('status')).textContent).toContain('Saved #1');
    await user.click(screen.getByRole('button', { name: 'Z Zone' }));
    await screen.findByText(/Saved #2/);
    expect(await screen.findByRole('tab', { name: /Mason Brooks.*2 pitches/ })).toBeTruthy();

    // Call first, mph after: the box now belongs to pitch 2.
    expect(screen.getByText('mph for pitch 2 (just saved)')).toBeTruthy();
    await user.type(screen.getByLabelText('Radar mph for this pitch'), '72{Enter}');
    await waitFor(async () => expect((await db.pitches.toArray()).find((p) => p.seq === 2)?.mph).toBe(72));
    expect(await screen.findByText('mph for pitch 3, optional')).toBeTruthy();

    // Second pitcher, no check-in needed; every card takes radar.
    await user.click(screen.getByRole('button', { name: '+ Pitcher' }));
    await user.click(await screen.findByRole('button', { name: /Jack Thornton/ }));
    expect(await screen.findByText('Before he throws')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.type(screen.getByLabelText('Radar mph for this pitch'), '70');
    await user.click(screen.getByRole('button', { name: 'O Out' }));
    await screen.findByText(/Saved #1/);
    expect(await screen.findByRole('tab', { name: /Jack Thornton.*1 pitch\b/ })).toBeTruthy();

    // Back to Mason after his break: his card continues at pitch 3.
    await user.click(screen.getByRole('tab', { name: /Mason/ }));
    expect(await screen.findByText('Pitch 3')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'End bullpen at 2' }));
    await user.click(screen.getByRole('button', { name: 'Finished his pitches' }));
    // Arm feel after throwing is the required last step.
    expect(screen.getByText('Last step: his arm right after throwing')).toBeTruthy();
    await user.click(within(screen.getByRole('group', { name: 'Arm soreness, 1 none to 5 worst' })).getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Card finished · 2 pitches')).toBeTruthy();
    expect((await db.checkins.toArray()).some((c) => c.timing === 'after' && c.armScale === 2 && !!c.sessionId)).toBe(true);

    // Results are already on his page.
    await user.click(screen.getByRole('button', { name: 'His page' }));
    expect(await screen.findByText('Bullpens')).toBeTruthy();
    expect(await screen.findAllByText('73.0 avg · 74 top')).not.toHaveLength(0);
    expect(screen.getAllByText('50%').length).toBeGreaterThan(0);

    // Tapping him again later reopens the same card.
    await user.click(screen.getByRole('button', { name: 'Chart him now' }));
    expect(await screen.findByText('Pitch 3')).toBeTruthy();
    expect(await db.sessions.where('athleteId').notEqual('').filter((x) => x.source === 'live').count()).toBe(2);
  });

  it('pain at check-in turns live entry off; ending is still one button', async () => {
    await seedFictional(db);
    render(<App />);
    await go('/athlete/demo-mason-brooks');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Arm check-in' }));
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: 'Shoulder' }));
    await user.click(screen.getByRole('button', { name: 'Pain, not just soreness' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Holds and follow-ups');
    await go('/chart?p=demo-mason-brooks');
    expect(await screen.findByText('Live entry is off.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'T Target' })).toBeNull();
    expect(screen.getByRole('button', { name: 'End bullpen at 0' })).toBeTruthy();
  });

  it('one End bullpen button: arm pain still stops him and puts him on hold', async () => {
    await seedFictional(db);
    localStorage.removeItem('chart.active');
    render(<App />);
    await go('/chart');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Jack Thornton/ }));
    await user.click(await screen.findByRole('button', { name: 'T Target' }));
    expect(screen.queryByRole('button', { name: 'Stop & report' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'End bullpen at 1' }));
    await user.click(screen.getByRole('button', { name: 'Arm pain or something felt wrong' }));
    await user.click(screen.getByRole('button', { name: 'Pain' }));
    await user.click(screen.getByRole('button', { name: 'Stop & report' }));
    await waitFor(async () => expect((await db.concerns.toArray()).some((c) => c.kind === 'pain' && c.blocking)).toBe(true));
    expect(await screen.findByText(/Stopped and reported/)).toBeTruthy();

    // The hold is on the Roster, and is cleared there with who cleared him.
    await go('/roster');
    const holds = (await screen.findByText('Holds and follow-ups')).closest('section') as HTMLElement;
    await user.click(within(holds).getByRole('button', { name: 'Record return' }));
    await user.click(within(holds).getByRole('button', { name: 'Save' }));
    expect(await within(holds).findByText(/Record who cleared him/)).toBeTruthy();
    await user.type(within(holds).getByRole('textbox'), 'Athletic trainer');
    await user.click(within(holds).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByText('Holds and follow-ups')).toBeNull());
    expect((await db.concerns.toArray())[0].resolvedNote).toBe('Athletic trainer');
  });

  it('cut short ends the card with a note and no hold', async () => {
    await seedFictional(db);
    localStorage.removeItem('chart.active');
    render(<App />);
    await go('/chart');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Jack Thornton/ }));
    await user.click(within(await screen.findByRole('group', { name: 'Effort' })).getByRole('button', { name: '80%' }));
    await waitFor(async () => expect((await db.sessions.toArray())[0].setup.effort).toBe('80%'));
    expect(screen.queryByText(/Set effort/)).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Rubber: First-base side' }));
    await waitFor(async () => expect((await db.sessions.toArray())[0].setup.rubber).toBe('First-base side'));
    expect(await screen.findByText('Rubber: First-base side')).toBeTruthy();
    expect((await db.sessions.toArray())[0].setup.effort).toBe('80%'); // a quick second tap must not undo the first
    await user.click(await screen.findByRole('button', { name: 'Z Zone' }));
    await user.click(await screen.findByRole('button', { name: 'End bullpen at 1' }));
    await user.click(screen.getByRole('button', { name: 'Cut short, arm feels fine' }));
    await user.click(within(screen.getByRole('group', { name: 'Arm soreness, 1 none to 5 worst' })).getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Card finished · 1 pitches')).toBeTruthy();
    const [card] = await db.sessions.toArray();
    expect(card.note).toContain('Cut short');
    expect(await db.concerns.count()).toBe(0);
  });

  it('a bullpen left without arm feel shows up on Chart until it is recorded', async () => {
    await seedFictional(db);
    localStorage.removeItem('chart.active');
    render(<App />);
    await go('/chart');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Jack Thornton/ }));
    await user.click(await screen.findByRole('button', { name: 'Skip' }));
    await user.click(await screen.findByRole('button', { name: 'T Target' }));
    await screen.findByText(/Saved #1/);
    const box = (await screen.findByText('Still needs arm feel after throwing')).closest('section') as HTMLElement;
    expect(within(box).getByText(/1 pitches · not ended/)).toBeTruthy();
    await user.click(within(box).getByRole('button', { name: 'Record' }));
    await user.click(within(within(box).getByRole('group', { name: 'Arm soreness, 1 none to 5 worst' })).getByRole('button', { name: '2' }));
    await user.click(within(box).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByText('Still needs arm feel after throwing')).toBeNull());
    expect((await db.sessions.toArray())[0].status).toBe('finished');
  });
});

describe('pages RJ removed and what Settings keeps', () => {
  it('Practice and Throwing history are off the More list, and saved questionnaires stay on his page', async () => {
    await seedFictional(db);
    await db.intakes.add({ athleteId: 'demo-mason-brooks', matchName: '', importedAt: 'x', submittedAt: '', fields: {}, proposal: { stage: 2, hold: false, reasons: [], flags: [] }, status: 'proposed', approvedStage: null, approvedHold: false, approvedAt: null, fingerprint: 'f' });
    render(<App />);
    await go('/more');
    expect(await screen.findByText('Settings')).toBeTruthy();
    expect(screen.queryByText('Practice')).toBeNull();
    expect(screen.queryByText('Throwing history')).toBeNull();
    await go('/athlete/demo-mason-brooks/edit');
    expect(await screen.findByText('Proposed start:')).toBeTruthy();
  });

  it('a bullpen card opens from his history', async () => {
    await seedFictional(db);
    localStorage.removeItem('chart.active');
    render(<App />);
    await go('/chart?p=demo-jack-thornton');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'T Target' }));
    await screen.findByText(/Saved #1/);
    await go('/athlete/demo-jack-thornton');
    const day = prettyDate(boiseDate());
    await user.click(await screen.findByRole('button', { name: day }));
    expect(await screen.findByText(/charted live/)).toBeTruthy();
  });

  it('an empty phone offers sign in first; a saved phone has no delete-everything button', async () => {
    render(<App />);
    await go('/settings');
    expect(await screen.findByRole('button', { name: 'Sign in and bring everything back' })).toBeTruthy();
    expect(screen.queryByText('Delete everything')).toBeNull();
    localStorage.setItem('cloud.on', '1');
    await go('/roster');
    await go('/settings');
    expect(await screen.findByRole('button', { name: 'Save now' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in and bring everything back' })).toBeNull();
    localStorage.removeItem('cloud.on');
  });
});
