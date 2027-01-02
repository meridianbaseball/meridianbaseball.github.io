// The schedule every coach edits together. Each practice, game, day out and "can't make it" is its own row on the
// server, so two coaches changing different things never overwrite each other. Phones check for changes every few seconds.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { keepFirstGame } from '../components/FirstGame';
import { must } from './playerApp';
import { sideOf, squadTitle, type Squad, type Squads } from './squads';
import { allIds, DEFAULTS, forSharing, type Away, type BuildSettings, type SchedEvent } from './schedule';

export type ItemKind = 'event' | 'away' | 'cant' | 'settings' | 'groups';
export interface Item { id: string; kind: ItemKind; data: unknown; by_name: string }
export interface CoachName { user_id: string; name: string; is_owner: boolean }
export interface Cant { event: string; who: string }
export const OWNER_NAME = 'Coach Rouse';
const nameOf = (c: CoachName) => (c.is_owner ? OWNER_NAME : c.name);

export interface ScheduleStore {
  ready: boolean;
  error: string;
  me: string;
  coaches: string[];
  events: SchedEvent[];
  away: Away[];
  cant: Cant[];
  settings: BuildSettings;
  /** Standing hitting and pitching groups, by side and team. */
  squads: Squads;
  changedBy: (id: string) => string;
  save: (rows: Array<{ id: string; kind: ItemKind; data: unknown }>, drop?: string[]) => Promise<void>;
  reload: () => Promise<void>;
}

export function useScheduleStore(getClient: () => Promise<SupabaseClient>): ScheduleStore {
  const [items, setItems] = useState<Item[]>([]);
  const [coaches, setCoaches] = useState<CoachName[]>([]);
  const [uid, setUid] = useState('');
  const [team, setTeam] = useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const stamp = useRef('');
  const saving = useRef(0);

  const pull = useCallback(async (force = false) => {
    const sb = await getClient();
    const probe = await sb.from('schedule_items').select('updated_at', { count: 'exact' }).order('updated_at', { ascending: false }).limit(1);
    const top = (must(probe) as Array<{ updated_at: string }>)[0]?.updated_at ?? '';
    const now = `${top}|${probe.count ?? 0}`;
    if (!force && now === stamp.current) return;
    const rows = must(await sb.from('schedule_items').select('id, kind, data, by_name').limit(1000)) as Item[];
    // A save still on its way would be hidden by this copy; the save itself pulls again when it is done.
    if (saving.current) return;
    stamp.current = now;
    setItems(rows);
  }, [getClient]);

  const start = useCallback(async () => {
    try {
      const sb = await getClient();
      const { data } = await sb.auth.getSession();
      setUid(data.session?.user.id ?? '');
      setTeam(must(await sb.rpc('coach_team')) as string);
      setCoaches(must(await sb.from('coaches').select('user_id, name, is_owner').order('created_at')) as CoachName[]);
      await pull(true);
      setReady(true);
      setError('');
    } catch (e) { setError(navigator.onLine ? (e as Error).message : 'No connection. Try again when you have signal.'); }
  }, [getClient, pull]);

  useEffect(() => {
    void start();
    let busy = false;
    const go = () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      pull().then(() => setError(''), () => setError('No connection right now. What you see may be old.')).finally(() => { busy = false; });
    };
    const t = setInterval(go, 4000);
    document.addEventListener('visibilitychange', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); };
  }, [start, pull]);

  const mine = coaches.find((c) => c.user_id === uid);
  const me = mine ? nameOf(mine) : '';

  const save = useCallback(async (rows: Array<{ id: string; kind: ItemKind; data: unknown }>, drop: string[] = []) => {
    setItems((cur) => {
      const gone = new Set([...drop, ...rows.map((r) => r.id)]);
      return [...cur.filter((x) => !gone.has(x.id)), ...rows.map((r) => ({ ...r, by_name: me }))];
    });
    saving.current++;
    try {
      const sb = await getClient();
      if (drop.length) must(await sb.from('schedule_items').delete().in('id', drop));
      if (rows.length) must(await sb.from('schedule_items').upsert(rows.map((r) => ({ team_id: team, ...r, by_name: me })), { onConflict: 'team_id,id' }));
      setError('');
    } catch {
      setError('That didn\u2019t save. Check your connection and try again.');
    } finally {
      saving.current--;
      await pull(true).catch(() => undefined);
    }
  }, [getClient, me, team, pull]);

  const of = <T,>(k: ItemKind) => items.filter((x) => x.kind === k).map((x) => x.data as T);
  const events = of<SchedEvent>('event');
  const away = of<Away>('away').sort((a, b) => a.from.localeCompare(b.from));
  const settings = { ...DEFAULTS, ...of<Partial<BuildSettings>>('settings')[0] };

  const squads: Squads = Object.fromEntries(items.filter((x) => x.kind === 'groups').map((x) => [x.id.replace('groups-', ''), (x.data as { groups: Squad[] }).groups]));
  const teamGroups = Object.entries(squads).sort(([a], [b]) => a.localeCompare(b)).flatMap(([k, list]) => list.map((g, i) => ({ title: squadTitle(sideOf(k), g, i), lead: g.lead, ids: g.ids }))).filter((g) => g.ids.length);

  useEffect(() => { if (ready) keepFirstGame(events); }, [ready, items]);

  // Players' copy: whichever coach's phone sees a change sends it, so it always ends up matching.
  const shared = ready && settings.live && (events.length || teamGroups.length) ? JSON.stringify(forSharing(events, away, allIds(settings), teamGroups)) : '';
  const sent = useRef('');
  useEffect(() => {
    if (!shared || shared === sent.current) return;
    const t = setTimeout(() => {
      void getClient().then(async (sb) => {
        must(await sb.from('team_schedule').upsert({ team_id: team, data: JSON.parse(shared), updated_at: new Date().toISOString() }));
        sent.current = shared;
      }).catch(() => setError('Players do not have the latest yet. It sends again with the next change.'));
    }, 1200);
    return () => clearTimeout(t);
  }, [shared, team, getClient]);

  return { ready, error, me, coaches: coaches.map(nameOf), events, away, cant: of<Cant>('cant'), settings, squads, changedBy: (id) => items.find((x) => x.id === id)?.by_name ?? '', save, reload: start };
}

/** Takes the schedule off players' phones. */
export async function hideFromPlayers(sb: SupabaseClient, team?: string): Promise<void> {
  const id = team ?? (must(await sb.rpc('coach_team')) as string);
  must(await sb.from('team_schedule').delete().eq('team_id', id));
}
