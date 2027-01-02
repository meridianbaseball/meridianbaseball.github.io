import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, displayName, newId } from '../db';
import { navigate, useObjectUrl } from '../components/common';
import { PhotoPicker } from '../components/PhotoPicker';
import { findDuplicate } from '../lib/names';
import { GRADES, gradeFromGradYear, gradYearFromGrade } from '../lib/grade';
import { deleteAthlete } from '../lib/backup';
import { isOwner } from '../lib/me';
import { STAGES } from '../lib/intake';
import { PITCH_TYPES, prettyDate } from '../lib/bullpen';
import { POSITIONS, isPitcher, playsField, togglePosition } from '../lib/positions';
import type { Athlete, Hand, IntakeRecord, Level } from '../types';

function blank(): Athlete {
  const now = new Date().toISOString();
  return {
    id: newId(), firstName: '', lastName: '', preferredName: '', pronunciation: '', birthDate: '', gradYear: null,
    level: '', jersey: '', throws: '', positions: ['P'], photo: null, pronunciationAudio: null, faceCue: '', mnemonic: '',
    fictional: false, archived: false, createdAt: now, updatedAt: now,
  };
}

export function AthleteForm({ id, staff = false, field = false }: { id: string; staff?: boolean; field?: boolean }) {
  const isNew = id === 'new';
  const stored = useLiveQuery<Athlete | undefined | null>(async () => (isNew ? null : (await db.athletes.get(id)) ?? null), [id]);
  const intakes = useLiveQuery<IntakeRecord[]>(async () => (isNew ? [] : db.intakes.where('athleteId').equals(id).toArray()), [id]);
  const [a, setA] = useState<Athlete | null>(isNew ? { ...blank(), staff, ...(field && { positions: [] }) } : null);
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmDup, setConfirmDup] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const photoUrl = useObjectUrl(a?.photo);

  useEffect(() => {
    if (!isNew && stored && !a) setA({ ...stored, positions: stored.positions?.length ? stored.positions : ['P'] });
  }, [stored, isNew, a]);

  if (!isNew && stored === undefined && !a) return <p className="hint">Loading.</p>;
  if (!a) return <p>Athlete not found. <a href="#/roster">Back to roster</a></p>;

  const set = <K extends keyof Athlete>(k: K, v: Athlete[K]) => setA({ ...a, [k]: v });
  const grade = gradeFromGradYear(a.gradYear);

  async function save() {
    if (!a) return;
    if (!a.firstName.trim() || !a.lastName.trim()) {
      setMessage('First and last name are required.');
      return;
    }
    if (!a.staff && !a.positions.length) {
      setMessage('Pick at least one position.');
      return;
    }
    const all = await db.athletes.toArray();
    const dup = findDuplicate(a, all);
    if (dup.kind === 'exact') {
      setMessage(`${displayName(dup.athlete)} is already on the roster.`);
      return;
    }
    if (dup.kind === 'possible' && confirmDup !== dup.athlete.id) {
      setConfirmDup(dup.athlete.id);
      setMessage(`There is already a ${displayName(dup.athlete)}. If this is a different player, press Save again.`);
      return;
    }
    // What coaches set on his card may have changed while this was open.
    const now = isNew ? undefined : await db.athletes.get(a.id);
    await db.athletes.put({ ...a, ...(now && { parts: now.parts, working: now.working, track: now.track }), firstName: a.firstName.trim(), lastName: a.lastName.trim(), preferredName: a.preferredName.trim(), updatedAt: new Date().toISOString() });
    navigate(isNew ? '/roster' : `/athlete/${encodeURIComponent(a.id)}`);
  }
  const back = () => navigate(isNew ? '/roster' : `/athlete/${encodeURIComponent(id)}`);

  return (
    <div className="form">
      <header className="page-head">
        <button className="btn ghost" onClick={back}>{isNew ? 'Roster' : 'His page'}</button>
        <h1>{isNew ? (a.staff ? 'New coach profile' : 'New player') : displayName(a)}</h1>
      </header>
      {a.fictional && <p className="tag">Fictional practice player</p>}
      {a.staff && <p className="tag">Coach profile: kept out of the roster, rankings, depth chart and name trainer</p>}

      <section className="panel">
        <h2>Photo</h2>
        {picking ? (
          <PhotoPicker onCancel={() => setPicking(false)} onDone={(b) => { set('photo', b); setPicking(false); }} />
        ) : (
          <div className="row">
            {photoUrl ? <img src={photoUrl} className="photo big" alt="" /> : <div className="photo big initials">No photo</div>}
            <div className="stack">
              <button className="btn" onClick={() => setPicking(true)}>{a.photo ? 'Change photo' : 'Add photo'}</button>
              {a.photo && <button className="btn ghost" onClick={() => set('photo', null)}>Remove photo</button>}
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Name</h2>
        <label>First name<input value={a.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="off" /></label>
        <label>Last name<input value={a.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="off" /></label>
        <label className="check"><input type="checkbox" checked={!!a.staff} onChange={(e) => set('staff', e.target.checked)} /> He&rsquo;s a coach, so leave him off attendance and every player list</label>
      </section>

      <section className="panel">
        <h2>Details</h2>
        <div className="two">
          <label>Grade
            <select value={grade && grade >= 9 && grade <= 12 ? String(grade) : ''} onChange={(e) => set('gradYear', e.target.value ? gradYearFromGrade(Number(e.target.value)) : null)}>
              <option value="">Not set</option>
              {GRADES.map(([n, label]) => <option key={n} value={n}>{label}</option>)}
            </select>
          </label>
          <label>Team
            <select value={a.level} onChange={(e) => set('level', e.target.value as Level)}>
              <option value="">Not set</option><option>Freshman</option><option>JV</option><option>Varsity</option>
            </select>
          </label>
          <label>Jersey<input inputMode="numeric" value={a.jersey} onChange={(e) => set('jersey', e.target.value)} /></label>
          <label>Throws
            <select value={a.throws} onChange={(e) => set('throws', e.target.value as Hand)}>
              <option value="">Not set</option><option value="R">Right</option><option value="L">Left</option><option value="S">Both</option>
            </select>
          </label>
        </div>
        {a.gradYear && grade !== null && (grade < 9 || grade > 12) && <p className="hint">Class of {a.gradYear}</p>}
      </section>

      {!a.staff && (
        <section className="panel" aria-label="Positions">
          <h2>Positions</h2>
          <div className="chips">
            {POSITIONS.map((p) => {
              const on = a.positions.includes(p);
              return <button key={p} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set('positions', togglePosition(a.positions, p))}>{p}</button>;
            })}
          </div>
          <p className="hint">P puts him with the pitchers. Anything else puts him with the position players. Pick both for a two-way player.</p>
          {playsField(a) && (
            <label>Bats
              <select value={a.bats ?? ''} onChange={(e) => set('bats', e.target.value as Hand)}>
                <option value="">Not set</option><option value="R">Right</option><option value="L">Left</option><option value="S">Both</option>
              </select>
            </label>
          )}
        </section>
      )}

      {(a.staff || isPitcher(a)) && a.positions.length > 0 && <section className="panel">
        <h2>Pitches he throws</h2>
        {a.arsenal?.throws.length ? <p className="hint">On his bullpen card: {(a.pitches ?? []).join(', ')}. Change them under Pitches on his page.</p> : <>
        <div className="chips">
          {PITCH_TYPES.map((t) => {
            const on = (a.pitches ?? []).includes(t);
            return <button key={t} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set('pitches', on ? (a.pitches ?? []).filter((x) => x !== t) : [...(a.pitches ?? []), t])}>{t}</button>;
          })}
        </div>
        <p className="hint">These are the choices on his bullpen card. Tap Save when done.</p>
        </>}
      </section>}


      {!isNew && intakes && intakes.length > 0 && (
        <section className="panel">
          <h2>Throwing history</h2>
          {intakes.map((r) => (
            <div key={r.id}>
              <p><strong>{r.status === 'approved' ? 'Approved start:' : 'Proposed start:'}</strong> {stageText(r)}</p>
              <p className="hint">Submitted {r.submittedAt || 'date not given'}.</p>
            </div>
          ))}
        </section>
      )}

      {message && <p className="error" role="alert">{message}</p>}
      <div className="row sticky-actions">
        <button className="btn primary" onClick={save}>Save</button>
        <button className="btn ghost" onClick={back}>Cancel</button>
      </div>

      {!isNew && (
        <section className="panel danger-zone">
          <button className="btn" onClick={async () => { await db.athletes.update(a.id, { archived: !a.archived }); navigate('/roster'); }}>
            {a.archived ? 'Return to active roster' : 'Archive (graduated or left the program)'}
          </button>
          {!isOwner() ? null : confirmDelete ? (
            <div className="row">
              <span>Delete {displayName(a)} and all of his records, for every coach?</span>
              <button className="btn danger" onClick={async () => { await deleteAthlete(db, a.id); navigate('/roster'); }}>Delete</button>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep</button>
            </div>
          ) : (
            <button className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}>Delete player</button>
          )}
        </section>
      )}
    </div>
  );
}

function stageText(r: IntakeRecord): string {
  const approved = r.status === 'approved';
  const hold = approved ? r.approvedHold : r.proposal.hold;
  const stage = approved ? r.approvedStage : r.proposal.stage;
  if (hold) return 'Hold for athletic trainer';
  return stage ? `Stage ${stage}: ${STAGES[stage]}` : 'Needs more information';
}
