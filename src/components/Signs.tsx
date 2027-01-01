// The player's side of team signs: study cards, daily practice from memory, and a test. A coach can run the same quiz to try it.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Working } from '../types';
import { WorkingLines } from './WorkingOn';
import { answered, canTest, choicesFor, current, daysSoFar, dueSigns, isTestDay, knownSigns, linksFor, loadBoard, loadPractice, loadSigns, savePractice, saveRound, score, shuffle, testedToday, type Board, type Practice, type Sign } from '../lib/signs';

export type Links = Record<string, string>;

/** The sign itself: video, pictures, words. Videos have no sound, so a voice on one can't give the answer away. */
export function SignLook({ s, links }: { s: Sign; links: Links }) {
  return (
    <div className="sign-look">
      {s.media.map((m) => !links[m.path] ? <p key={m.path} className="hint">Loading&hellip;</p>
        : m.kind === 'video' ? <video key={m.path} src={links[m.path]} muted playsInline autoPlay loop controls preload="metadata" aria-label="The sign" />
          : <img key={m.path} src={links[m.path]} alt="The sign" />)}
      {s.look && <p className="big-line">{s.look}</p>}
    </div>
  );
}

export function StudyCard({ s, links, known }: { s: Sign; links: Links; known?: boolean }) {
  return (
    <section className="panel sign-card" aria-label={s.meaning}>
      <SignLook s={s} links={links} />
      <p className="sign-means"><span>Means</span>{s.meaning}</p>
      {s.aid && <p className="sign-aid"><span>Remember it</span>{s.aid}</p>}
      {known && <p><strong>You know this one</strong></p>}
    </section>
  );
}

/**
 * Practice: he answers in his head, then checks himself; missed ones come around again before he finishes.
 * Test: he picks the meaning and the app marks it. Either way the first answer is the one that counts.
 */
export function Quiz({ signs, all, links, test, onAnswer, onFinish, onDone }: { signs: Sign[]; all: Sign[]; links: Links; test: boolean; onAnswer: (s: Sign, ok: boolean) => Promise<void>; onFinish?: (right: number, total: number) => Promise<void>; onDone: () => void }) {
  const [queue, setQueue] = useState(() => shuffle(signs));
  const [at, setAt] = useState(0);
  const [first, setFirst] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const s = queue[at];
  const choices = useMemo(() => (s && test ? choicesFor(s, all) : []), [s, test, all]);

  function mark(ok: boolean) {
    if (s.id in first) return;
    setFirst((f) => ({ ...f, [s.id]: ok }));
    onAnswer(s, ok).catch(() => setFailed(true));
  }
  function next(ok: boolean) {
    if (!test && !ok) setQueue((q) => [...q, s]);
    else if (at === queue.length - 1) onFinish?.(signs.filter((x) => (x.id === s.id && !(x.id in first) ? ok : first[x.id])).length, signs.length).catch(() => setFailed(true));
    setShown(false);
    setPicked(null);
    setAt(at + 1);
  }

  if (!s) {
    const right = signs.filter((x) => first[x.id]);
    const missed = signs.filter((x) => !first[x.id]);
    return (
      <div>
        <section className="panel">
          <h2>{test ? 'Your test' : 'Done'}</h2>
          <p className="big-line">{right.length} of {signs.length} right{test ? '' : ' the first time'}</p>
          {failed && <p className="error" role="alert">Some answers didn&rsquo;t save. Check your connection and go again.</p>}
          <button className="btn primary big" onClick={onDone}>Done</button>
        </section>
        {missed.length > 0 && <><h2>Look at these again</h2>{missed.map((x) => <StudyCard key={x.id} s={x} links={links} />)}</>}
      </div>
    );
  }
  const answer = (
    <>
      <p className="sign-means"><span>Means</span>{s.meaning}</p>
      {s.aid && <p className="sign-aid"><span>Remember it</span>{s.aid}</p>}
    </>
  );
  return (
    <div>
      <div className="row"><p className="hint grow">{test ? `${at + 1} of ${queue.length}` : `${queue.length - at} to go`}</p><button className="btn ghost" onClick={onDone}>Stop</button></div>
      <section className="panel sign-card" key={at}>
        <SignLook s={s} links={links} />
        {test ? (
          <>
            <div className="sign-choices" role="group" aria-label="What does it mean?">
              {choices.map((c) => <button key={c} className={`btn big ${picked === null ? '' : c === s.meaning ? 'right' : c === picked ? 'wrong' : ''}`} disabled={picked !== null} onClick={() => { setPicked(c); mark(c === s.meaning); }}>{c}</button>)}
            </div>
            {picked !== null && <><p role="status"><strong>{picked === s.meaning ? 'Right' : 'Not that one'}</strong></p>{picked !== s.meaning && answer}<button className="btn primary big" onClick={() => next(true)}>Next</button></>}
          </>
        ) : !shown ? (
          <><p className="hint">Say what it means before you look.</p><button className="btn primary big" onClick={() => setShown(true)}>Show the answer</button></>
        ) : (
          <>{answer}<div className="sign-choices two-up"><button className="btn big" onClick={() => { mark(false); next(false); }}>Missed it</button><button className="btn primary big" onClick={() => { mark(true); next(true); }}>Got it</button></div></>
        )}
      </section>
    </div>
  );
}

export interface MySigns { signs: Sign[]; rows: Practice[]; reload: () => Promise<void>; setRows: (f: (r: Practice[]) => Practice[]) => void }
/** The signs his coaches have shown him. Read fresh every time and never stored on the phone. */
export function useMySigns(getClient: () => Promise<SupabaseClient>, playerId: string): MySigns {
  const [signs, setSigns] = useState<Sign[]>([]);
  const [rows, setRows] = useState<Practice[]>([]);
  const reload = useCallback(async () => {
    try {
      const sb = await getClient();
      const [a, b] = await Promise.all([loadSigns(sb), loadPractice(sb, playerId)]);
      setSigns(a); setRows(b);
    } catch { /* no signal: whatever is on the screen stays */ }
  }, [getClient, playerId]);
  useEffect(() => { void reload(); }, [reload]);
  return { signs, rows, reload, setRows };
}

export type SignsStart = 'practice' | 'test' | 'list';
/** Mental on Today, once there are signs to learn: what his coach set there, then signs practice and the test. */
export function MentalPanel({ mine, working, onOpen }: { mine: MySigns; working?: Working | null; onOpen: (start: SignsStart) => void }) {
  if (!mine.signs.length) return null;
  const now = new Date();
  const done = testedToday(mine.signs, mine.rows, now);
  const known = knownSigns(mine.signs, mine.rows).length;
  return (
    <section className="panel working" aria-label="Mental">
      {working?.what ? <WorkingLines title="Mental" what={working.what} cue={working.cue} /> : <h2>Mental</h2>}
      {canTest(mine.signs) && <p><strong>Signs test:</strong> {done ? 'done today' : isTestDay(now) ? 'not done today' : 'Sunday off'}</p>}
      <p><strong>You know:</strong> {known} of {mine.signs.length}</p>
      <div className="sign-choices two-up">
        {canTest(mine.signs) && <button className={`btn ${!done && isTestDay(now) ? 'primary' : ''}`} onClick={() => onOpen('test')}>Take the test</button>}
        <button className="btn" onClick={() => onOpen('practice')}>Practice</button>
      </div>
      <button className="btn ghost" onClick={() => onOpen('list')}>See all the signs</button>
    </section>
  );
}

/** Everyone, most to least, by days he took the test. RJ's call: the whole list, so the team keeps each other going. */
export function TeamBoard({ getClient, tick }: { getClient: () => Promise<SupabaseClient>; tick: number }) {
  const [b, setB] = useState<Board | null>(null);
  const [week, setWeek] = useState(true);
  useEffect(() => {
    let live = true;
    getClient().then(loadBoard).then((x) => { if (live) setB(x); }, () => undefined);
    return () => { live = false; };
  }, [getClient, tick]);
  if (!b?.players) return null;
  const now = new Date();
  const list = week ? b.players : [...b.players].sort((x, y) => y.all - x.all);
  const chip = (on: boolean, label: string, go: () => void) => <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={go}>{label}</button>;
  return (
    <section className="panel" aria-label="Who took the test">
      <h2>Who took the test</h2>
      <div className="chips" role="group" aria-label="Count from">{chip(week, 'This week', () => setWeek(true))}{chip(!week, 'All time', () => setWeek(false))}</div>
      <ol className="log-list">{list.map((x, i) => <li key={i}><span>{x.me ? <strong>{x.name} (you)</strong> : x.name}{x.coach && ', coach'}</span><span>{week ? `${x.week} of ${daysSoFar(now, x.today)} days` : `${x.all} day${x.all === 1 ? '' : 's'}`}{x.today ? ', done today' : ''}</span></li>)}</ol>
      {!!b.answers && <p><strong>Team score:</strong> {Math.round((100 * (b.right ?? 0)) / b.answers)}% right</p>}
    </section>
  );
}

export function PlayerSigns({ mine, playerId, getClient, onBack, start = 'list' }: { start?: SignsStart; mine: MySigns; playerId: string; getClient: () => Promise<SupabaseClient>; onBack: () => void }) {
  const { signs, rows } = mine;
  const [run, setRun] = useState<{ list: Sign[]; test: boolean } | null>(() => {
    if (start === 'list' || !signs.length) return null;
    const due = dueSigns(signs, rows, new Date());
    return start === 'test' ? { list: signs, test: true } : { list: due.length ? due : signs, test: false };
  });
  const [links, setLinks] = useState<Links>({});
  const [saved, setSaved] = useState(0);
  useEffect(() => {
    let live = true;
    const go = () => { if (document.visibilityState !== 'hidden') getClient().then((sb) => linksFor(sb, signs)).then((l) => { if (live) setLinks(l); }, () => undefined); };
    go();
    const t = setInterval(go, 45 * 60_000);
    return () => { live = false; clearInterval(t); };
  }, [getClient, signs]);
  if (run) {
    return <Quiz signs={run.list} all={signs} links={links} test={run.test} onDone={() => setRun(null)} onFinish={async (right, total) => { await saveRound(await getClient(), playerId, run.test, right, total); setSaved((n) => n + 1); }} onAnswer={async (s, ok) => {
      const p = answered(s, playerId, current(s, rows), ok, run.test, new Date());
      mine.setRows((r) => [...r.filter((x) => x.sign_id !== s.id), p]);
      await savePractice(await getClient(), p);
    }} />;
  }
  const due = dueSigns(signs, rows, new Date());
  const last = score(signs, rows);
  const known = knownSigns(signs, rows);
  return (
    <div>
      <button className="btn ghost" onClick={onBack}>Back to Today</button>
      <section className="panel">
        <button className="btn primary big" onClick={() => setRun({ list: due.length ? due : signs, test: false })}>{due.length ? `Practice ${due.length}` : 'Practice them all again'}</button>
        {canTest(signs) && <button className="btn big" onClick={() => setRun({ list: signs, test: true })}>Take the test</button>}
        {last.tested > 0 && <p className="hint">Your last answers: {last.right} of {last.tested} right. Your coaches see this.</p>}
        <p className="hint">You know a sign once you get it right on tests on 3 different days, a week or more from first to last. A miss starts it over.</p>
        <p className="hint">Keep these inside the team. No screenshots.</p>
      </section>
      <TeamBoard getClient={getClient} tick={saved} />
      <h2>All the signs</h2>
      {signs.map((s) => <StudyCard key={s.id} s={s} links={links} known={known.includes(s)} />)}
    </div>
  );
}
