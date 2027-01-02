import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { addMark, degrees, deleteMark, starter, type Mark } from '../src/lib/marks';

describe('marks', () => {
  it('measures the angle at the corner, whichever way it was drawn', () => {
    expect(degrees([[0, 10], [0, 0], [10, 0]])).toBe(90);
    expect(degrees([[10, 0], [0, 0], [0, 10]])).toBe(90);
    expect(degrees([[-10, 0], [0, 0], [10, 0]])).toBe(180);
    expect(degrees([[-10, 1], [0, 0], [-10, -1]])).toBe(11); // across the back, where plain subtraction says 349
    expect(degrees(starter('angle', 1080, 1920).pts)).toBe(90);
  });
  it('keeps what another coach marked in the meantime, in clip order', async () => {
    const m = (id: string, t: number): Mark => ({ id, t, shapes: [], say: id, at: '' });
    const row = { marks: [m('theirs', 1)] };
    const sb = { from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
      update: (v: typeof row) => ({ eq: async () => { row.marks = v.marks; return { data: null, error: null }; } }),
    }) } as unknown as SupabaseClient;
    await addMark(sb, 'c', m('mine', 0.5));
    expect(row.marks.map((x) => x.id)).toEqual(['mine', 'theirs']);
    await deleteMark(sb, 'c', 'theirs');
    expect(row.marks.map((x) => x.id)).toEqual(['mine']);
    row.marks = Array.from({ length: 12 }, (_, i) => m(`${i}`, i));
    await expect(addMark(sb, 'c', m('x', 1))).rejects.toThrow(/12 marks/);
  });
});
