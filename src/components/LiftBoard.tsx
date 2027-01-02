// His three lifts: now, next step and goal. The same cards on his phone and on the coach's page.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LIFTS, REPS, estMax, liftView, type LiftId, type LiftLog } from '../lib/lifts';
import { logs } from '../lib/logs';
import { EX } from '../plan/plans';
import { WatchVideo } from '../plan/videos';
import { MoveAnimation } from '../plan/anim/MoveAnimation';

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function LiftBoard({ getClient, playerId, bodyLb, today, you, blocked, onRows }: { getClient: () => Promise<SupabaseClient>; playerId: string; bodyLb: number | null; today: string; /** His own phone. */ you?: boolean; /** No new sets while his arm comes first. */ blocked?: boolean; /** His sets, each time they load. */ onRows?: (rows: LiftLog[]) => void }) {
  const [rows, setRows] = useState<LiftLog[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const r = await logs(await getClient()).lifts([playerId]); setRows(r); onRows?.(r); } catch { setError('Lifts didn\u2019t load. Check your connection.'); }
  }, [getClient, playerId, onRows]);
  useEffect(() => { void load(); }, [load]);
  if (error && !rows) return <p className="error" role="alert">{error}</p>;
  if (!rows) return <p className="hint">Loading&hellip;</p>;
  const act = async (f: (api: ReturnType<typeof logs>) => Promise<void>) => { await f(logs(await getClient())); await load(); };
  const your = you ? 'your' : 'his';
  return (
    <div className="lifts">
      {!bodyLb && <p className="hint">{you ? 'Your goals show in pounds after your coach weighs you on test day.' : 'Goals show in pounds once Test day has his body weight.'}</p>}
      {blocked && <p className="hint">Your arm comes first today. Add sets when you&rsquo;re back.</p>}
      {LIFTS.map((l) => {
        const v = liftView(l, rows, bodyLb);
        const sets = rows.filter((r) => r.lift === l.id && r.day === today);
        const at = (lb: number) => `${Math.min(100, (lb / (v.goalLb ?? 1)) * 100)}%`;
        return (
          <section key={l.id} className="panel lift" aria-label={l.label}>
            <h3>{l.label}</h3>
            <p className="why">{EX[l.id].why}</p>
            <dl className="lift-nums">
              <div><dt>Max now</dt><dd>{v.now !== null ? <>{v.now}<span> lb</span></> : '\u2013'}</dd></div>
              <div><dt>Next</dt><dd>{v.done ? 'Done' : v.next ? <>{v.next.lb}<span> lb</span></> : `${l.steps[0]}x`}</dd></div>
              <div><dt>Goal</dt><dd>{v.goalLb !== null ? <>{v.goalLb}<span> lb</span></> : `${v.goalX}x`}</dd></div>
            </dl>
            {v.goalLb !== null && (
              <div className="lift-bar" role="img" aria-label={`${v.now ?? 0} of ${v.goalLb} pounds`}>
                <div className="lift-fill" style={{ width: at(v.now ?? 0) }} />
                {bodyLb && l.steps.slice(0, -1).map((s) => <i key={s} style={{ left: at(s * bodyLb) }} />)}
              </div>
            )}
            <p className="hint">Goal is {v.goalX}x {your} body weight.{v.trend.length > 1 && <> {v.now! >= v.first! ? 'Up' : 'Down'} <strong>{Math.abs(v.now! - v.first!)} lb</strong> since {short(v.trend[0].day)}.</>}</p>
            {v.trend.length > 1 && <details className="lift-log"><summary>All {v.trend.length} test days</summary><ul>{[...v.trend].reverse().map((t) => <li key={t.day}>{short(t.day)}: {t.value} lb</li>)}</ul></details>}
            {sets.length > 0 && <ul className="log-list">{sets.map((s) => <li key={s.id}><span>Today: {Number(s.weight_lb)} lb x {s.reps}</span><button className="btn ghost small" onClick={() => { act((a) => a.removeLift(s.id)).catch(() => setError('That didn\u2019t save. Try again.')); }}>Remove</button></li>)}</ul>}
            {!blocked && <AddSet lift={l.id} label={l.label} onSave={(weight_lb, reps) => act((a) => a.addLift({ player_id: playerId, day: today, lift: l.id, weight_lb, reps }))} />}
            <LiftHow id={l.id} />
          </section>
        );
      })}
      {error && <p className="error" role="alert">{error}</p>}
      <p className="hint">Max now is estimated from {your} last set of 3 to 5. Never test a one-rep max.</p>
    </div>
  );
}

function AddSet({ lift, label, onSave }: { lift: LiftId; label: string; onSave: (w: number, r: number) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [w, setW] = useState('');
  const [reps, setReps] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const n = Number(w);
  if (!open) return <button className="btn" onClick={() => setOpen(true)} aria-label={`Add a set, ${label}`}>Add a set</button>;
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      if (!(n >= 20 && n <= 900)) { setError('Enter the whole weight, bar included, in pounds.'); return; }
      setBusy(true); setError('');
      try { await onSave(n, reps); setOpen(false); setW(''); } catch { setError('That didn\u2019t save. Check your connection and try again.'); } finally { setBusy(false); }
    }}>
      <label>Weight, bar included (lb)<input id={`w-${lift}`} inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} required /></label>
      <p className="label">Clean reps</p>
      <div className="chips">{REPS.map((r) => <button type="button" key={r} className={`chip ${reps === r ? 'on' : ''}`} aria-pressed={reps === r} onClick={() => setReps(r)}>{r}</button>)}</div>
      {n >= 20 && n <= 900 && <p className="hint">Estimated max: {estMax(n, reps)} lb</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>Save</button>
    </form>
  );
}

function LiftHow({ id }: { id: keyof typeof EX }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="lift-log" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>How to do it</summary>
      {open && <MoveAnimation id={id} name={EX[id].name} />}
      <p>{EX[id].how}</p><div className="explain"><WatchVideo id={id} label="See it explained on YouTube" /></div>
    </details>
  );
}
