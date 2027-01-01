// The player's side of Baseball Savvy: a short practice every day, and the whole test until he passes.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { shuffle } from '../lib/signs';
import { answer, last, letter, loadAnswers, loadQuestions, loadSavvyTotals, loadSettings, needed, onTest, PER_DAY, saveSavvy, todays, type Answered, type Question, type SavvyTotals } from '../lib/savvy';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/Boise', month: 'short', day: 'numeric' });

/** An answer like "Both c and d" means nothing without the choices, so away from the question they come along. */
function Right({ q, alone }: { q: Question; alone?: boolean }) {
  const points = alone && q.answer !== null && /above|\b[a-h] and [a-h]\b/i.test(q.choices[q.answer]);
  return (
    <>
      {points && <ul className="savvy-list">{q.choices.map((c, i) => i !== q.answer && <li key={i}>{letter(i)}. {c}</li>)}</ul>}
      <p className="sign-means"><span>Answer</span>{q.answer === null ? q.written : `${letter(q.answer)}. ${q.choices[q.answer]}`}</p>
      {q.note && <p className="sign-aid"><span>Why</span>{q.note}</p>}
    </>
  );
}

/**
 * Practice: he finds out right away, and missed ones come around again before he finishes. The first answer counts.
 * Test: no answers until the end, and he can go back and change one before he turns it in.
 */
export function SavvyQuiz({ questions, test, pass, onFinish, onDone }: { questions: Question[]; test: boolean; pass: number; onFinish: (first: Record<string, boolean>) => Promise<boolean>; onDone: () => void }) {
  const [queue, setQueue] = useState(() => (test ? shuffle(questions) : questions));
  const [at, setAt] = useState(0);
  const [first, setFirst] = useState<Record<string, boolean>>({});
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [end, setEnd] = useState<'saving' | 'failed' | 'saved' | null>(null);
  const [passed, setPassed] = useState(false);
  const [sure, setSure] = useState(false);
  const q = queue[at];

  async function finish(marks: Record<string, boolean>) {
    setFirst(marks); setEnd('saving');
    try { setPassed(await onFinish(marks)); setEnd('saved'); } catch { setEnd('failed'); }
  }
  function next(ok: boolean) {
    const marks = q.id in first ? first : { ...first, [q.id]: ok };
    setFirst(marks); setPicked(null); setShown(false);
    if (!ok) { setQueue([...queue, q]); setAt(at + 1); }
    else if (at < queue.length - 1) setAt(at + 1);
    else void finish(marks);
  }

  if (end) {
    const missed = questions.filter((x) => !first[x.id]);
    const right = questions.length - missed.length;
    return (
      <div>
        <section className="panel">
          <h2>{!test ? 'Done for today' : end !== 'saved' ? 'Your test' : passed ? 'You passed' : 'Not yet'}</h2>
          <p className="big-line">{right} of {questions.length} right{test ? '' : ' the first time'}</p>
          {test && end === 'saved' && !passed && <p>It takes {needed(questions.length, pass)} to pass. Go over the ones below, practice, and take it again.</p>}
          {end === 'saving' && <p className="hint">Saving&hellip;</p>}
          {end === 'failed' && <><p className="error" role="alert">That didn&rsquo;t save. Check your connection.</p><button className="btn primary big" onClick={() => void finish(first)}>Save it again</button></>}
          <button className={`btn big ${end === 'failed' ? '' : 'primary'}`} disabled={end === 'saving'} onClick={onDone}>{end === 'failed' ? 'Leave without saving' : 'Done'}</button>
        </section>
        {missed.length > 0 && <><h2>Look at these again</h2>{missed.map((x) => <section key={x.id} className="panel sign-card"><p className="big-line">{x.q}</p><Right q={x} alone /></section>)}</>}
      </div>
    );
  }

  const pick = test ? picks[q.id] ?? null : picked;
  return (
    <div>
      <div className="row">
        <p className="hint grow">{test ? `${at + 1} of ${queue.length}` : `${queue.length - at} to go`}</p>
        {sure ? <><span>Lose this {test ? 'test' : 'practice'}?</span><button className="btn small danger" onClick={onDone}>Stop</button><button className="btn small ghost" onClick={() => setSure(false)}>Keep going</button></>
          : <button className="btn ghost" onClick={() => (at || pick !== null ? setSure(true) : onDone())}>Stop</button>}
      </div>
      <section className="panel sign-card" key={at}>
        <p className="big-line">{q.q}</p>
        {q.answer === null ? (shown ? (
          <><Right q={q} /><div className="sign-choices two-up"><button className="btn big" onClick={() => next(false)}>Missed it</button><button className="btn primary big" onClick={() => next(true)}>Got it</button></div></>
        ) : <><p className="hint">Say your answer before you look.</p><button className="btn primary big" onClick={() => setShown(true)}>Show the answer</button></>) : (
          <div className="sign-choices savvy-choices" role="group" aria-label="Choices">
            {q.choices.map((c, i) => test
              ? <button key={i} className={`btn big ${i === pick ? 'picked' : ''}`} aria-pressed={i === pick} onClick={() => setPicks({ ...picks, [q.id]: i })}><b>{letter(i)}</b><span>{c}</span></button>
              : <button key={i} className={`btn big ${pick === null ? '' : i === q.answer ? 'right' : i === pick ? 'wrong' : ''}`} disabled={pick !== null} onClick={() => setPicked(i)}><b>{letter(i)}</b><span>{c}</span></button>)}
          </div>
        )}
        {!test && pick !== null && <><p role="status"><strong>{pick === q.answer ? 'Right' : 'Not that one'}</strong></p>{(pick !== q.answer || q.note) && <Right q={q} />}<button className="btn primary big" onClick={() => next(pick === q.answer)}>Next</button></>}
        {test && (
          <div className="sign-choices two-up">
            <button className="btn big" disabled={at === 0} onClick={() => setAt(at - 1)}>Back</button>
            <button className="btn primary big" disabled={pick === null} onClick={() => (at < queue.length - 1 ? setAt(at + 1) : void finish(Object.fromEntries(questions.map((x) => [x.id, picks[x.id] === x.answer]))))}>{at < queue.length - 1 ? 'Next' : 'Turn it in'}</button>
          </div>
        )}
      </section>
    </div>
  );
}

export interface MySavvy { questions: Question[]; rows: Answered[]; totals: SavvyTotals | null; pass: number; reload: () => Promise<void> }
/** His questions, once a coach shows them. Read fresh and never stored on the phone. */
export function useMySavvy(getClient: () => Promise<SupabaseClient>, playerId: string): MySavvy {
  const [d, setD] = useState<Omit<MySavvy, 'reload'>>({ questions: [], rows: [], totals: null, pass: 100 });
  const reload = useCallback(async () => {
    try {
      const sb = await getClient();
      const [questions, rows, totals, s] = await Promise.all([loadQuestions(sb), loadAnswers(sb, playerId), loadSavvyTotals(sb, playerId), loadSettings(sb)]);
      setD({ questions: s?.shared ? questions : [], rows, totals: totals[0] ?? null, pass: s?.pass_pct ?? 100 });
    } catch { /* no signal: whatever is on the screen stays */ }
  }, [getClient, playerId]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...d, reload };
}

/** On Today, with the rest of his mental work. */
export function SavvyPanel({ mine, onOpen }: { mine: MySavvy; onOpen: (test: boolean) => void }) {
  const { questions, totals: t, pass } = mine;
  const total = questions.filter(onTest).length;
  if (!questions.length) return null;
  return (
    <section className="panel working" aria-label="Baseball Savvy">
      <h2>Mental: Baseball Savvy</h2>
      <p><strong>Today&rsquo;s practice:</strong> {t?.today ? 'done' : `${Math.min(questions.length, PER_DAY)} questions`}</p>
      {total > 0 && <p><strong>Test:</strong> {t?.passed_at ? `passed ${day(t.passed_at)}` : `not passed yet${t?.best != null ? `, best ${t.best}%` : ''}. ${needed(total, pass)} of ${total} passes.`}</p>}
      <div className="sign-choices two-up">
        <button className={`btn ${t?.today ? '' : 'primary'}`} onClick={() => onOpen(false)}>{t?.today ? 'Practice more' : 'Practice'}</button>
        {total > 0 && <button className="btn" onClick={() => onOpen(true)}>Take the test</button>}
      </div>
    </section>
  );
}

export function PlayerSavvy({ mine, test, playerId, getClient, onBack }: { mine: MySavvy; test: boolean; playerId: string; getClient: () => Promise<SupabaseClient>; onBack: () => void }) {
  // Picked once, so a reload behind the screen never swaps the questions under him.
  const [list] = useState(() => (test ? mine.questions.filter(onTest) : todays(mine.questions, mine.rows, new Date())));
  return (
    <SavvyQuiz questions={list} test={test} pass={mine.pass} onDone={onBack} onFinish={async (first) => {
      const now = new Date();
      const passed = await saveSavvy(await getClient(), playerId, test, list.map((q) => answer(q, playerId, last(q, mine.rows), first[q.id], now)), list.filter((q) => first[q.id]).length, list.length);
      void mine.reload();
      return passed;
    }} />
  );
}
