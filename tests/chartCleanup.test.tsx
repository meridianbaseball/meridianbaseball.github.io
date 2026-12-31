import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { db } from '../src/db';
import { clearAll } from '../src/lib/backup';
import { seedFictional } from '../src/lib/seed';

describe('charting screen: calls are explained where they are tapped', () => {
  beforeEach(async () => { localStorage.clear(); await clearAll(db); await seedFictional(db); });
  afterEach(() => { cleanup(); window.location.hash = ''; });

  it('opens the call guide the first time, then keeps it one tap away', async () => {
    window.location.hash = '#/chart?p=demo-mason-brooks';
    const first = render(<App />);
    expect(await screen.findByText(/Within 6″ of where the glove was set/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'T Target' }).textContent).toContain('within 6″');
    fireEvent.click(screen.getByText('Got it, hide this'));
    expect(screen.queryByText(/Within 6″ of where the glove was set/)).toBeNull();
    first.unmount();
    render(<App />);
    fireEvent.click(await screen.findByText(/See how to call it/));
    expect(screen.getByText(/Within 6″ of where the glove was set/)).toBeTruthy();
    for (const gone of ['Plan pitches', 'Key', 'Notes']) expect(screen.queryByRole('button', { name: gone })).toBeNull();
  });

  it('shows the same guide on a helper phone', async () => {
    window.location.hash = '#/helper';
    render(<App />);
    fireEvent.change(await screen.findByLabelText(/Player code/), { target: { value: 'ABC' } });
    fireEvent.click(screen.getByText('Start charting'));
    await waitFor(() => expect(screen.getByText('Got it, hide this')).toBeTruthy());
  });
});
