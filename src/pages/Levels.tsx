// One number at a time for every pitcher, beside a level. Roster order, never a ranking.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, displayName } from '../db';
import { navigate } from '../components/common';
import { LevelBar, LevelChips, LevelSource } from '../components/StandBoard';
import { NUMBERS, latestResults, standing, fromTestDay, type LevelId, type NumberId, type Results } from '../lib/levels';
import type { LiftLog } from '../lib/lifts';
import { logs } from '../lib/logs';
import { ensureCoach, playerAppOn, summarizeDay } from '../lib/playerApp';
import { isPitcher } from '../lib/positions';
import type { PitchSession } from '../types';

/** His test days and bullpens are on this phone; his lifts come from the server. */
export async function resultsFor(athleteId: string, lifts: readonly LiftLog[]): Promise<Results> {
  const [tests, sessions, pitches] = await Promise.all([
    db.tests.where('athleteId').equals(athleteId).toArray(), db.sessions.where('athleteId').equals(athleteId).toArray(), db.pitches.where('athleteId').equals(athleteId).toArray(),
  ]);
  const days = new Map<string, PitchSession[]>();
  for (const s of sessions) days.set(s.date, [...(days.get(s.date) ?? []), s]);
  const pens = [...days.values()].map((cards) => summarizeDay(cards, pitches.filter((p) => cards.some((c) => c.id === p.sessionId))));
  return latestResults(tests.map(fromTestDay), lifts, pens);
}

export function LevelsPage() {
  const [num, setNum] = useState<NumberId>('squat');
  const [level, setLevel] = useState<LevelId>('hs');
  const [lifts, setLifts] = useState<Map<string, LiftLog[]>>(new Map());
  const [error, setError] = useState('');
  useEffect(() => {
    if (!playerAppOn()) return;
    let live = true;
    void (async () => {
      try {
        const sb = await ensureCoach();
        const { data: ps, error: e } = await sb.from('players').select('id, local_id');
        if (e) throw e;
        const local = new Map((ps as Array<{ id: string; local_id: string }>).map((p) => [p.id, p.local_id]));
        const m = new Map<string, LiftLog[]>();
        for (const r of await logs(sb).lifts([...local.keys()])) { const k = local.get(r.player_id)!; m.set(k, [...(m.get(k) ?? []), r]); }
        if (live) setLifts(m);
      } catch { if (live) setError('Lifts didn\u2019t load. Check your connection.'); }
    })();
    return () => { live = false; };
  }, []);
  const list = useLiveQuery(async () => {
    const as = (await db.athletes.toArray()).filter((a) => !a.archived && !a.staff && isPitcher(a)).sort((a, b) => displayName(a).localeCompare(displayName(b)));
    return Promise.all(as.map(async (a) => ({ a, results: await resultsFor(a.id, lifts.get(a.id) ?? []) })));
  }, [lifts]);
  const def = NUMBERS.find((d) => d.id === num)!;
  const l = def.levels[level];
  return (
    <div className="stand">
      <header className="page-head"><button className="btn ghost" onClick={() => navigate('/more')}>More</button><h1>Where they stand</h1></header>
      <LevelChips level={level} onPick={setLevel} />
      <label>Number<select value={num} onChange={(e) => setNum(e.target.value as NumberId)}>{NUMBERS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
      <p>Middle <strong>{l.p50} {def.unit}</strong>, mark <strong>{l.mark} {def.unit}</strong>.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="stand-list">
        {list?.map(({ a, results }) => {
          const r = results[num];
          return (
            <li key={a.id}>
              <div className="row"><a className="grow" href={`#/athlete/${encodeURIComponent(a.id)}`}>{displayName(a)}</a>{r ? <><span className="hint">{standing(def, level, r.value).place}</span><strong>{r.value} {def.unit}</strong></> : <span className="hint">No number yet</span>}</div>
              {r && <LevelBar def={def} level={level} value={r.value} />}
            </li>
          );
        })}
      </ul>
      <p className="hint">Roster order, not a ranking. Each player sees only his own.</p>
      <LevelSource />
    </div>
  );
}
