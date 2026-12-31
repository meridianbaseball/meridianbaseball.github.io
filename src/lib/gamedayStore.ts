// Pitch counts and lineups every coach shares on game day. One row per pitcher per game and one per lineup, so two
// coaches never overwrite each other. The phone keeps a copy and a list of unsent changes, so it works with no signal.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LabDB } from '../db';
import { fetchTeamArms, type TeamArms } from './gamedayServer';
import { GAME_REMOTE, type Count, type Lineup } from './gameday';
import { must } from './playerApp';

export type GdItem = { id: string; kind: 'count'; data: Count } | { id: string; kind: 'lineup'; data: Lineup };
const COPY = 'gameday.items';
const OUT = 'gameday.unsent';
const read = <T,>(k: string, none: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return none; } };
const countId = (c: Pick<Count, 'game' | 'who'>) => `c:${c.game}:${c.who}`;
const lineupId = (game: string) => `l:${game}`;

/** Sends what is waiting, then reads everyone's rows. A change made while sending stays on the list. */
let line: Promise<unknown> = Promise.resolve();
/** One at a time, so an older read never lands on top of a newer change. */
function exchange(sb: SupabaseClient): Promise<GdItem[]> {
  const mine = line.then(() => trade(sb));
  line = mine.catch(() => undefined);
  return mine;
}
async function trade(sb: SupabaseClient): Promise<GdItem[]> {
  const out = read<Record<string, GdItem>>(OUT, {});
  const rows = Object.values(out);
  if (rows.length) {
    const team = must(await sb.rpc('coach_team')) as string;
    must(await sb.from('gameday_items').upsert(rows.map((r) => ({ team_id: team, ...r })), { onConflict: 'team_id,id' }));
    const still = read<Record<string, GdItem>>(OUT, {});
    for (const r of rows) if (JSON.stringify(still[r.id]) === JSON.stringify(r)) delete still[r.id];
    localStorage.setItem(OUT, JSON.stringify(still));
  }
  const got = must(await sb.from('gameday_items').select('id, kind, data').order('updated_at', { ascending: false }).limit(1000)) as GdItem[];
  const waiting = read<Record<string, GdItem>>(OUT, {});
  const all = [...got.filter((r) => !waiting[r.id]), ...Object.values(waiting)];
  localStorage.setItem(COPY, JSON.stringify(all));
  return all;
}

export interface GamedayStore {
  counts: Count[];
  lineups: Lineup[];
  /** Changes on this phone that have not reached the server yet. */
  unsent: number;
  error: string;
  setCount: (c: Count) => void;
  editLineup: (game: string, fn: (now: Lineup | null) => Lineup) => void;
}

export function useGameday(getClient: () => Promise<SupabaseClient>): GamedayStore {
  const [items, setItems] = useState<GdItem[]>(() => read<GdItem[]>(COPY, []));
  const [unsent, setUnsent] = useState(() => Object.keys(read(OUT, {})).length);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const again = useRef(false);

  const go = useCallback(async () => {
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    try {
      await exchange(await getClient());
      setItems(read<GdItem[]>(COPY, []));
      setError('');
    } catch {
      setError('No connection right now. Your changes are kept on this phone and send when you have signal.');
    } finally {
      busy.current = false;
      setUnsent(Object.keys(read(OUT, {})).length);
    }
    if (again.current) { again.current = false; void go(); }
  }, [getClient]);

  useEffect(() => {
    void go();
    const tick = () => { if (document.visibilityState !== 'hidden') void go(); };
    const t = setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('online', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); window.removeEventListener('online', tick); };
  }, [go]);

  // Every change starts from the stored copy, so quick taps never undo each other.
  const put = useCallback((item: GdItem) => {
    localStorage.setItem(OUT, JSON.stringify({ ...read(OUT, {}), [item.id]: item }));
    const next = [...read<GdItem[]>(COPY, []).filter((x) => x.id !== item.id), item];
    localStorage.setItem(COPY, JSON.stringify(next));
    setItems(next);
    setUnsent(Object.keys(read(OUT, {})).length);
    void go();
  }, [go]);

  return {
    counts: items.flatMap((x) => (x.kind === 'count' ? [x.data] : [])),
    lineups: items.flatMap((x) => (x.kind === 'lineup' ? [x.data] : [])),
    unsent,
    error,
    setCount: (c) => put({ id: countId(c), kind: 'count', data: c }),
    editLineup: (game, fn) => {
      const id = lineupId(game);
      const now = read<GdItem[]>(COPY, []).find((x) => x.id === id);
      put({ id, kind: 'lineup', data: fn(now?.kind === 'lineup' ? now.data : null) });
    },
  };
}

/** Copies game counts into the pitching coach's throwing records, so a game counts on each pitcher's road without being typed twice. */
export async function gamesIntoRecords(db: LabDB, counts: readonly Count[]): Promise<void> {
  await db.transaction('rw', db.otherThrows, async () => {
    const mine = await db.otherThrows.filter((o) => !!o.remoteId?.startsWith(GAME_REMOTE)).toArray();
    const have = new Map(mine.map((o) => [o.remoteId!, o]));
    for (const c of counts) {
      const remoteId = GAME_REMOTE + countId(c);
      const row = have.get(remoteId);
      if (!c.n) { if (row) await db.otherThrows.delete(row.id!); continue; }
      if (!row) await db.otherThrows.add({ athleteId: c.who, date: c.date, kind: 'outing', count: c.n, note: 'Game', at: new Date().toISOString(), remoteId });
      else if (row.count !== c.n) await db.otherThrows.update(row.id!, { count: c.n });
      // The same game from his own phone stays as a throwing day, so its pitches are not counted twice.
      const his = await db.otherThrows.where('athleteId').equals(c.who).filter((o) => o.date === c.date && o.kind === 'outing' && !!o.remoteId && /^from his phone: game/i.test(o.note)).toArray();
      for (const o of his) await db.otherThrows.update(o.id!, { kind: 'catch' });
    }
  });
}

/** One pass for the pitching coach's phone, run with its other background saving. */
export async function syncGames(db: LabDB, sb: SupabaseClient): Promise<void> {
  const all = await exchange(sb);
  await gamesIntoRecords(db, all.flatMap((x) => (x.kind === 'count' ? [x.data] : [])));
}

/** The other coaches' view: every pitcher's records from the server, again every 30 seconds. */
export function useTeamArms(getClient: () => Promise<SupabaseClient>, today: string): { team: TeamArms | null; error: string } {
  const [team, setTeam] = useState<TeamArms | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const load = async () => {
      try { const t = await fetchTeamArms(await getClient(), today); if (live) { setTeam(t); setError(''); } } catch (e) { if (live) setError((e as Error).message); }
    };
    void load();
    const t = setInterval(() => { if (document.visibilityState !== 'hidden') void load(); }, 30000);
    return () => { live = false; clearInterval(t); };
  }, [getClient, today]);
  return { team, error };
}
