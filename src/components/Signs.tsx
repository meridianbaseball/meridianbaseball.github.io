// The player's side of team signs: study cards, daily practice from memory, and a test. A coach can run the same quiz to try it.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { answered, canTest, choicesFor, current, dueSigns, linksFor, loadPractice, loadSigns, savePractice, score, shuffle, type Practice, type Sign } from '../lib/signs';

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

export function StudyCard({ s, links }: { s: Sign; links: Links }) {
  return (
    <section className="panel sign-card" aria-label={s.meaning}>
      <SignLook s={s} links={links} />
      <p className="sign-means"><span>Means</span>{s.meaning}</p>
      {s.aid && <p className="sign-aid"><span>Remember it</span>{s.aid}</p>}
    </section>
  );
}

/**
 * Practice: he answers in his head, then checks himself; missed ones come around again before he finishes.
 * Test: he picks the meaning and the app marks it. Either way the first answer is the one that counts.
 */
export function Quiz({ signs, all, links, test, onAnswer, onDone }: { signs: Sign[]; all: Sign[]; links: Links; test: boolean; onAnswer: (s: Sign, ok: boolean) => Promise<void>; onDone: () => void }) {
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

/** On Today, once there are signs to learn. */
export function SignsButton({ mine, onOpen }: { mine: MySigns; onOpen: () => void }) {
  if (!mine.signs.length) return null;
  const due = dueSigns(mine.signs, mine.rows, new Date()).length;
  return <button className="panel next-up" onClick={onOpen}><span className="hint">Signs</span><strong>{due ? `${due} to practice` : 'All caught up'}</strong></button>;
}

export function PlayerSigns({ mine, playerId, getClient, onBack }: { mine: MySigns; playerId: string; getClient: () => Promise<SupabaseClient>; onBack: () => void }) {
  const { signs, rows } = mine;
  const [run, setRun] = useState<{ list: Sign[]; test: boolean } | null>(null);
  const [links, setLinks] = useState<Links>({});
  useEffect(() => {
    let live = true;
    const go = () => { if (document.visibilityState !== 'hidden') getClient().then((sb) => linksFor(sb, signs)).then((l) => { if (live) setLinks(l); }, () => undefined); };
    go();
    const t = setInterval(go, 45 * 60_000);
    return () => { live = false; clearInterval(t); };
  }, [getClient, signs]);
  if (run) {
    return <Quiz signs={run.list} all={signs} links={links} test={run.test} onDone={() => setRun(null)} onAnswer={async (s, ok) => {
      const p = answered(s, playerId, current(s, rows), ok, run.test, new Date());
      mine.setRows((r) => [...r.filter((x) => x.sign_id !== s.id), p]);
      await savePractice(await getClient(), p);
    }} />;
  }
  const due = dueSigns(signs, rows, new Date());
  const last = score(signs, rows);
  return (
    <div>
      <button className="btn ghost" onClick={onBack}>Back to Today</button>
      <section className="panel">
        <button className="btn primary big" onClick={() => setRun({ list: due.length ? due : signs, test: false })}>{due.length ? `Practice ${due.length}` : 'Practice them all again'}</button>
        {canTest(signs) && <button className="btn big" onClick={() => setRun({ list: signs, test: true })}>Take the test</button>}
        {last.tested > 0 && <p className="hint">Your last answers: {last.right} of {last.tested} right. Your coaches see this.</p>}
        <p className="hint">Keep these inside the team. No screenshots.</p>
      </section>
      <h2>All the signs</h2>
      {signs.map((s) => <StudyCard key={s.id} s={s} links={links} />)}
    </div>
  );
}
