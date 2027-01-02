// Filming his last three pitches in slow-mo: where to stand for each, then the clips beside the pitch and its speed.
// A web page can't record true slow-mo on an iPhone, so the filming is done in the Camera and every clip's frame rate is checked here.
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { db } from '../db';
import { clipInfo, verdict, type ClipInfo } from '../lib/clipInfo';
import { CLIPS_CHANGED, clipUrl, loadClips, removeClip, retryNow, sendClips, shots, type RemoteClip, type Shot } from '../lib/clipCloud';
import { SHOTS, angles, clipDb, deleteClip, saveClip, shotFor, shotPitches, type AngleId } from '../lib/clips';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { ClipList, SlowPlayer, type Marking } from './ClipView';
import { addMark, deleteMark } from '../lib/marks';
import type { Hand, PitchRecord, PitchSession } from '../types';

// 'skip', or the pitch number a coach started filming at. Nothing: the last three the card has room for.
const KEY = (s: string) => `practice.film.${s}`;
const CHANGED = 'film-changed';
function useFilm(sessionId: string): [{ skip: boolean; start: number | null }, (v: 'skip' | number | null) => void] {
  const read = () => localStorage.getItem(KEY(sessionId));
  const [raw, setRaw] = useState(read);
  useEffect(() => {
    const on = () => setRaw(read());
    window.addEventListener(CHANGED, on);
    return () => window.removeEventListener(CHANGED, on);
  }, [sessionId]);
  const set = (v: 'skip' | number | null) => {
    if (v === null) localStorage.removeItem(KEY(sessionId)); else localStorage.setItem(KEY(sessionId), String(v));
    window.dispatchEvent(new Event(CHANGED));
  };
  return [{ skip: raw === 'skip', start: raw && raw !== 'skip' ? Number(raw) : null }, set];
}

/** From above, the way he faces: the plate at the top, so third base is on the right. The phone is where you stand. */
function Spot({ angle, throws }: { angle: AngleId; throws: Hand }) {
  const [x, y] = angle === 'behind' ? [60, 142] : angle === 'front' ? [60, 12] : [throws === 'L' ? 16 : 104, 104];
  return (
    <svg className="film-spot" viewBox="0 0 120 156" role="img" aria-label="Where to stand, seen from above">
      <line x1={x} y1={y} x2="60" y2="104" className="fs-look" />
      <path d="M54 34h12v6l-6 6-6-6z" className="fs-plate" />
      {angle === 'front' && <line x1="36" y1="24" x2="84" y2="24" className="fs-net" />}
      <circle cx="60" cy="104" r="15" className="fs-mound" />
      <rect x="53" y="102" width="14" height="4" className="fs-plate" />
      <circle cx={x} cy={y} r="10" className="fs-you" />
      <path d={`M${x - 5} ${y - 3}h7v6h-7zM${x + 2} ${y}l4-3v6z`} className="fs-cam" />
    </svg>
  );
}

/** While he throws: nothing until his last three, then one angle a pitch. */
export function FilmGuide({ session, throws, nextSeq, left }: { session: PitchSession; throws: Hand; nextSeq: number; left: number }) {
  const [film, set] = useFilm(session.id);
  if (film.skip) return <p className="hint">Not filming him today. <button className="linklike" onClick={() => set(null)}>Film his last 3</button></p>;
  const shot = shotFor(nextSeq, left, film.start);
  if (shot === null) {
    if (film.start !== null || left < SHOTS) return null;
    return <p className="hint">Slow-mo: his last 3 pitches. <button className="linklike" onClick={() => set(nextSeq)}>Ending early? Film the next 3</button></p>;
  }
  const a = angles(throws)[shot];
  return (
    <section className="panel film" aria-label="Slow-mo">
      <div className="film-top">
        <div className="grow">
          <p className="film-n">Slow-mo {shot + 1} of {SHOTS} {'\u00b7'} pitch {nextSeq}</p>
          <h2>{a.name}</h2>
          <p>{a.stand}</p>
          <p>{a.hold} {a.see}</p>
        </div>
        {(a.id !== 'side' || throws === 'R' || throws === 'L') && <Spot angle={a.id} throws={throws} />}
      </div>
      <p><strong>Camera on Slo-mo.</strong> Whole body in the picture. Start before he lifts his leg, stop when he finishes.</p>
      <button className="linklike" onClick={() => set(film.start === null ? 'skip' : null)}>{film.start === null ? 'Not filming today' : 'He\u2019s throwing more, film his last 3 instead'}</button>
    </section>
  );
}

/** What a coach's phone has of him: its own clips that haven't gone up, and everyone's on the server. */
function useShots(athleteId: string): { list: Shot[] | null; error: string } {
  const local = useLiveQuery(() => clipDb.clips.where('athleteId').equals(athleteId).toArray(), [athleteId]);
  const pitches = useLiveQuery(() => db.pitches.where('athleteId').equals(athleteId).toArray(), [athleteId]);
  const [remote, setRemote] = useState<RemoteClip[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!playerAppOn()) return () => undefined;
    let live = true;
    ensureCoach().then((sb) => loadClips(sb, { localId: athleteId })).then((r) => { if (live) { setRemote(r); setError(''); } }, () => { if (live) setError('Saved clips didn\u2019t load. Check your connection.'); });
    return () => { live = false; };
  }, [athleteId]);
  useEffect(() => {
    let stop = load();
    const on = () => { stop(); stop = load(); };
    window.addEventListener(CLIPS_CHANGED, on);
    return () => { stop(); window.removeEventListener(CLIPS_CHANGED, on); };
  }, [load]);
  if (!local || !pitches) return { list: null, error };
  return { list: shots(local, remote, (session, seq) => pitches.find((p) => p.sessionId === session && p.seq === seq)), error };
}

const send = async () => { if (playerAppOn() && navigator.onLine) await sendClips(await ensureCoach()).catch(() => undefined); };
const coachUrl = async (c: Shot): Promise<string> => {
  const file = c.local && (await clipDb.files.get(c.local.id));
  return file ? URL.createObjectURL(file.blob) : clipUrl(await ensureCoach(), c.id);
};
async function dropShot(c: Shot): Promise<void> {
  if (c.remote) await removeClip(await ensureCoach(), c.id);
  if (c.local) await deleteClip(c.local.id);
}
const told = <T,>(x: T): T => { window.dispatchEvent(new Event(CLIPS_CHANGED)); return x; };
const marking: Marking = {
  add: async (c, m) => told(await addMark(await ensureCoach(), c.id, m)),
  remove: async (c, id) => told(await deleteMark(await ensureCoach(), c.id, id)),
};
const waitLine = (c?: Shot) => {
  if (!c?.local || !playerAppOn()) return '';
  const why = c.local.wait;
  return ` \u00b7 ${why === 'login' ? 'on this phone until he has a login' : why === 'ok' ? 'on this phone until a parent OKs video' : why === 'taken' ? 'another coach already added this angle' : 'waiting to upload'}`;
};

const WRONG = (fps: number) => `That clip is ${fps} frames a second, not slow-mo, so it wasn\u2019t added. Filmed it in Slo-mo? In Photos tap Share, Save to Files, then pick it from Files.`;

/** The three clips, each with its pitch and speed. Pick all three at once and they go in the order they were filmed. */
export function FilmClips({ session, rows, left, throws }: { session: PitchSession; rows: PitchRecord[]; left: number; throws: Hand }) {
  const [film] = useFilm(session.id);
  const all = useShots(session.athleteId);
  const clips = all.list?.filter((c) => c.session === session.id);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const list = angles(throws);
  const pitches = shotPitches(rows, left, film.start);
  if (!clips || (film.skip && !clips.length) || (!pitches.length && !clips.length)) return null;
  // A saved clip keeps its own pitch, even if more were charted after.
  const slots = list.map((a, i) => {
    const clip = clips.find((c) => c.angle === a.id);
    return { a, clip, pitch: clip ? rows.find((r) => r.seq === clip.seq) : pitches[i] };
  }).filter((s) => s.clip || s.pitch);
  const empty = slots.filter((s) => !s.clip && s.pitch);

  async function add(files: File[], into: typeof slots) {
    setBusy(true);
    const notes: string[] = [];
    try {
      const read = await Promise.all(files.map(async (f) => ({ f, info: await clipInfo(f).catch(() => null) })));
      const good: Array<{ f: File; info: ClipInfo }> = [];
      for (const { f, info } of read) {
        if (!info) notes.push('One file couldn\u2019t be read as a video, so it wasn\u2019t added.');
        else if (verdict(info.fps) === 'lost') notes.push(WRONG(info.fps));
        else good.push({ f, info });
      }
      // A clip left out would shift the others onto the wrong pitch, so a group goes in whole or not at all.
      if (files.length > 1 && files.length !== into.length) { setSay([`Pick ${into.length} clips, one for each pitch. Or add them one at a time.`]); return; }
      if (files.length > 1 && good.length !== files.length) { setSay([...new Set(notes), 'None were added, so they can\u2019t land on the wrong pitch. Add them one at a time.']); return; }
      good.sort((x, y) => (x.info.filmedAt || x.f.lastModified) - (y.info.filmedAt || y.f.lastModified));
      for (const [i, g] of good.entries()) {
        await saveClip(into[i].pitch!, into[i].a.id, g.info, g.f);
        if (verdict(g.info.fps) === 'half') notes.push('Added at 120 frames a second. For 240: Settings, Camera, Record Slo-mo.');
      }
      setSay([...new Set(notes)]);
      if (good.length) { retryNow(); void send(); }
    } catch {
      setSay(['That didn\u2019t save. This phone may be out of space.']);
    } finally {
      setBusy(false);
    }
  }
  const picker = (label: string, cls: string, into: typeof slots, multiple = false) => (
    <label className={cls}>
      {busy ? 'Adding\u2026' : label}
      <input type="file" accept="video/*" multiple={multiple} hidden disabled={busy} onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        if (files.length) void add(files, into);
      }} />
    </label>
  );

  return (
    <section className="panel film" aria-label="Slow-mo clips">
      <h2>Slow-mo clips</h2>
      <ul className="film-list">
        {slots.map(({ a, clip, pitch }) => (
          <li key={a.id}>
            <div className="row">
              <span className="grow"><strong>{a.name}</strong><br /><span className="hint">{pitchLine(pitch, clip?.seq)}{waitLine(clip)}</span></span>
              {clip ? <button className="btn small" onClick={() => setOpen(open === clip.id ? null : clip.id)}>{open === clip.id ? 'Close' : 'Watch'}</button> : picker('Add clip', 'btn small', [{ a, clip, pitch }])}
            </div>
            {clip && open === clip.id && <SlowPlayer clip={clip} getUrl={coachUrl} marking={marking} onDelete={async () => { await dropShot(clip); setOpen(null); }} />}
          </li>
        ))}
      </ul>
      {empty.length > 1 && left === 0 && picker(`Add all ${empty.length} at once`, 'btn primary big', empty, true)}
      {say.map((t) => <p key={t} role="status">{t}</p>)}
      {!playerAppOn() && <p className="hint">Saved on this phone.</p>}
      {all.error && <p className="error" role="alert">{all.error}</p>}
    </section>
  );
}

const pitchLine = (p: PitchRecord | undefined, seq?: number) => [`Pitch ${p?.seq ?? seq}`, p?.pitchType, p?.mph ? `${p.mph} mph` : 'no speed'].filter(Boolean).join(' \u00b7 ');

/** On his page: every clip of him, and his first beside his latest. */
export function FilmHistory({ athleteId, throws }: { athleteId: string; throws: Hand }) {
  const { list, error } = useShots(athleteId);
  if (!list) return null;
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {!list.length && !error && <p className="hint">No clips yet. Charting shows where to stand on his last 3 pitches.</p>}
      <ClipList list={list} throws={throws} getUrl={coachUrl} note={waitLine} onDelete={dropShot} marking={marking} />
    </>
  );
}
