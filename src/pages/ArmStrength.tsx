// Arm strength test (More > Arm strength): a hanging scale on a strap and a grip gauge. Coach phone only.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, displayName } from '../db';
import { navigate } from '../components/common';
import { Spark } from '../components/Spark';
import { addConcern, boiseDate, prettyDate } from '../lib/bullpen';
import { ATTEMPTS, best, blankTest, whyNoTest } from '../lib/testDay';
import {
  MOVES, MOVE_LABEL, OTHER, THEORY_MIN_CHECKINS, THEORY_MIN_EFFORT, THEORY_MIN_PITCHERS, blankArmTest, hasPull, jerky, pctOf, soreDays, theory, theoryRow, topFastball, vsUsual, weightOn,
  type Move, type PullKey, type TheoryRow,
} from '../lib/armStrength';
import { addDays } from '../plan/cycle';
import type { ArmTest, Athlete, TestDay } from '../types';

const STEPS: Record<Move, string[]> = {
  back: [
    'He faces the post. Elbow out to the side at shoulder height, bent 90 degrees, hand straight up.',
    'Padded strap snug just above the wrist bone, never fingers on the hook. Hand open and relaxed.',
    'Scale between the strap and the post, strap level, already snug and at a right angle to his forearm.',
    'He pushes the back of his hand away from the post. The elbow stays put.',
  ],
  forward: [
    'Turn him around so his back is to the post. Same arm position, same strap height.',
    'Strap level behind him and already snug, hand straight up and never pulled behind that.',
    'He pushes his palm forward, away from the post. The elbow stays put and he does not lean.',
  ],
  raise: [
    'Standing tall, elbow straight, thumb up. Arm at shoulder height, halfway between straight ahead and straight out to the side.',
    'Same wrist strap. Run it straight down to the scale, with the bottom strap held under a coach\u2019s foot, already snug.',
    'He pushes his arm up toward the ceiling without leaning or shrugging.',
  ],
  grip: [
    'Standing, elbow at his side and bent 90 degrees, wrist straight.',
    'Same handle setting for him every time.',
    'Squeeze as hard as he can.',
  ],
};

/** Side view: which way he faces and where the strap runs. */
function Setup({ move }: { move: 'back' | 'forward' | 'raise' }) {
  if (move === 'raise') return <RaiseSetup />;
  const face = move === 'back' ? 1 : -1; // toward the post on the right, or away from it
  return (
    <svg className="arm-setup" viewBox="0 0 240 130" role="img" aria-label={move === 'back' ? 'Facing the post, strap in front, hand pushes away from the post' : 'Back to the post, strap behind, hand pushes away from the post'}>
      <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M222 8V124" strokeWidth="8" />
        <path d="M10 124H232" strokeWidth="2" opacity=".4" />
        <path d="M98 56V88L88 122M98 88L110 122" />
        <g opacity=".45"><circle cx="98" cy="34" r="15" /><path d={`M${98 + face * 16} 31l${face * 7} 5l${-face * 7} 3`} strokeWidth="3" /></g>
      </g>
      <g className="arm-setup-arm" fill="none" strokeWidth="6" strokeLinecap="round">
        <path d="M98 56V16" />
      </g>
      <circle className="arm-setup-elbow" cx="98" cy="56" r="6" />
      <path d="M102 16H150M182 16H222" stroke="currentColor" strokeWidth="2" strokeDasharray="5 3" />
      <rect x="150" y="6" width="32" height="20" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <text x="166" y="20" textAnchor="middle" fontSize="10" fill="currentColor">scale</text>
      <path className="arm-setup-push" d="M84 16H48M57 8L48 16L57 24" fill="none" strokeWidth="3" strokeLinecap="round" />
      <text x="28" y="40" fontSize="11" fill="currentColor">pushes</text>
      <text x="124" y="80" fontSize="11" fill="currentColor">{move === 'back' ? 'facing the post' : 'back to the post'}</text>
    </svg>
  );
}

function RaiseSetup() {
  return (
    <svg className="arm-setup" viewBox="0 0 240 130" role="img" aria-label="Arm out at shoulder height, strap straight down to the floor, hand pushes up">
      <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 124H232" strokeWidth="2" opacity=".4" />
        <path d="M80 44V88L70 122M80 88L92 122" />
        <g opacity=".45"><circle cx="80" cy="24" r="14" /></g>
      </g>
      <g className="arm-setup-arm" fill="none" strokeWidth="6" strokeLinecap="round"><path d="M82 50H150" /></g>
      <path d="M146 54V72M146 92V122" stroke="currentColor" strokeWidth="2" strokeDasharray="5 3" />
      <rect x="130" y="72" width="32" height="20" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <text x="146" y="86" textAnchor="middle" fontSize="10" fill="currentColor">scale</text>
      <path className="arm-setup-push" d="M146 42V14M138 23L146 14L154 23" fill="none" strokeWidth="3" strokeLinecap="round" />
      <text x="162" y="26" fontSize="11" fill="currentColor">pushes up</text>
    </svg>
  );
}

function HowTo() {
  return (
    <details className="panel fold">
      <summary><span className="fold-title">How to run it</span><span className="fold-value">same way every time</span></summary>
      <div className="fold-body">
        <ul>
          <li>Before he throws, never after. Easy arm warm-up, then one practice pull at half effort.</li>
          <li>Build up smoothly for a second, then hold hard for two. A jerk makes the number jump, so do that one again.</li>
          <li>3 pulls each, about 30 seconds apart. The best one counts.</li>
          <li>For the two rotations, tape the strap height on the post for each pitcher: level with his wrist. Same person runs it.</li>
          <li>Set the scale to pounds and to hold the highest number.</li>
          <li><strong>Any pain ends the test.</strong> Tap Arm hurts. He sees the athletic trainer.</li>
        </ul>
        {MOVES.map((m) => (
          <div key={m}>
            <h3>{MOVE_LABEL[m]}</h3>
            {m !== 'grip' && <Setup move={m} />}
            <ol>{STEPS[m].map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
        ))}
      </div>
    </details>
  );
}

const num = (v: string, max: number): number | null => { const n = Number(v); return v.trim() === '' || !Number.isFinite(n) || n <= 0 || n > max ? null : n; };

export function ArmStrengthPage({ pick }: { pick?: string | null }) {
  const [date, setDate] = useState(boiseDate());
  const [open, setOpen] = useState<string | null>(pick ?? null);
  const data = useLiveQuery(async () => {
    const [athletes, armTests, tests, checkins, concerns, sessions, pitches] = await Promise.all([
      db.athletes.filter((a) => !a.archived && !a.staff).toArray(), db.armTests.toArray(), db.tests.toArray(), db.checkins.toArray(), db.concerns.toArray(), db.sessions.toArray(),
      db.pitches.filter((p) => p.mph !== null).toArray(),
    ]);
    athletes.sort((a, b) => displayName(a).localeCompare(displayName(b)));
    return { athletes, armTests, tests, checkins, concerns, sessions, pitches };
  }, []);
  const ready = !!data;
  useEffect(() => {
    if (ready && pick && !navigator.userAgent.includes('jsdom')) document.getElementById(`arm-${pick}`)?.scrollIntoView({ block: 'start' });
  }, [ready, pick]);
  if (!data) return <p className="hint">Loading.</p>;
  const { athletes, armTests, tests, checkins, concerns, sessions } = data;
  const today = new Map(armTests.filter((t) => t.date === date).map((t) => [t.athleteId, t]));
  const done = athletes.filter((a) => { const t = today.get(a.id); return t && hasPull(t); }).length;

  return (
    <div className="arm-strength">
      <header className="page-head">
        <button className="btn ghost" onClick={() => navigate('/more')}>More</button>
        <h1>Arm strength</h1>
      </header>
      <p className="hint">Every 2 to 4 weeks, before he throws. Coaches only.</p>
      <HowTo />
      <section className="panel">
        <label>Date <input type="date" value={date} max={boiseDate()} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <p className="hint">{done} of {athletes.length} tested on {prettyDate(date)}.</p>
      </section>
      <ul className="test-list">
        {athletes.map((a) => {
          const t = today.get(a.id) ?? null;
          const stop = whyNoTest(date, checkins.filter((c) => c.athleteId === a.id), concerns.filter((c) => c.athleteId === a.id));
          const threw = [date, addDays(date, -1)].find((d) => sessions.some((s) => s.athleteId === a.id && s.date === d));
          const isOpen = open === a.id;
          return (
            <li key={a.id} id={`arm-${a.id}`} className={`panel test-row ${isOpen ? 'open' : ''}`}>
              <button className="test-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : a.id)}>
                <strong>{displayName(a)}</strong>
                <span className="hint">{stop ? 'No testing today' : t && hasPull(t) ? MOVES.filter((m) => best(t[m]) !== null).map((m) => `${MOVE_LABEL[m].toLowerCase()} ${best(t[m])}`).join(', ') + ' lb' : 'Not tested yet'}</span>
              </button>
              {isOpen && (stop
                ? <p className="error arm-pad" role="alert">{stop}</p>
                : <Entry key={`${a.id}:${date}`} athlete={a} date={date} record={t} all={armTests} tests={tests} threw={threw === date ? 'He has a bullpen today. If he already threw, test another day.' : threw ? 'He threw a bullpen yesterday, so today may read low.' : ''} />)}
            </li>
          );
        })}
      </ul>
      <Staff data={data} />
    </div>
  );
}

function Entry({ athlete, date, record, all, tests, threw }: { athlete: Athlete; date: string; record: ArmTest | null; all: ArmTest[]; tests: TestDay[]; threw: string }) {
  const t = record ?? blankArmTest(athlete.id, date);
  const [hurt, setHurt] = useState(false);
  const w = weightOn(tests, athlete.id, date);

  /** Reads the stored record first so quick taps between boxes never overwrite each other. */
  async function save(make: (cur: ArmTest) => Partial<ArmTest>) {
    await db.transaction('rw', db.armTests, async () => {
      const cur = await db.armTests.get(t.id);
      const base = cur ?? blankArmTest(athlete.id, date);
      const next = { ...base, ...make(base), updatedAt: new Date().toISOString() };
      if (cur || hasPull(next) || next.note.trim()) await db.armTests.put(next);
    });
  }
  /** Body weight lives on Test day, so it is only ever entered once. */
  async function saveWeight(v: string) {
    const lb = num(v, 500);
    if (lb === null) return;
    await db.transaction('rw', db.tests, async () => {
      const cur = (await db.tests.get(`${athlete.id}:${date}`)) ?? blankTest(athlete.id, date, null);
      await db.tests.put({ ...cur, weightLb: lb, updatedAt: new Date().toISOString() });
    });
  }

  const row = (k: PullKey, move: Move, arm: string) => (
    <div className="attempts" key={k}>
      <span className="label">{MOVE_LABEL[move]} <span className="hint">(lb)</span></span>
      <div className="attempt-boxes">
        {Array.from({ length: ATTEMPTS }, (_, i) => (
          <input key={i} type="number" inputMode="decimal" step="0.1" min="0" max="300" aria-label={`${MOVE_LABEL[move]}, ${arm}, pull ${i + 1}`} defaultValue={t[k]?.[i] ?? ''}
            onBlur={(e) => { const v = num(e.target.value, 300); if (v === null) e.target.value = ''; void save((cur) => ({ [k]: (cur[k] ?? [null, null, null]).map((x, j) => (j === i ? v : x)) })); }} />
        ))}
      </div>
      <Line all={all} t={t} k={k} weight={w?.lb ?? null} />
    </div>
  );
  const ratio = pctOf(best(t.back), best(t.forward));

  return (
    <div className="test-entry">
      {threw && <p className="alert soft">{threw}</p>}
      <h3>Throwing arm{athlete.throws === 'L' ? ' (left)' : athlete.throws === 'R' ? ' (right)' : ''}</h3>
      {MOVES.map((m) => row(m, m, 'throwing arm'))}
      {ratio !== null && <p className="hint">Rotate back is {ratio}% of rotate forward.</p>}
      <details className="arm-other" open={MOVES.some((m) => best(t[OTHER[m]]) !== null) || undefined}>
        <summary>Other arm</summary>
        {MOVES.map((m) => {
          const side = pctOf(best(t[m]), best(t[OTHER[m]]));
          return <div key={m}>{row(OTHER[m], m, 'other arm')}{side !== null && <p className="hint">Throwing arm is {side}% of this arm.</p>}</div>;
        })}
      </details>
      <label>Body weight (lb)
        <input key={w ? `${w.date}:${w.lb}` : 'none'} type="number" inputMode="decimal" min="0" aria-label="Body weight, pounds" defaultValue={w?.date === date ? w.lb : ''} onBlur={(e) => void saveWeight(e.target.value)} />
      </label>
      <p className="hint">{w && w.date !== date ? `Using ${w.lb} lb from ${prettyDate(w.date)}. Enter a new one only if he weighed in today.` : w ? 'Also saved on Test day.' : 'Needed to compare him fairly with his size. Also saved on Test day.'}</p>
      <label>Note <input type="text" defaultValue={t.note} onBlur={(e) => void save(() => ({ note: e.target.value }))} /></label>
      {hurt ? (
        <div className="panel stop">
          <p><strong>Stop the test.</strong> He goes on hold, with no throwing until the school&rsquo;s return process is recorded. He sees the athletic trainer.</p>
          <div className="row">
            <button className="btn danger" onClick={() => void addConcern(db, { athleteId: athlete.id, date: boiseDate(), kind: 'pain', blocking: true, note: 'Pain during the arm strength test', sessionId: null })}>Stop &amp; report</button>
            <button className="btn ghost" onClick={() => setHurt(false)}>Cancel</button>
          </div>
        </div>
      ) : <p className="row"><button className="btn danger-text" onClick={() => setHurt(true)}>Arm hurts</button><span className="hint">Saved as you go.</span></p>}
    </div>
  );
}

function Line({ all, t, k, weight }: { all: ArmTest[]; t: ArmTest; k: PullKey; weight: number | null }) {
  const v = vsUsual(all, t, k);
  if (!v) return null;
  const bw = pctOf(v.now, weight);
  return (
    <p className="hint">
      Best <strong>{v.now} lb</strong>{bw !== null ? `, ${bw}% of body weight` : ''}.{' '}
      {v.word === 'first' ? 'First test.' : <>{v.word === 'same' ? 'About the same as' : <strong>{v.word === 'up' ? 'Up from' : 'Down from'}</strong>} his usual {v.usual} ({v.pct! > 0 ? '+' : ''}{v.pct}%, last {v.tests} test{v.tests === 1 ? '' : 's'}).</>}
      {jerky(t[k]) && ' Best is well above the next pull: check for a jerk.'}
    </p>
  );
}

type Data = { athletes: Athlete[]; armTests: ArmTest[]; tests: TestDay[] } & Pick<Parameters<typeof theoryRow>[1], 'checkins' | 'sessions' | 'pitches'>;

function Staff({ data }: { data: Data }) {
  const rows = data.athletes.flatMap((a) => {
    const mine = data.armTests.filter((t) => t.athleteId === a.id && best(t.back) !== null).sort((x, y) => x.date.localeCompare(y.date));
    const last = mine.at(-1);
    if (!last) return [];
    return [{ a, back: best(last.back)!, bw: pctOf(best(last.back), weightOn(data.tests, a.id, last.date)?.lb ?? null), fb: topFastball(a.id, data.pitches, data.sessions), sore: soreDays(data.checkins, a.id, mine[0].date) }];
  });
  if (!rows.length) return null;
  const usable = data.athletes.map((a) => theoryRow(a.id, data)).filter((r): r is TheoryRow => r !== null);
  const result = theory(usable);
  return (
    <section className="panel">
      <h2>Strength, velocity and soreness</h2>
      <table className="table arm-staff">
        <thead><tr><th>Pitcher</th><th>Rotate back</th><th>Top fastball</th><th>Sore days</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.a.id}>
              <td>{displayName(r.a)}</td>
              <td>{r.back} lb{r.bw !== null && <div className="hint">{r.bw}% of weight</div>}</td>
              <td>{r.fb ? <>{r.fb.mph}{r.fb.effort && <div className="hint">at {r.fb.effort}</div>}</> : <span className="hint">None yet</span>}</td>
              <td>{r.sore.days ? `${r.sore.sore} of ${r.sore.days}` : <span className="hint">None yet</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">In name order, not ranked. Sore days: check-ins of 4, 5 or pain since his first test.</p>
      <h3>Do stronger-for-their-speed arms get less sore?</h3>
      {result ? (
        <>
          <p>Stronger half: sore on <strong>{result.stronger.sorePct}%</strong> of check-in days ({result.stronger.pitchers} pitchers, {result.stronger.days} days). Other half: <strong>{result.other.sorePct}%</strong> ({result.other.pitchers} pitchers, {result.other.days} days).</p>
          <p className="hint">One staff is a small group, so a gap here is a clue, not proof. It says nothing about whether one pitcher is safe.</p>
        </>
      ) : (
        <p><strong>{usable.length} of {THEORY_MIN_PITCHERS}</strong> pitchers have enough to compare. Each needs a test, body weight, a fastball on radar at {THEORY_MIN_EFFORT}% effort or more, and {THEORY_MIN_CHECKINS} check-in days after his first test.</p>
      )}
    </section>
  );
}

/** On his page: his trend for the throwing arm. Coaches only. */
export function ArmStrengthHistory({ athleteId }: { athleteId: string }) {
  const [move, setMove] = useState<Move>('back');
  const data = useLiveQuery(async () => ({ all: await db.armTests.where('athleteId').equals(athleteId).toArray(), tests: await db.tests.where('athleteId').equals(athleteId).toArray() }), [athleteId]);
  if (!data) return null;
  const list = data.all.filter((t) => best(t[move]) !== null).sort((a, b) => a.date.localeCompare(b.date));
  const last = list.at(-1);
  return (
    <>
      {data.all.some(hasPull) ? (
        <>
          <div className="chips" role="group" aria-label="Measurement">
            {MOVES.map((m) => <button key={m} className={`chip ${m === move ? 'on' : ''}`} aria-pressed={m === move} onClick={() => setMove(m)}>{MOVE_LABEL[m]}</button>)}
          </div>
          {last ? <>
            <Spark key={move} x={list.map((t) => t.date)} series={[{ name: MOVE_LABEL[move], values: list.map((t) => best(t[move])) }]} notes={list.map((t) => `${best(t[move])} lb`)} unit="" label={`${MOVE_LABEL[move]}, pounds, by test date`} />
            <Line all={data.all} t={last} k={move} weight={weightOn(data.tests, athleteId, last.date)?.lb ?? null} />
          </> : <p className="hint">Not tested yet.</p>}
        </>
      ) : <p className="hint">No tests yet.</p>}
      <p className="row"><a className="btn" href={`#/arm-strength?p=${encodeURIComponent(athleteId)}`}>Enter a test</a></p>
    </>
  );
}
