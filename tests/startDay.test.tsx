import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { START_ROUTINE, StartDay } from '../src/plan/StartDay';
import type { SchedEvent } from '../src/lib/schedule';

const game = (o: Partial<SchedEvent>) => ({ id: 'g', date: '2027-03-25', start: '18:30', end: '', kind: 'game', title: 'vs Centennial', place: 'Home', level: 'Varsity', plan: '', coachNote: '', groupMin: 0, built: true, updatedAt: '', ...o }) as SchedEvent;

describe('game day start routine', () => {
  it('counts back from first pitch, and follows the game he picks', async () => {
    render(<StartDay day="2027-03-25" armOk events={[game({}), game({ id: 'j', level: 'JV', start: '16:00' })]} />);
    expect(screen.getByText('5:45 PM')).toBeTruthy();
    expect(screen.getByText('6:14 PM')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /JV/ }));
    expect(screen.getByText('3:15 PM')).toBeTruthy();
  });
  it('shows minutes when the time is not set', () => {
    render(<StartDay day="2027-03-25" armOk events={[game({ start: '' })]} />);
    expect(screen.getByText('45 min')).toBeTruthy();
  });
  it('shows no routine without a game, or when his arm is not at its normal', () => {
    const { container, rerender } = render(<StartDay day="2027-03-24" armOk events={[game({})]} />);
    expect(container.innerHTML).toBe('');
    rerender(<StartDay day="2027-03-25" armOk={false} events={[game({})]} />);
    expect(container.textContent).toMatch(/Tell your coach/);
    expect(container.querySelector('.start-steps')).toBeNull();
  });
  it('has no max-distance throws, weighted balls or pulldowns', () => {
    const ids = START_ROUTINE.flatMap((b) => b.items.map((x) => x.id));
    for (const bad of ['maxLongToss', 'pulldowns']) expect(ids).not.toContain(bad);
    expect(START_ROUTINE.map((b) => b.before)).toEqual([45, 36, 31, 28, 16, 5]);
  });
});
