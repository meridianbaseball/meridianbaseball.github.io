// What he has checked off today, steps and single moves. One row a day, one writer, so two lists on the same screen never
// overwrite each other. A tap shows right away and saves behind it.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logs, type ArmCareLog } from './logs';

export interface TickBlock { title: string; items: ReadonlyArray<{ id: string }> }
export const moveKey = (title: string, id: string) => `${title}|${id}`;
const keysOf = (b: TickBlock) => b.items.map((x) => moveKey(b.title, x.id));
type Marks = { parts: string[]; moves: string[] };

/** The whole step: checks every move in it, or clears them all. */
export function tickStep(m: Marks, b: TickBlock): Marks {
  const keys = keysOf(b);
  const on = m.parts.includes(b.title);
  return { parts: on ? m.parts.filter((x) => x !== b.title) : [...m.parts, b.title], moves: on ? m.moves.filter((x) => !keys.includes(x)) : [...new Set([...m.moves, ...keys])] };
}
/** One move. The last one left finishes the step. */
export function tickMove(m: Marks, b: TickBlock, id: string): Marks {
  const k = moveKey(b.title, id);
  // A step checked before moves were saved counts as all of them.
  const had = m.parts.includes(b.title) ? [...new Set([...m.moves, ...keysOf(b)])] : m.moves;
  const moves = had.includes(k) ? had.filter((x) => x !== k) : [...had, k];
  const full = keysOf(b).every((x) => moves.includes(x));
  return { moves, parts: [...m.parts.filter((x) => x !== b.title), ...(full ? [b.title] : [])] };
}
export const moveOn = (m: Marks, title: string, id: string) => m.parts.includes(title) || m.moves.includes(moveKey(title, id));

/** The row to save. `main` is today's list; `extra` is a list beside it, such as post game, kept only once he has used it. */
export function rowFor(playerId: string, day: string, role: string, m: Marks, main: readonly TickBlock[], extra: readonly TickBlock[] = []): Omit<ArmCareLog, 'updated_at'> & { total: number } {
  const used = extra.filter((b) => m.parts.includes(b.title) || m.moves.some((k) => k.startsWith(`${b.title}|`)));
  const all = main.length > 0 && main.every((b) => m.parts.includes(b.title));
  return { player_id: playerId, day, role, done: all ? 'all' : m.parts.length || m.moves.length ? 'some' : 'none', parts: m.parts, total: main.length, moves: m.moves, listed: [...main, ...used].flatMap(keysOf) };
}

export interface DayLog {
  marks: Marks; error: string;
  /** Today's list as it stands, so a tap anywhere saves the right totals. */
  setMain: (role: string, blocks: readonly TickBlock[]) => void;
  step: (b: TickBlock, extra?: boolean) => void;
  move: (b: TickBlock, id: string, extra?: boolean) => void;
}

export function useDayLog(getClient: () => Promise<SupabaseClient>, playerId: string, day: string): DayLog {
  const [marks, setMarks] = useState<Marks>({ parts: [], moves: [] });
  const [error, setError] = useState('');
  const now = useRef<Marks>(marks);
  const main = useRef<{ role: string; blocks: readonly TickBlock[] }>({ role: '', blocks: [] });
  const extra = useRef(new Map<string, TickBlock>());
  const loaded = useRef<Promise<void> | null>(null);
  const saving = useRef(false);
  const dirty = useRef(false);

  const load = useCallback(() => {
    loaded.current ??= (async () => {
      const row = (await logs(await getClient()).armCare([playerId], day)).find((x) => x.day === day);
      // The first version saved only "all", with no steps named.
      const parts = row?.parts?.length ? row.parts : row?.done === 'all' ? main.current.blocks.map((b) => b.title) : [];
      now.current = { parts, moves: row?.moves ?? [] };
      setMarks(now.current);
    })().catch((e) => { loaded.current = null; throw e; });
    return loaded.current;
  }, [getClient, playerId, day]);
  useEffect(() => { loaded.current = null; now.current = { parts: [], moves: [] }; setMarks(now.current); load().catch(() => undefined); }, [load]);

  const change = useCallback(async (f: (m: Marks) => Marks) => {
    try {
      await load(); // never write over what he saved earlier
      now.current = f(now.current);
      setMarks(now.current);
      setError('');
      dirty.current = true;
      if (saving.current) return;
      saving.current = true;
      try {
        const api = logs(await getClient());
        while (dirty.current) {
          dirty.current = false;
          await api.setArmCare(rowFor(playerId, day, main.current.role, now.current, main.current.blocks, [...extra.current.values()]));
        }
      } finally { saving.current = false; }
    } catch {
      dirty.current = false;
      setError('That didn\u2019t save. Check your connection and try again.');
      // Show what is really saved.
      loaded.current = null;
      load().catch(() => undefined);
    }
  }, [getClient, playerId, day, load]);

  return {
    marks, error,
    setMain: useCallback((role, blocks) => { main.current = { role, blocks }; }, []),
    step: useCallback((b, x) => { if (x) extra.current.set(b.title, b); void change((m) => tickStep(m, b)); }, [change]),
    move: useCallback((b, id, x) => { if (x) extra.current.set(b.title, b); void change((m) => tickMove(m, b, id)); }, [change]),
  };
}
