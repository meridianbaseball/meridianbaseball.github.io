import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { PitchLimits } from '../src/components/PitchLimits';
import { REST, dayLimit, periodOn, type GameTeam, type Period } from '../src/lib/pitchRules';

afterEach(cleanup);

const rows = (label: string) => within(screen.getByRole('region', { name: label })).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent).join(' = '));

describe('Idaho pitch limits', () => {
  it('charts have no gaps or overlaps, and more pitches never means less rest', () => {
    for (const p of ['early', 'late'] as Period[]) for (const t of ['Varsity', 'Sub-varsity'] as GameTeam[]) {
      const up = [...REST[p][t]].reverse();
      expect(up[0].from).toBe(1);
      for (let i = 1; i < up.length; i++) {
        expect(up[i].from).toBe(up[i - 1].to + 1);
        expect(up[i].days).toBeGreaterThan(up[i - 1].days);
      }
      expect(up[up.length - 1].to).toBe(dayLimit(t, p));
    }
  });

  it('switches charts on April 2', () => {
    expect(periodOn('2027-04-01')).toBe('early');
    expect(periodOn('2027-04-02')).toBe('late');
  });

  it('shows the state sheet for both levels and both date ranges', () => {
    render(<PitchLimits start="early" />);
    expect(rows('Varsity')).toEqual(['71 to 88 = 3', '50 to 70 = 2', '29 to 49 = 1', '1 to 28 = None']);
    expect(rows('JV and freshman')).toEqual(['50 to 70 = 3', '29 to 49 = 2', '1 to 28 = None']);
    fireEvent.click(screen.getByRole('button', { name: 'Apr 2 to May 22' }));
    expect(rows('Varsity')).toEqual(['86 to 110 = 3', '61 to 85 = 2', '36 to 60 = 1', '1 to 35 = None']);
    expect(rows('JV and freshman')).toEqual(['61 to 85 = 3', '36 to 60 = 2', '26 to 35 = 1', '1 to 25 = None']);
  });

  it('opens from More', async () => {
    window.location.hash = '#/more';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Pitch limits/ }));
    expect(await screen.findByRole('heading', { name: 'Pitch limits' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '2027 Idaho pitch count rules' }).getAttribute('href')).toContain('pitch%20count%20rules%2027.pdf');
  });
});
