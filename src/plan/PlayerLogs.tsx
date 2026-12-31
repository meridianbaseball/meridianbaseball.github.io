// The player's own logs: arm care done today, what he threw, and his drills with his progress.
import { useCallback, useEffect, useState } from 'react';
import { client, player, type RemotePlayer, type TestSummary } from '../lib/playerApp';
import { THROW_KINDS, drillProgress, logs, shift, throwLabel, type ArmCareLog, type Drill, type DrillLog, type ThrowKind, type ThrowLog } from '../lib/logs';
import { LiftBoard } from '../components/LiftBoard';
import { boiseDay } from './PlanPage';
import { ExerciseFigure } from './figures';
import { figureForDrill } from '../lib/drillPresets';

const api = () => logs(client('player'));
const EFFORTS = [50, 60, 70, 80, 90, 100];
const num = (s: string): number | null => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Number(s));

/** Today's ticks: which parts of the plan he has done. Saved as he taps, and his coach sees them. */
export function useTicks(playerId: string, role: string, parts: string[]) {
  const day = boiseDay();
  const [care, setCare] = useState<ArmCareLog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => { setCare((await api().armCare([playerId], day)).find((x) => x.day === day) ?? null); }, [playerId, day]);
  useEffect(() => { load().catch(() => undefined); }, [load]);
  const saved = care?.parts?.length ? care.parts : care?.done === 'all' ? parts : [];
  const done = saved.filter((x) => parts.includes(x));
  async function tick(part: string) {
    const next = done.includes(part) ? done.filter((x) => x !== part) : [...done, part];
    setBusy(true);
    setError('');
    try {
      await api().setArmCare({ player_id: playerId, day, role, done: next.length >= parts.length ? 'all' : next.length ? 'some' : 'none', parts: next, total: parts.length });
      await load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return { done, tick, busy, error, total: parts.length };
}

const TRAINER_PART = 'Athletic trainer\u2019s exercises';
/** The athletic trainer's program is one thing to tick. */
export function TrainerTick({ playerId }: { playerId: string }) {
  const { done, tick, busy, error } = useTicks(playerId, 'trainer', [TRAINER_PART]);
  const on = done.length > 0;
  return (
    <>
      <button className="todo-tap" role="checkbox" aria-checked={on} disabled={busy} onClick={() => void tick(TRAINER_PART)}><span className={`todo-box ${on ? 'on' : ''}`} aria-hidden="true">{on ? '\u2713' : ''}</span> Done today</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

/** What he threw today, in a few taps. */
export function LogToday({ me }: { me: RemotePlayer }) {
  const day = boiseDay();
  const [throws, setThrows] = useState<ThrowLog[]>([]);
  const [kind, setKind] = useState<ThrowKind | null>(null);
  const [count, setCount] = useState('');
  const [minutes, setMinutes] = useState('');
  const [effort, setEffort] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setThrows((await api().throws([me.id], day)).filter((x) => x.day === day));
  }, [me.id, day]);
  useEffect(() => { load().catch(() => undefined); }, [load]);

  async function run(f: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await f(); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="panel log-today" aria-labelledby="log-h">
      <h2 id="log-h">Did you throw today?</h2>
      {throws.length > 0 && (
        <ul className="log-list">
          {throws.map((t) => (
            <li key={t.id}>
              <span>{throwLabel(t.kind)}{t.throws ? `, ${t.throws} throws` : ''}{t.minutes ? `, ${t.minutes} min` : ''}{t.effort ? `, ${t.effort}%` : ''}</span>
              <button className="btn ghost small" disabled={busy} onClick={() => run(() => api().removeThrow(t.id))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="chips">
        {THROW_KINDS.map((k) => (
          <button key={k.id} className={`chip ${kind === k.id ? 'on' : ''}`} aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? null : k.id)}>{k.label}</button>
        ))}
      </div>
      {kind && (
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api().addThrow({ player_id: me.id, day, kind, throws: num(count), minutes: num(minutes), effort, note: '' });
            setKind(null); setCount(''); setMinutes(''); setEffort(null);
          });
        }}>
          <div className="row2">
            <label>{kind === 'bullpen' || kind === 'game' ? 'Pitches' : 'Throws'}<input inputMode="numeric" pattern="[0-9]*" value={count} onChange={(e) => setCount(e.target.value)} /></label>
            <label>Minutes<input inputMode="numeric" pattern="[0-9]*" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
          </div>
          <p className="label">Effort</p>
          <div className="chips">
            {EFFORTS.map((x) => <button type="button" key={x} className={`chip ${effort === x ? 'on' : ''}`} aria-pressed={effort === x} onClick={() => setEffort(effort === x ? null : x)}>{x}%</button>)}
          </div>
          <button className="btn primary" disabled={busy}>Save {throwLabel(kind).toLowerCase()}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

/** A small line of his own values, oldest to newest. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const w = 160, h = 40, lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (w - 8) + 4},${h - 4 - ((v - lo) / span) * (h - 8)}`).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function DrillCard({ d, all, children }: { d: Drill; all: DrillLog[]; children?: React.ReactNode }) {
  const p = drillProgress(d, all);
  const unit = d.unit ? ` ${d.unit}` : '';
  return (
    <div className="panel drill">
      {figureForDrill(d.name) && <ExerciseFigure id={figureForDrill(d.name)!} size={72} />}
      <h3>{d.name}</h3>
      {d.how && <p>{d.how}</p>}
      {d.measure && <p className="hint">Record: {d.measure}{d.unit ? ` (${d.unit})` : ''}. {d.higher_better ? 'Higher is better.' : 'Lower is better.'}</p>}
      {p.values.length >= 2 ? (
        <div className="drill-progress">
          <Sparkline values={p.values.map((v) => v.value)} label={`${d.name} over ${p.values.length} entries`} />
          <p>First {p.first}{unit}, latest {p.latest}{unit}, best {p.best}{unit} <span className="hint">({p.values.length} entries)</span></p>
        </div>
      ) : p.values.length === 1 ? <p className="hint">First entry: {p.first}{unit}. Progress shows after the next one.</p>
        : <p className="hint">{p.entries ? `${p.entries} done, no number recorded yet.` : 'Nothing recorded yet.'}</p>}
      {children}
    </div>
  );
}

export function MyDrills({ me }: { me: RemotePlayer }) {
  const day = boiseDay();
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [all, setAll] = useState<DrillLog[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const [d, l] = await Promise.all([api().drills([me.id]), api().drillLogs([me.id])]);
    setDrills(d.filter((x) => x.active));
    setAll(l);
  }, [me.id]);
  useEffect(() => { load().catch((e) => setError((e as Error).message)); }, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!drills) return <p className="hint">Loading&hellip;</p>;
  return (
    <>
      <MyLifts me={me} day={day} />
      {drills.length > 0 && <section aria-label="My drills">
        <h2>My drills</h2>
        {drills.map((d) => <DrillCard key={d.id} d={d} all={all}><LogDrill d={d} me={me} day={day} today={all.filter((l) => l.drill_id === d.id && l.day === day)} onDone={load} /></DrillCard>)}
      </section>}
      <MyTests me={me} />
    </>
  );
}

const playerClient = () => Promise.resolve(client('player'));
/** Squat, hex bar and bench: where he is and where he is going. */
function MyLifts({ me, day }: { me: RemotePlayer; day: string }) {
  const [bodyLb, setBody] = useState<number | null>(null);
  const [blocked, setBlocked] = useState(!!(me.arm_hold as { open?: boolean } | null)?.open);
  useEffect(() => {
    player.tests(me.id).then((t) => setBody(t.filter((x) => x.bodyLb).at(-1)?.bodyLb ?? null)).catch(() => undefined);
    if (me.arm_permission) player.checkins(me.id, day).then((c) => { if (c.filter((x) => x.day === day).at(-1)?.flag) setBlocked(true); }).catch(() => undefined);
  }, [me.id, me.arm_permission, day]);
  return (
    <section aria-label="My lifts">
      <h2>My lifts</h2>
      <LiftBoard getClient={playerClient} playerId={me.id} bodyLb={bodyLb} today={day} you blocked={blocked} />
    </section>
  );
}

const TEST_ROWS: Array<[keyof Omit<TestSummary, 'day' | 'ballLb' | 'bodyLb'>, string, string, boolean]> = [
  ['jumpIn', 'Broad jump', 'in', false],
  ['mbThrowSide', 'Med ball, throwing side', 'mph', true],
  ['mbGloveSide', 'Med ball, glove side', 'mph', true],
  ['strideMph', 'Stride push throw', 'mph', true],
];

/** His own test day results: latest best and change since his last test. Med ball numbers compare only with the same ball. */
export function MyTests({ me }: { me: RemotePlayer }) {
  const [tests, setTests] = useState<TestSummary[] | null>(null);
  useEffect(() => { player.tests(me.id).then(setTests).catch(() => setTests([])); }, [me.id]);
  if (!tests) return null;
  // A day with only his weight on it has nothing to show him.
  const shownTests = tests.filter((t) => TEST_ROWS.some(([k]) => t[k] !== null));
  if (!shownTests.length) return null;
  const latest = shownTests[shownTests.length - 1];
  return (
    <section aria-label="My tests">
      <h2>My tests</h2>
      <p className="hint">Test day, {latest.day}. Compared only with your own last test.</p>
      {TEST_ROWS.map(([k, label, unit, ball]) => {
        const mine = tests.filter((t) => t[k] !== null && (!ball || t.ballLb === latest.ballLb));
        const now = latest[k];
        if (now === null) return null;
        const before = mine.length >= 2 ? mine[mine.length - 2][k]! : null;
        const diff = before === null ? null : Math.round((now - before) * 10) / 10;
        return (
          <div key={k} className="panel drill">
            <h3>{label}</h3>
            <p><strong>{now} {unit}</strong>{diff !== null && <> <span className={`delta ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}`}>{diff > 0 ? '+' : ''}{diff} {unit}</span> since last test</>}{ball && latest.ballLb ? <span className="hint"> ({latest.ballLb} lb ball)</span> : null}</p>
            <Sparkline values={mine.map((t) => t[k]!)} label={`${label} over ${mine.length} tests`} />
          </div>
        );
      })}
    </section>
  );
}

function LogDrill({ d, me, day, today, onDone }: { d: Drill; me: RemotePlayer; day: string; today: DrillLog[]; onDone: () => Promise<void> }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="row2 log-drill" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await api().logDrill({ drill_id: d.id, player_id: me.id, day, value: num(value), note: '' });
        setValue('');
        await onDone();
      } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
    }}>
      {d.measure ? <label>Today{d.unit ? ` (${d.unit})` : ''}<input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} required /></label> : null}
      <button className="btn primary" disabled={busy}>{d.measure ? 'Save' : 'Done today'}</button>
      {today.length > 0 && <p className="hint">Done today{today.some((t) => t.value !== null) ? `: ${today.map((t) => t.value).filter((v) => v !== null).join(', ')}` : ''}.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

export const since = (n: number) => shift(boiseDay(), -n);
