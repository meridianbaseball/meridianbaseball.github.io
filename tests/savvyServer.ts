// Just enough of the server for the Baseball Savvy screens. Made-up questions only: the code is public.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BoardRow, Question } from '../src/lib/savvy';

export const mkQ = (n: number, more: Partial<Question> = {}): Question => ({ id: `q${n}`, n, q: `Question ${n}?`, choices: ['Yes', 'No', 'Both'], answer: 1, written: '', note: '', live: true, v: 1, ...more });

export function savvyServer(questions: Question[], shared = true) {
  const t: Record<string, Array<Record<string, unknown>>> = {
    savvy_questions: questions as never, savvy_settings: [{ team_id: 'team', shared, pass_pct: 90 }], savvy_practice: [], savvy_rounds: [], savvy_totals: [], team_signs: [], sign_practice: [], sign_round_totals: [], sign_rounds: [],
    players: [{ id: 'p1', local_id: 'l1', first_name: 'Avery', last_name: 'Stone', staff: false, active: true }, { id: 'p2', local_id: 'l2', first_name: 'Riley', last_name: 'Vale', staff: false, active: true }],
  };
  const fail = { insert: false };
  const KEY: Record<string, string[]> = { savvy_practice: ['player_id', 'question_id'], savvy_settings: ['team_id'] };
  const from = (name: string) => {
    const f: Array<(r: Record<string, unknown>) => boolean> = [];
    let op: () => unknown = () => t[name].filter((r) => f.every((x) => x(r)));
    const then = (g: (x: unknown[]) => unknown) => { const all = op; op = () => g(all() as unknown[]); return q; };
    const q: Record<string, unknown> = {
      select: () => q, order: () => q,
      range: (a: number, b: number) => then((x) => x.slice(a, b + 1)),
      maybeSingle: () => then((x) => x[0] ?? null), single: () => then((x) => x[0]),
      eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return q; },
      insert: (v: Record<string, unknown>) => { op = () => {
        if (fail.insert) throw new Error('no');
        const need = t.savvy_questions.filter((x) => x.live && x.answer !== null).length;
        const row = { id: `n${t[name].length}`, v: 1, ...v, ...(name === 'savvy_rounds' ? { passed: !!v.test && (v.total as number) >= need && (v.correct as number) * 100 >= (t.savvy_settings[0].pass_pct as number) * (v.total as number) } : {}) };
        t[name].push(row); return [row];
      }; return q; },
      update: (v: object) => { op = () => { t[name].filter((r) => f.every((x) => x(r))).forEach((r) => Object.assign(r, v)); }; return q; },
      upsert: (v: Record<string, unknown> | Array<Record<string, unknown>>) => { op = () => { for (const row of [v].flat()) t[name] = [...t[name].filter((r) => !KEY[name].every((k) => r[k] === row[k])), row as Record<string, unknown>]; }; return q; },
      then: (ok: (x: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => { try { return { data: structuredClone(op() ?? null), error: null }; } catch (e) { return { data: null, error: e }; } }).then(ok, no),
    };
    return q;
  };
  const board = { rows: [] as BoardRow[] };
  const sb = { from, rpc: async (f: string) => ({ data: f === 'savvy_board' ? board.rows : f === 'sign_board' ? null : 'team', error: null }) } as unknown as SupabaseClient;
  return { t, fail, board, get: async () => sb };
}
