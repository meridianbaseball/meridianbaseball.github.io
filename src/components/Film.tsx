// Filming his last three pitches in slow-mo: where to stand for each, then the clips beside the pitch and its speed.
// A web page can't record true slow-mo on an iPhone, so the filming is done in the Camera and every clip's frame rate is checked here.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { prettyDate } from '../lib/bullpen';
import { clipInfo, verdict, type ClipInfo } from '../lib/clipInfo';
import { SHOTS, angles, clipDb, deleteClip, saveClip, shotFor, shotPitches, type AngleId, type Clip } from '../lib/clips';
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

const WRONG = (fps: number) => `That clip is ${fps} frames a second, not slow-mo, so it wasn\u2019t added. Filmed it in Slo-mo? In Photos tap Share, Save to Files, then pick it from Files.`;

/** The three clips, each with its pitch and speed. Pick all three at once and they go in the order they were filmed. */
export function FilmClips({ session, rows, left, throws }: { session: PitchSession; rows: PitchRecord[]; left: number; throws: Hand }) {
  const [film] = useFilm(session.id);
  const clips = useLiveQuery(() => clipDb.clips.where('sessionId').equals(session.id).toArray(), [session.id]);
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
              <span className="grow"><strong>{a.name}</strong><br /><span className="hint">{pitchLine(pitch, clip?.seq)}</span></span>
              {clip ? <button className="btn small" onClick={() => setOpen(open === clip.id ? null : clip.id)}>{open === clip.id ? 'Close' : 'Watch'}</button> : picker('Add clip', 'btn small', [{ a, clip, pitch }])}
            </div>
            {clip && open === clip.id && <Player clip={clip} onGone={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
      {empty.length > 1 && left === 0 && picker(`Add all ${empty.length} at once`, 'btn primary big', empty, true)}
      {say.map((t) => <p key={t} role="status">{t}</p>)}
      <p className="hint">Saved on this phone.</p>
    </section>
  );
}

const pitchLine = (p: PitchRecord | undefined, seq?: number) => [`Pitch ${p?.seq ?? seq}`, p?.pitchType, p?.mph ? `${p.mph} mph` : 'no speed'].filter(Boolean).join(' \u00b7 ');

/** Slow playback and one frame at a time. */
function Player({ clip, onGone }: { clip: Clip; onGone: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState('');
  const [rate, setRate] = useState(0.125);
  const [sure, setSure] = useState(false);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let made = '';
    let gone = false;
    clipDb.files.get(clip.id).then((f) => {
      if (gone) return;
      if (!f) { setBad(true); return; }
      made = URL.createObjectURL(f.blob);
      setUrl(made);
    }, () => setBad(true));
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [clip.id, clip.at]);
  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; }, [rate, url]);
  const step = (n: number) => {
    const v = ref.current;
    if (!v) return;
    v.pause();
    // The middle of the frame, so rounding never lands on its neighbor.
    const frame = Math.floor(v.currentTime * clip.fps + 0.01) + n;
    v.currentTime = Math.min(Math.max(0, (frame + 0.5) / clip.fps), v.duration || clip.seconds);
  };
  return (
    <div className="film-play">
      {bad && <p className="error">This clip can{'\u2019'}t be played here.</p>}
      {url && <video ref={ref} src={url} controls playsInline muted preload="auto" onLoadedMetadata={(e) => { e.currentTarget.playbackRate = rate; }} onError={() => setBad(true)} />}
      <div className="chips">
        {([[0.125, '1/8 speed'], [0.25, '1/4 speed'], [1, 'Full speed']] as const).map(([r, l]) => <button key={r} className={`chip ${rate === r ? 'on' : ''}`} aria-pressed={rate === r} onClick={() => setRate(r)}>{l}</button>)}
      </div>
      <div className="row">
        <button className="btn" onClick={() => step(-1)}>Back 1 frame</button>
        <button className="btn" onClick={() => step(1)}>Next frame</button>
      </div>
      {sure
        ? <div className="row"><span>Delete this clip?</span><button className="btn small danger" onClick={() => { void deleteClip(clip.id); onGone(); }}>Delete</button><button className="btn small" onClick={() => setSure(false)}>Keep</button></div>
        : <button className="linklike" onClick={() => setSure(true)}>Delete clip</button>}
    </div>
  );
}

/** On his page: every clip this phone has of him, newest bullpen first. */
export function FilmHistory({ athleteId, throws }: { athleteId: string; throws: Hand }) {
  const clips = useLiveQuery(() => clipDb.clips.where('athleteId').equals(athleteId).toArray(), [athleteId]);
  const pitches = useLiveQuery(() => db.pitches.where('athleteId').equals(athleteId).toArray(), [athleteId]);
  const [open, setOpen] = useState<string | null>(null);
  if (!clips || !pitches) return null;
  if (!clips.length) return <p className="hint">No clips on this phone. Charting shows where to stand on his last 3 pitches.</p>;
  const names = angles(throws);
  const sorted = [...clips].sort((a, b) => b.date.localeCompare(a.date) || a.sessionId.localeCompare(b.sessionId) || a.seq - b.seq);
  return (
    <ul className="film-list">
      {sorted.map((c) => (
        <li key={c.id}>
          <div className="row">
            <span className="grow"><strong>{names.find((n) => n.id === c.angle)?.name}</strong><br /><span className="hint">{prettyDate(c.date)} {'\u00b7'} {pitchLine(pitches.find((p) => p.sessionId === c.sessionId && p.seq === c.seq), c.seq)}</span></span>
            <button className="btn small" onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Close' : 'Watch'}</button>
          </div>
          {open === c.id && <Player clip={c} onGone={() => setOpen(null)} />}
        </li>
      ))}
    </ul>
  );
}
