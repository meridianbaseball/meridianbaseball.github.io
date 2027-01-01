// The coaches' side of Baseball Savvy: who has passed, who is practicing, what the team misses, and the questions themselves.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from '../lib/playerApp';
import { PASS_MARKS, daysSoFar, last, letter, loadAnswers, loadQuestions, loadSavvyTotals, loadSettings, needed, onTest, saveQuestion, saveSettings, type Answered, type Question, type QuestionDraft, type SavvySettings, type SavvyTotals } from '../lib/savvy';
import { SavvyQuiz } from './Savvy';

interface Person { id: string; first_name: string; last_name: string; staff?: boolean }
type Data = { questions: Question[]; settings: SavvySettings; rows: Answered[]; totals: SavvyTotals[]; people: Person[] };
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/Boise', month: 'short', day: 'numeric' });
const testLine = (t: SavvyTotals | undefined) => (t?.passed_at ? `Passed ${day(t.passed_at)}` : t?.tests ? `Not passed, best ${t.best}%` : 'No test yet');

export function SavvyCoach({ getClient }: { getClient: () => Promise<SupabaseClient> }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null); // a question's id, or 'new'
  const [trying, setTrying] = useState(false);
  const load = useCallback(async () => {
    try {
      const sb = await getClient();
      const [questions, settings, rows, totals, people] = await Promise.all([loadQuestions(sb), loadSettings(sb), loadAnswers(sb), loadSavvyTotals(sb), sb.from('players').select('id, first_name, last_name, staff').eq('active', true).order('first_name').then(must)]);
      setD({ questions, settings: settings ?? { shared: false, pass_pct: 90 }, rows, totals, people: people as Person[] });
      setError('');
    } catch { setError('The questions didn\u2019t load. Check your connection.'); }
  }, [getClient]);
  useEffect(() => { void load(); }, [load]);
  async function run(f: (sb: SupabaseClient) => Promise<void>) {
    setBusy(true); setError('');
    try { await f(await getClient()); await load(); setOpen(null); } catch { setError('That didn\u2019t save. Try again.'); } finally { setBusy(false); }
  }
  if (!d) return error ? <><p className="error" role="alert">{error}</p><button className="btn" onClick={() => void load()}>Try again</button></> : <p className="hint">Loading&hellip;</p>;
  const { questions, settings: s, rows, totals, people } = d;
  const tested = questions.filter(onTest);
  if (trying) return <SavvyQuiz questions={tested} test pass={s.pass_pct} onFinish={async (first) => tested.filter((q) => first[q.id]).length >= needed(tested.length, s.pass_pct)} onDone={() => setTrying(false)} />;
  const off = questions.filter((q) => !q.live);
  return (
    <div>
      {questions.length > 0 && (
        <section className="panel savvy-sees" aria-label="Who sees it">
          <p>{s.shared ? 'Every player with a login can practice this and take the test.' : 'Only coaches can see this.'}</p>
          <div className="row">
            <button className={`btn ${s.shared ? '' : 'primary'}`} disabled={busy} onClick={() => void run((sb) => saveSettings(sb, { ...s, shared: !s.shared }))}>{s.shared ? 'Hide from players' : 'Show to players'}</button>
            {tested.length > 0 && <button className="btn" onClick={() => setTrying(true)}>Try the test</button>}
          </div>
          <h2>To pass</h2>
          <div className="chips" role="group" aria-label="To pass">{PASS_MARKS.map((m) => <button key={m} type="button" className={`chip ${s.pass_pct === m ? 'on' : ''}`} aria-pressed={s.pass_pct === m} disabled={busy} onClick={() => void run((sb) => saveSettings(sb, { ...s, pass_pct: m }))}>{m}%</button>)}</div>
          <p className="hint">{needed(tested.length, s.pass_pct)} of {tested.length} right. A change only counts for tests taken after it.</p>
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {s.shared && people.length > 0 && <Results questions={questions} rows={rows} totals={totals} people={people} />}
      <h2>Questions</h2>
      {off.length > 0 && <p>Not in use: {off.map((q) => q.n).join(', ')}. Open one to finish it or turn it on.</p>}
      {open === 'new' ? <QuestionForm busy={busy} onCancel={() => setOpen(null)} onSave={(x) => run((sb) => saveQuestion(sb, null, x, Math.max(0, ...questions.map((q) => q.n)) + 1))} />
        : <button className="btn" onClick={() => setOpen('new')}>Add a question</button>}
      {questions.map((q) => open === q.id ? <QuestionForm key={q.id} question={q} busy={busy} onCancel={() => setOpen(null)} onSave={(x) => run((sb) => saveQuestion(sb, q, x, q.n))} /> : (
        <section key={q.id} className="panel" aria-label={`Question ${q.n}`}>
          <p><strong>{q.n}. {q.q}</strong></p>
          <p>{q.answer !== null ? `${letter(q.answer)}. ${q.choices[q.answer]}` : q.written || 'Needs an answer'}</p>
          {(!q.live || q.answer === null) && <p className="hint">{q.live ? 'Practice only, not on the test' : 'Not in use'}</p>}
          <button className="btn small" onClick={() => setOpen(q.id)}>Edit</button>
        </section>
      ))}
    </div>
  );
}

function Results({ questions, rows, totals, people }: { questions: Question[]; rows: Answered[]; totals: SavvyTotals[]; people: Person[] }) {
  // Coaches are on the list once they have taken the test, and never in the team's numbers.
  const list = people.map((p) => ({ p, t: totals.find((x) => x.player_id === p.id) })).filter((x) => !x.p.staff || x.t?.tests)
    .sort((a, b) => (b.t?.test_days_week ?? 0) - (a.t?.test_days_week ?? 0) || (b.t?.test_days ?? 0) - (a.t?.test_days ?? 0));
  const team = list.filter((x) => !x.p.staff);
  const ids = new Set(team.map((x) => x.p.id));
  const now = new Date();
  const mine = rows.filter((r) => ids.has(r.player_id));
  const missed = questions.filter((q) => q.live).map((q) => { const a = mine.filter((r) => r.question_id === q.id && r.v === q.v); return { q, no: a.filter((r) => !r.ok).length, all: a.length }; })
    .filter((x) => x.no).sort((a, b) => b.no - a.no || a.all - b.all).slice(0, 5);
  return (
    <section className="panel savvy-stats" aria-label="How the team is doing">
      <h2>How the team is doing</h2>
      <p className="big-line">{team.filter((x) => x.t?.passed_at).length} of {team.length} passed</p>
      <p>{team.filter((x) => x.t?.test_today).length} of {team.length} took the test today</p>
      {missed.length > 0 && <><h2>Missed most</h2><p className="hint">Each player&rsquo;s last answer. Good ones to go over at practice.</p><ul className="log-list">{missed.map((x) => <li key={x.q.id}><span>{x.q.n}. {x.q.q}</span><span className="sign-stat">{x.no} of {x.all}</span></li>)}</ul></>}
      <h2>Who took the test most</h2>
      <ol className="log-list" aria-label="Who took the test most">{list.map(({ p, t }) => <li key={p.id}><span>{p.first_name} {p.last_name}{p.staff && ' Coach'}</span><span className="sign-stat">{t?.test_days_week ?? 0} of {daysSoFar(now, !!t?.test_today)} days this week<br /><span className="hint">{testLine(t)}, {t?.test_days ?? 0} in all</span></span></li>)}</ol>
    </section>
  );
}

/** On a player's Mental tab. Nothing until he has the questions. */
export function SavvyForPlayer({ getClient, localId, playerId }: { getClient: () => Promise<SupabaseClient>; localId?: string; playerId?: string }) {
  const [d, setD] = useState<{ questions: Question[]; rows: Answered[]; t: SavvyTotals | undefined } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setD(null); setFailed(false);
    (async () => {
      const sb = await getClient();
      const id = playerId ?? (must(await sb.from('players').select('id').eq('local_id', localId!).eq('active', true).maybeSingle()) as { id: string } | null)?.id;
      if (!id) return;
      const [s, questions, rows, t] = await Promise.all([loadSettings(sb), loadQuestions(sb), loadAnswers(sb, id), loadSavvyTotals(sb, id)]);
      if (live && s?.shared) setD({ questions: questions.filter((q) => q.live), rows, t: t[0] });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [getClient, localId, playerId]);
  if (failed) return <p className="hint">His Baseball Savvy didn&rsquo;t load. Check your connection.</p>;
  if (!d?.questions.length) return null;
  const { t } = d;
  const missed = d.questions.filter((q) => last(q, d.rows)?.ok === false);
  return (
    <section className="panel" aria-label="Baseball Savvy">
      <h2>Baseball Savvy</h2>
      <p className="big-line">{testLine(t)}</p>
      <p>Took the test {t?.test_days_week ?? 0} of {daysSoFar(new Date(), !!t?.test_today)} days this week, {t?.test_days ?? 0} in all</p>
      {missed.length > 0 && <details><summary>Missed last time: {missed.length}</summary><ul>{missed.map((q) => <li key={q.id}>{q.q}</li>)}</ul></details>}
    </section>
  );
}

function QuestionForm({ question: o, busy, onSave, onCancel }: { question?: Question; busy: boolean; onSave: (d: QuestionDraft) => Promise<void>; onCancel: () => void }) {
  const [q, setQ] = useState(o?.q ?? '');
  const [choices, setChoices] = useState<string[]>(o?.choices ?? ['', '', '', '']);
  const [right, setRight] = useState<number | null>(o?.answer ?? null);
  const [written, setWritten] = useState(o?.written ?? '');
  const [note, setNote] = useState(o?.note ?? '');
  const [live, setLive] = useState(o?.live ?? true);
  const ready = choices.length ? choices.length > 1 && choices.every((c) => c.trim()) && right !== null : !!written.trim();
  const drop = (i: number) => { setChoices(choices.filter((_, j) => j !== i)); setRight(right === null || right === i ? null : right > i ? right - 1 : right); };
  return (
    <form className="panel stack" aria-label={o ? `Edit question ${o.n}` : 'New question'} onSubmit={(e) => { e.preventDefault(); void onSave({ q, choices, answer: choices.length ? right : null, written, note, live }); }}>
      <label>Question<textarea rows={3} value={q} onChange={(e) => setQ(e.target.value)} maxLength={600} required /></label>
      {choices.length > 0 && <p className="hint">Tap the letter of the right answer.</p>}
      {choices.map((c, i) => (
        <div key={i} className="row savvy-edit">
          <button type="button" className={`chip ${right === i ? 'on' : ''}`} aria-pressed={right === i} aria-label={`${letter(i)} is right`} onClick={() => setRight(i)}>{letter(i)}</button>
          <input className="grow" aria-label={`Choice ${letter(i)}`} value={c} onChange={(e) => setChoices(choices.map((x, j) => (j === i ? e.target.value : x)))} maxLength={300} />
          <button type="button" className="btn small ghost" aria-label={`Remove choice ${letter(i)}`} onClick={() => drop(i)}>Remove</button>
        </div>
      ))}
      {choices.length < 8 && <button type="button" className="btn small" onClick={() => setChoices([...choices, ''])}>Add a choice</button>}
      {!choices.length && <><label>Answer<textarea rows={3} value={written} onChange={(e) => setWritten(e.target.value)} maxLength={600} /></label><p className="hint">With no choices it is practice only: he says it, then checks himself. Add choices to put it on the test.</p></>}
      <label>Why it&rsquo;s right<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} /></label>
      <label className="savvy-use"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Use this question</label>
      <div className="row">
        <button className="btn primary" disabled={busy || !q.trim() || (live && !ready)}>{busy ? 'Saving\u2026' : 'Save'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
