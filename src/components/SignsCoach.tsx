// The coaches' side of team signs: add them, show them to players, see who knows them.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from '../lib/playerApp';
import { dataUrlToBlob } from '../lib/cloud';
import { clipInfo } from '../lib/clipInfo';
import { shrinkPhoto } from '../plan/photo';
import { MAX_BYTES, MAX_MEDIA, canTest, deleteSign, knownSigns, linksFor, loadChecks, loadPractice, loadSigns, loadTotals, saveCheck, saveSign, score, setShared, teamScore, undoCheck, type LiveCheck, type Media, type MediaKind, type Practice, type Sign, type SignDraft, type Totals } from '../lib/signs';
import { Quiz, StudyCard, type Links } from './Signs';

interface Person { id: string; first_name: string; last_name: string }
type Data = { signs: Sign[]; practice: Practice[]; totals: Totals[]; checks: LiveCheck[]; people: Person[]; links: Links };

export function SignsCoach({ getClient }: { getClient: () => Promise<SupabaseClient> }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null); // a sign's id, or 'new'
  const [sure, setSure] = useState<string | null>(null);
  const [trying, setTrying] = useState(false);
  const load = useCallback(async () => {
    try {
      const sb = await getClient();
      const [signs, practice, totals, checks, people] = await Promise.all([loadSigns(sb), loadPractice(sb), loadTotals(sb), loadChecks(sb), sb.from('players').select('id, first_name, last_name, staff').eq('active', true).order('first_name').then(must)]);
      setD({ signs, practice, totals, checks, people: (people as Array<Person & { staff?: boolean }>).filter((p) => !p.staff), links: await linksFor(sb, signs) });
      setError('');
    } catch { setError('The signs didn\u2019t load. Check your connection.'); }
  }, [getClient]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 45 * 60_000); return () => clearInterval(t); }, [load]);
  async function run(f: (sb: SupabaseClient) => Promise<void>) {
    setBusy(true); setError('');
    try { await f(await getClient()); await load(); setOpen(null); setSure(null); } catch (e) { setError((e as Error).message || 'That didn\u2019t save. Try again.'); } finally { setBusy(false); }
  }
  if (!d) return error ? <><p className="error" role="alert">{error}</p><button className="btn" onClick={() => void load()}>Try again</button></> : <p className="hint">Loading&hellip;</p>;
  if (trying) return <Quiz signs={d.signs} all={d.signs} links={d.links} test onAnswer={async () => undefined} onDone={() => setTrying(false)} />;
  const { signs, practice, totals, checks, people, links } = d;
  const on = signs.length > 0 && signs.every((s) => s.shared);
  return (
    <div>
      <AidGuide />
      {signs.length > 0 && (
        <section className="panel" aria-label="Who sees them">
          <p>{on ? 'Every player with a login can study these.' : 'Only coaches can see these.'}</p>
          <div className="row">
            <button className={`btn ${on ? '' : 'primary'}`} disabled={busy} onClick={() => void run((sb) => setShared(sb, !on))}>{on ? 'Hide from players' : 'Show to players'}</button>
            {canTest(signs) && <button className="btn" onClick={() => setTrying(true)}>Try the test</button>}
          </div>
        </section>
      )}
      {on && people.length > 0 && <Results signs={signs} practice={practice} totals={totals} checks={checks} people={people} />}
      {error && <p className="error" role="alert">{error}</p>}
      {open === 'new' ? <SignForm links={links} busy={busy} onCancel={() => setOpen(null)} onSave={(x) => run((sb) => saveSign(sb, null, x, on))} />
        : <button className="btn primary big" onClick={() => setOpen('new')}>Add a sign</button>}
      {signs.map((s) => open === s.id ? <SignForm key={s.id} sign={s} links={links} busy={busy} onCancel={() => setOpen(null)} onSave={(x) => run((sb) => saveSign(sb, s, x, on))} /> : (
        <div key={s.id} className="sign-row">
          <StudyCard s={s} links={links} />
          {sure === s.id ? <div className="row"><span>Delete this sign for everyone?</span><button className="btn small danger" disabled={busy} onClick={() => void run((sb) => deleteSign(sb, s))}>Delete</button><button className="btn small ghost" onClick={() => setSure(null)}>Keep</button></div>
            : <div className="row"><button className="btn small" onClick={() => setOpen(s.id)}>{s.aid ? 'Edit' : 'Edit or add a memory aid'}</button><button className="btn small ghost" onClick={() => setSure(s.id)}>Delete</button></div>}
        </div>
      ))}
    </div>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/Boise', month: 'short', day: 'numeric' });
const scoreLine = (r: ReturnType<typeof score>, total: number) => (r.tested ? `${r.right} of ${r.tested} right${r.tested < total ? `, ${total - r.tested} not tested` : ''}` : 'Not tested yet');

const KNOWS = 'Knows means right on tests on 3 different days, a week or more from first to last, with no miss since.';
const liveLine = (c: LiveCheck) => `Live check ${c.passed ? 'passed' : 'not yet'}, ${day(c.at)}`;

/** How the team is doing: one score for everybody, then each player's score and how much he practices. */
function Results({ signs, practice, totals, checks, people }: { signs: Sign[]; practice: Practice[]; totals: Totals[]; checks: LiveCheck[]; people: Person[] }) {
  const [week, setWeek] = useState(true);
  const [by, setBy] = useState<'most' | 'least' | 'score'>('most');
  const rows = people.map((p) => {
    const t = totals.find((x) => x.player_id === p.id);
    const mine = practice.filter((x) => x.player_id === p.id);
    const r = score(signs, mine);
    return { p, r, t, known: knownSigns(signs, mine).length, live: checks.find((x) => x.player_id === p.id), times: (week ? t?.practices_week : t?.practices) ?? 0, days: (week ? t?.days_week : t?.days) ?? 0 };
  });
  const team = teamScore(signs, practice, people.map((p) => p.id));
  const missed = signs.map((s) => ({ s, n: rows.filter((x) => x.r.missed.some((m) => m.id === s.id)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3);
  // Ties in rounds go to more days, since spread out beats all at once.
  const more = (a: (typeof rows)[number], b: (typeof rows)[number]) => b.times - a.times || b.days - a.days;
  const sorted = [...rows].sort(by === 'most' ? more : by === 'least' ? (a, b) => more(b, a) : (a, b) => b.known - a.known || (b.r.tested ? 1 : 0) - (a.r.tested ? 1 : 0) || b.r.right - a.r.right || a.r.missed.length - b.r.missed.length);
  const names = (n: number) => { const x = rows.filter((r) => r.times === n).map((r) => r.p.first_name + ' ' + r.p.last_name); return `${x.slice(0, 3).join(', ')}${x.length > 3 ? ` and ${x.length - 3} more` : ''} (${n})`; };
  const [top, low] = [Math.max(...rows.map((x) => x.times)), Math.min(...rows.map((x) => x.times))];
  const chip = (on: boolean, label: string, go: () => void) => <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={go}>{label}</button>;
  return (
    <section className="panel" aria-label="Who knows them">
      <h2>How well the team knows them</h2>
      {team.answers > 0 ? <p className="big-line">{Math.round((100 * team.right) / team.answers)}% right</p> : <p>Nobody has taken the test yet.</p>}
      <p className="hint">{team.answers > 0 && `${team.right} of ${team.answers} answers, using each player\u2019s last test answer on each sign. `}{team.tested} of {plural(people.length, 'player')} tested. {team.perfect} got all {signs.length} right.</p>
      <p>{rows.filter((x) => x.known === signs.length).length} of {plural(people.length, 'player')} know every sign.</p>
      {missed.length > 0 && <p>Missed most: {missed.map((x) => `${x.s.meaning} (${x.n} of ${team.tested})`).join(', ')}</p>}
      <h2>Who is practicing</h2>
      <div className="chips" role="group" aria-label="Count practice from">{chip(week, 'Last 7 days', () => setWeek(true))}{chip(!week, 'All time', () => setWeek(false))}</div>
      {top === 0 ? <p>{week ? 'Nobody has practiced in the last 7 days.' : 'Nobody has practiced yet.'}</p> : top === low ? <p>Everyone has practiced the same amount ({top}).</p> : <><p>Most: {names(top)}</p><p>Least: {names(low)}</p></>}
      <h2>Each player</h2>
      <div className="chips" role="group" aria-label="Order">{chip(by === 'most', 'Most practice', () => setBy('most'))}{chip(by === 'least', 'Least practice', () => setBy('least'))}{chip(by === 'score', 'Knows most', () => setBy('score'))}</div>
      <ul className="log-list" aria-label="Each player">{sorted.map(({ p, r, t, times, days, known, live }) => (
        <li key={p.id}><span>{p.first_name} {p.last_name}</span><span className="hint sign-stat"><strong>Knows {known} of {signs.length}</strong><br />Last test: {scoreLine(r, signs.length).toLowerCase()}<br />{live && <>{liveLine(live)}<br /></>}{times ? `Practiced ${plural(times, 'time')} on ${plural(days, 'day')}` : t?.last_practice ? `Last practiced ${day(t.last_practice)}` : 'No practice yet'}</span></li>
      ))}</ul>
      <p className="hint">{KNOWS}</p>
      <p className="hint">One time is a practice round finished to the end. Tests are not counted as practice.</p>
    </section>
  );
}

/** The Mental part of one player's card: his score, what he misses, and his practice. Nothing until players can see the signs. */
export function SignsForPlayer({ getClient, localId, playerId }: { getClient: () => Promise<SupabaseClient>; localId?: string; playerId?: string }) {
  const [d, setD] = useState<{ id: string; signs: Sign[]; r: ReturnType<typeof score>; known: number; t: Totals | undefined; live: LiveCheck | undefined } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setD(null); setFailed(false);
    (async () => {
      const sb = await getClient();
      const id = playerId ?? (must(await sb.from('players').select('id').eq('local_id', localId!).eq('active', true).maybeSingle()) as { id: string } | null)?.id;
      if (!id) return;
      const [signs, rows, t, checks] = await Promise.all([loadSigns(sb), loadPractice(sb, id), loadTotals(sb, id), loadChecks(sb, id)]);
      const seen = signs.filter((s) => s.shared);
      if (live) setD({ id, signs: seen, r: score(seen, rows), known: knownSigns(seen, rows).length, t: t[0], live: checks[0] });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [getClient, localId, playerId]);
  if (failed) return <p className="hint">His signs scores didn&rsquo;t load. Check your connection.</p>;
  if (!d?.signs.length) return null;
  const { id, signs, r, t, known, live } = d;
  async function mark(f: (sb: SupabaseClient) => Promise<void>) {
    setBusy(true); setError('');
    try {
      const sb = await getClient();
      await f(sb);
      const checks = await loadChecks(sb, id);
      setD((x) => (x?.id === id ? { ...x, live: checks[0] } : x));
    } catch { setError('That didn\u2019t save. Try again.'); } finally { setBusy(false); }
  }
  return (
    <section className="panel" aria-label="Signs">
      <h2>Signs</h2>
      <p className="big-line">Knows {known} of {signs.length}</p>
      <p>Last test: {scoreLine(r, signs.length).toLowerCase()}</p>
      {r.missed.length > 0 && <p>Missed: {r.missed.map((s) => s.meaning).join(', ')}</p>}
      <p className="hint">{t?.practices ? `Practiced ${plural(t.practices, 'time')} on ${plural(t.days, 'day')}, ${t.practices_week} in the last 7 days.${t.last_practice ? ` Last on ${day(t.last_practice)}.` : ''}` : 'No practice yet.'}{t?.tests ? ` Took the test ${plural(t.tests, 'time')}.` : ''}</p>
      <p className="hint">{KNOWS}</p>
      <h2>Live check</h2>
      <p className="hint">Give him a full sequence with decoys at game speed. He tells you the play.</p>
      {live && <p>{liveLine(live)} <button className="btn small ghost" disabled={busy} onClick={() => void mark((sb) => undoCheck(sb, live.id))}>Undo</button></p>}
      <div className="row"><button className="btn" disabled={busy} onClick={() => void mark((sb) => saveCheck(sb, id, true))}>Passed</button><button className="btn" disabled={busy} onClick={() => void mark((sb) => saveCheck(sb, id, false))}>Not yet</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

type Added = { kind: MediaKind; blob: Blob; url: string; warn: boolean };
function SignForm({ sign, links, busy, onSave, onCancel }: { sign?: Sign; links: Links; busy: boolean; onSave: (d: SignDraft) => Promise<void>; onCancel: () => void }) {
  const [meaning, setMeaning] = useState(sign?.meaning ?? '');
  const [look, setLook] = useState(sign?.look ?? '');
  const [aid, setAid] = useState(sign?.aid ?? '');
  const [keep, setKeep] = useState<Media[]>(sign?.media ?? []);
  const [add, setAdd] = useState<Added[]>([]);
  const [error, setError] = useState('');
  const count = keep.length + add.length;
  async function pick(f: File) {
    setError('');
    try {
      let x: Omit<Added, 'url'>;
      if (f.type.startsWith('image/')) x = { kind: 'image', blob: dataUrlToBlob(await shrinkPhoto(f, 1080))!, warn: false };
      else {
        if (f.type !== 'video/mp4' && f.type !== 'video/quicktime') { setError('Use a video from the phone\u2019s camera.'); return; }
        if (f.size > MAX_BYTES) { setError('That video is over 25 MB. Trim it to a few seconds in Photos, then pick it again.'); return; }
        const info = await clipInfo(f).catch(() => null);
        x = { kind: 'video', blob: f, warn: /^h(vc|ev)1$/.test(info?.codec ?? '') };
      }
      setAdd((a) => [...a, { ...x, url: URL.createObjectURL(x.blob) }]);
    } catch { setError('That file didn\u2019t work. Try another.'); }
  }
  const drop = (i: number) => { URL.revokeObjectURL(add[i].url); setAdd(add.filter((_, j) => j !== i)); };
  const show = (kind: MediaKind, url: string | undefined) => (kind === 'video' ? <video src={url} muted playsInline controls preload="metadata" aria-label="Video" /> : <img src={url} alt="Picture" />);
  return (
    <form className="panel stack sign-form" aria-label={sign ? 'Edit sign' : 'New sign'} onSubmit={(e) => { e.preventDefault(); void onSave({ meaning, look, aid, keep, add: add.map(({ kind, blob }) => ({ kind, blob })) }); }}>
      <label>What it means<input value={meaning} onChange={(e) => setMeaning(e.target.value)} maxLength={60} required /></label>
      {keep.map((m) => <div key={m.path} className="sign-file">{show(m.kind, links[m.path])}<button type="button" className="btn small ghost" onClick={() => setKeep(keep.filter((k) => k !== m))}>Remove</button></div>)}
      {add.map((m, i) => <div key={m.url} className="sign-file">{show(m.kind, m.url)}{m.warn && <p className="hint">Some Android phones can&rsquo;t play this kind of video. Setting Camera &gt; Formats to Most Compatible on your iPhone fixes the next one.</p>}<button type="button" className="btn small ghost" onClick={() => drop(i)}>Remove</button></div>)}
      {count < MAX_MEDIA && (
        <label className="btn big">Add a video or picture
          <input type="file" accept="video/mp4,video/quicktime,image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f); }} />
        </label>
      )}
      <p className="hint">One touch or a whole sequence, a few seconds long, with a coach doing it, not a player. Players see it without sound.</p>
      <label>The sign in words<textarea rows={2} value={look} onChange={(e) => setLook(e.target.value)} maxLength={300} /></label>
      <label>Memory aid<textarea rows={2} value={aid} onChange={(e) => setAid(e.target.value)} maxLength={300} /></label>
      <p className="hint">One picture with the sign and the meaning together in it.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn primary" disabled={busy || !meaning.trim() || (!look.trim() && !count)}>{busy ? 'Saving\u2026' : 'Save'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

const SOURCES: Array<[string, string]> = [
  ['Wollen, Weber and Lowry, 1972', 'https://digitalcommons.mtu.edu/michigantech-p/5227'],
  ['Miyatsu and McDaniel, 2019', 'https://link.springer.com/10.3758/s13421-019-00936-2'],
  ['Qu and others, 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10839596'],
  ['Dunlosky, 2013', 'https://www.aft.org/ae/fall2013/dunlosky'],
];
/** What the memory research says, in a coach's words. Only studies that were actually read. The example sign is made up. */
export function AidGuide() {
  return (
    <details className="panel fold">
      <summary><span className="fold-title">What makes a good memory aid</span></summary>
      <div className="fold-body">
        <ol className="aid-tips">
          <li><strong>Start with a sound or letter they share.</strong> It gives him a way from the sign to the meaning.</li>
          <li><strong>Turn it into one picture with both in it.</strong> In one study, pictures of two things doing something together helped people remember the pair. Pictures of the same things just side by side made it worse.</li>
          <li><strong>It doesn&rsquo;t have to be weird.</strong> Strange pictures worked no better than normal ones in that study. Clear beats crazy.</li>
          <li><strong>Yours or his, both work.</strong> A small study of 110 people found no clear difference between aids they were given and aids they made up.</li>
          <li><strong>Then test him, on different days.</strong> An aid can fade on its own. In two studies, an aid plus pulling the answer from memory beat pulling it from memory alone. The app spaces the practice for you.</li>
        </ol>
        <p><strong>Made-up example:</strong> nose means no swing. Both start with &ldquo;no.&rdquo; Picture him holding his nose because the pitch stinks, so he lets it go by.</p>
        <p className="hint">These studies used word pairs, mostly foreign words, with adults. Nobody in them learned baseball signs, so your players&rsquo; test results are the real check. {SOURCES.map(([n, u], i) => <span key={u}>{i > 0 && ', '}<a href={u} target="_blank" rel="noreferrer">{n}</a></span>)}</p>
      </div>
    </details>
  );
}
