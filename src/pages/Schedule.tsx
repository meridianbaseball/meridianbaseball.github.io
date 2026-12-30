import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, newId } from '../db';
import { boiseDate } from '../lib/bullpen';
import { lastShared, playerAppOn, shareSchedule } from '../lib/playerApp';
import { KIND_LABEL, ScheduleDays } from '../components/ScheduleList';
import {
  FIRST_PRACTICE, GROUP_CAP_MIN, addMinutes, applyBuild, asText, awayLine, byTime, checks, forSharing, getBuildSettings, hours, minutesOf, plannedGroupMin,
  saveBuildSettings, type Away, type BuildSettings, type SchedEvent, type SchedKind, type SchedLevel,
} from '../lib/schedule';

const ME = 'Coach Rouse';

export function SchedulePage() {
  const today = boiseDate();
  const events = useLiveQuery(() => db.schedule.toArray(), []);
  const away = useLiveQuery(() => db.away.orderBy('from').toArray(), []);
  const [settings, setSettings] = useState(getBuildSettings);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<SchedEvent | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(lastShared);
  if (!events || !away) return null;

  const sorted = [...events].sort(byTime);
  const set = (p: Partial<BuildSettings>) => { const s = { ...settings, ...p }; setSettings(s); saveBuildSettings(s); };
  const planned = plannedGroupMin(sorted);
  const used = (settings.usedHours ?? 0) * 60;
  const found = events.length ? checks(sorted, away, settings.usedHours) : [];
  const mine = forSharing(sorted, away);
  const current = shared === JSON.stringify(mine);

  async function share() {
    setBusy(true); setMsg(''); setError('');
    try { await shareSchedule(db); setShared(lastShared()); setMsg('Shared. Players and coaches see it now.'); }
    catch (e) { setError(navigator.onLine ? (e as Error).message : 'No connection. Try again when you have signal.'); }
    finally { setBusy(false); }
  }
  async function text() {
    const t = asText(mine, today);
    try {
      if (typeof navigator.share === 'function') await navigator.share({ text: t });
      else { await navigator.clipboard.writeText(t); setMsg('Copied.'); }
    } catch { /* he closed the share sheet */ }
  }

  return (
    <div>
      <header className="page-head">
        <h1>Schedule</h1>
        <button className="btn" onClick={() => { setOpen(null); setAdding({ id: newId(), date: today, start: '', end: '', kind: today < FIRST_PRACTICE ? 'open' : 'practice', title: 'Practice', place: '', level: 'All', plan: '', coachNote: '', groupMin: 0, built: false, updatedAt: '' }); }}>Add</button>
      </header>

      {adding && <section className="panel"><EventForm key={adding.id} e={adding} isNew onDone={() => setAdding(null)} /></section>}

      <section className="panel">
        <h2>Hours allowed</h2>
        <p className="big-line"><strong>{hours(planned + used)}</strong> of 10 group coaching hours</p>
        <div className="hours-bar" role="img" aria-label={`${hours(used)} hours used, ${hours(planned)} planned, 10 allowed`}>
          <span className="hb-used" style={{ width: `${Math.min(100, (used / GROUP_CAP_MIN) * 100)}%` }} />
          <span className={`hb-plan ${planned + used > GROUP_CAP_MIN ? 'over' : ''}`} style={{ width: `${Math.min(100 - Math.min(100, (used / GROUP_CAP_MIN) * 100), (planned / GROUP_CAP_MIN) * 100)}%` }} />
        </div>
        <p className="hint">{hours(planned)} planned before Feb 26, {settings.usedHours === null ? 'hours already used not filled in' : `${settings.usedHours} already used`}.</p>
        <label>Group coaching hours already used since August
          <input type="number" inputMode="decimal" min="0" step="0.5" value={settings.usedHours ?? ''} onChange={(e) => set({ usedHours: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} />
        </label>
        <details>
          <summary>How the hours work</summary>
          <ul className="say">
            <li><strong>Now to Feb 25:</strong> 10 hours for the school year when you coach more than two players at once, individual skills only.</li>
            <li><strong>Two players at a time:</strong> no hour limit. Your best time for one-on-one bullpen work.</li>
            <li><strong>Open throwing with more than two:</strong> no hour limit, but coaches only supervise. No teaching and no organized drills.</li>
            <li><strong>Every offseason session:</strong> voluntary, open to every student at school, announced to everyone, and approved ahead by your AD.</li>
            <li><strong>From Feb 26:</strong> up to 3 hours of practice a day, no Sundays. The state sets no weekly hour limit.</li>
          </ul>
          <p className="hint">IDHSAA 2026-27 Rules 17 and 8-12-2. West Ada athletics handbook, 2023 copy; ask your AD if a newer one changed it.</p>
        </details>
      </section>

      {found.length > 0 && (
        <section className="panel">
          <h2>Check these</h2>
          <ul className="check-list">{found.map((c) => <li key={c.text} className={c.level}>{c.text}</li>)}</ul>
        </section>
      )}

      <AwayPanel away={away} />

      <details className="panel block" open={!events.length}>
        <summary><h2>Schedule builder</h2><span className="hint">January 2 to state, with Meridian&rsquo;s posted games</span></summary>
        <div className="two">
          <label>Wednesday session 1<input type="time" value={settings.wedStart1} onChange={(e) => set({ wedStart1: e.target.value })} /></label>
          <label>Wednesday session 2<input type="time" value={settings.wedStart2} onChange={(e) => set({ wedStart2: e.target.value })} /></label>
          <label>Saturday<input type="time" value={settings.satStart} onChange={(e) => set({ satStart: e.target.value })} /></label>
          <label>Weekdays from Feb 26<input type="time" value={settings.weekdayStart} onChange={(e) => set({ weekdayStart: e.target.value })} /></label>
          <label>Offseason session, minutes<input type="number" inputMode="numeric" min="30" max="180" value={settings.openMin || ''} onChange={(e) => set({ openMin: Number(e.target.value) })} /></label>
          <label>Season practice, minutes<input type="number" inputMode="numeric" min="30" max="180" value={settings.practiceMin || ''} onChange={(e) => set({ practiceMin: Number(e.target.value) })} /></label>
          <label>Group coaching a day, minutes<input type="number" inputMode="numeric" min="0" max="180" value={settings.groupMin} onChange={(e) => set({ groupMin: Number(e.target.value) })} /></label>
          <label>Practice place<input value={settings.place} onChange={(e) => set({ place: e.target.value })} /></label>
        </div>
        <p className="hint">Add days coaches are out first. Building again keeps anything you added or changed.</p>
        <button className="btn primary big" onClick={async () => { const n = await applyBuild(db, settings, today); setMsg(`Built ${n} days and games. Look it over, then share it.`); }}>{events.length ? 'Build again' : 'Build the schedule'}</button>
      </details>

      {events.length > 0 && (
        <section className="panel">
          <h2>Share</h2>
          <p className="hint">{current ? 'Players and coaches have this version.' : shared ? 'You have changes players have not seen yet.' : 'Only you see this until you share it.'} Coach notes and coaching minutes stay on your phone.</p>
          <div className="row">
            <button className="btn primary" disabled={busy || current || !playerAppOn()} onClick={share}>{busy ? 'Sharing\u2026' : 'Share with players and coaches'}</button>
            <button className="btn" onClick={text}>Send as text</button>
          </div>
          {!playerAppOn() && <p className="hint">Turn on the player app in Settings to share it.</p>}
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {msg && <p className="ok" role="status">{msg}</p>}

      <ScheduleDays events={sorted} away={away} today={today} onPick={(id) => setOpen(open === id ? null : id)} extra={(id) => {
        const e = events.find((x) => x.id === id)!;
        return open === id ? <EventForm key={id} e={e} onDone={() => setOpen(null)} /> : e.coachNote ? <p className="coach-note">{e.coachNote}</p> : null;
      }} />
    </div>
  );
}

function AwayPanel({ away }: { away: Away[] }) {
  const blank = (): Away => ({ id: newId(), who: ME, from: '', to: '', freeBefore: '' });
  const [form, setForm] = useState<Away | null>(null);
  return (
    <section className="panel">
      <h2>Coaches out</h2>
      {away.length > 0 && (
        <ul className="log-list">{away.map((a) => (
          <li key={a.id}><span>{awayLine(a)}</span><button className="btn ghost" aria-label={`Remove ${awayLine(a)}`} onClick={() => db.away.delete(a.id)}>Remove</button></li>
        ))}</ul>
      )}
      {!form ? <button className="btn" onClick={() => setForm(blank())}>Add days out</button> : (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          await db.away.put({ ...form, who: form.who.trim(), to: form.to && form.to >= form.from ? form.to : form.from });
          setForm(null);
        }}>
          <label>Coach<input value={form.who} onChange={(e) => setForm({ ...form, who: e.target.value })} required maxLength={60} /></label>
          <div className="two">
            <label>First day out<input type="date" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} required /></label>
            <label>Last day out<input type="date" min={form.from} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} required /></label>
          </div>
          <label>Free before (leave empty if out all day)<input type="time" value={form.freeBefore} onChange={(e) => setForm({ ...form, freeBefore: e.target.value })} /></label>
          <div className="row"><button className="btn primary">Save</button><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
    </section>
  );
}

function EventForm({ e, isNew, onDone }: { e: SchedEvent; isNew?: boolean; onDone: () => void }) {
  const [f, setF] = useState(e);
  const set = (p: Partial<SchedEvent>) => setF({ ...f, ...p });
  const offseason = f.kind === 'open' && f.date < FIRST_PRACTICE;
  return (
    <form className="stack event-form" onSubmit={async (ev) => {
      ev.preventDefault();
      await db.schedule.put({ ...f, title: f.title.trim(), groupMin: offseason ? f.groupMin : 0, built: false, updatedAt: new Date().toISOString() });
      onDone();
    }}>
      <label>What<input value={f.title} onChange={(x) => set({ title: x.target.value })} required maxLength={80} /></label>
      <div className="two">
        <label>Kind<select value={f.kind} onChange={(x) => set({ kind: x.target.value as SchedKind })}>{(Object.keys(KIND_LABEL) as SchedKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label>Team<select value={f.level} onChange={(x) => set({ level: x.target.value as SchedLevel })}>{['All', 'Varsity', 'JV', 'Freshman'].map((k) => <option key={k}>{k}</option>)}</select></label>
      </div>
      <label>Date<input type="date" value={f.date} onChange={(x) => set({ date: x.target.value })} required /></label>
      <div className="two">
        <label>Start<input type="time" value={f.start} onChange={(x) => {
          const a = minutesOf(f.start), b = minutesOf(f.end);
          set({ start: x.target.value, end: a !== null && b !== null && b > a ? addMinutes(x.target.value, b - a) : f.end });
        }} /></label>
        <label>End<input type="time" value={f.end} onChange={(x) => set({ end: x.target.value })} /></label>
      </div>
      <label>Place<input value={f.place} onChange={(x) => set({ place: x.target.value })} maxLength={80} /></label>
      <label>Plan, players see this<textarea rows={3} value={f.plan} onChange={(x) => set({ plan: x.target.value })} maxLength={600} /></label>
      {offseason && <label>Group coaching minutes<input type="number" inputMode="numeric" min="0" max="180" value={f.groupMin} onChange={(x) => set({ groupMin: Math.max(0, Number(x.target.value)) })} /></label>}
      <label>Coach note, only you see this<textarea rows={2} value={f.coachNote} onChange={(x) => set({ coachNote: x.target.value })} maxLength={600} /></label>
      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn ghost" onClick={onDone}>Cancel</button>
        {!isNew && <button type="button" className="btn ghost danger-text" onClick={async () => { await db.schedule.delete(f.id); onDone(); }}>Delete</button>}
      </div>
    </form>
  );
}
