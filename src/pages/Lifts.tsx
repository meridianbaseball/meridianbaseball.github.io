// Every pitcher's three lifts on one screen: now and goal. A to-do list for strength, not a ranking: names stay in roster order.
import { isPitcher } from '../lib/positions';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, displayName } from '../db';
import { navigate } from '../components/common';
import { boiseDate } from '../lib/bullpen';
import { weightOn } from '../lib/armStrength';
import { LIFTS, liftView, type LiftLog } from '../lib/lifts';
import { logs } from '../lib/logs';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function LiftsPage() {
  const data = useLiveQuery(async () => ({ list: (await db.athletes.toArray()).filter((a) => !a.archived && !a.staff && isPitcher(a)).sort((a, b) => displayName(a).localeCompare(displayName(b))), tests: await db.tests.toArray() }), []);
  const [server, setServer] = useState<{ ids: Map<string, string>; rows: LiftLog[] } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!playerAppOn()) return;
    let live = true;
    void (async () => {
      try {
        const sb = await ensureCoach();
        const { data: ps, error: e } = await sb.from('players').select('id, local_id');
        if (e) throw e;
        const ids = new Map((ps as Array<{ id: string; local_id: string }>).map((p) => [p.local_id, p.id]));
        const rows = await logs(sb).lifts([...ids.values()]);
        if (live) setServer({ ids, rows });
      } catch { if (live) setError('Lifts didn\u2019t load. Check your connection.'); }
    })();
    return () => { live = false; };
  }, []);
  const today = boiseDate();
  return (
    <div>
      <header className="page-head"><button className="btn ghost" onClick={() => navigate('/more')}>More</button><h1>Lifts</h1></header>
      <p className="hint">Now over goal, in pounds. Squat 2x, hex bar 2.5x and bench 1.5x body weight. Tap a name to add a set.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {data && (
        <table className="table lift-table">
          <thead><tr><th>Pitcher</th><th>Squat</th><th>Hex bar</th><th>Bench</th></tr></thead>
          <tbody>{data.list.map((a) => {
            const mine = server?.rows.filter((r) => r.player_id === server.ids.get(a.id)) ?? [];
            const body = weightOn(data.tests, a.id, today)?.lb ?? null;
            return <tr key={a.id}><td><a href={`#/athlete/${encodeURIComponent(a.id)}`}>{displayName(a)}</a></td>{LIFTS.map((l) => { const v = liftView(l, mine, body); return <td key={l.id}><strong>{v.now ?? '\u2013'}</strong><span className="hint"> / {v.goalLb ?? `${v.goalX}x`}</span></td>; })}</tr>;
          })}</tbody>
        </table>
      )}
      <p className="hint">Goals in pounds need his body weight from <a href="#/tests">Test day</a>.</p>
    </div>
  );
}
