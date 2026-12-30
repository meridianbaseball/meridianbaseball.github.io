import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hideFromPlayers, OWNER_NAME, type Cant, type ScheduleStore } from '../lib/scheduleStore';
import {
  FIRST_PRACTICE, GROUP_CAP_MIN, SEASON_START, STATE_END, addMinutes, asText, awayLine, buildChanges, byTime, checks, forSharing, hours, isOut, minutesOf,
  plannedGroupMin, plusDays, teachMinutes, timeLine, weekOf, type Away, type Block, type BuildSettings, type SchedEvent, type SchedKind, type SchedLevel,
} from '../lib/schedule';
import { KIND_LABEL } from './ScheduleList';

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const newId = () => `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The schedule every coach edits. Same screen in the coach app and the coach view. */
export function SchedulePlanner({ store, today, getClient }: { store: ScheduleStore; today: string; getClient: () => Promise<SupabaseClient> }) {
  const { events, away, cant, settings, coaches, me, save } = store;
  const [week, setWeek] = useState(() => weekOf(today < SEASON_START ? SEASON_START : today));
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [adding, setAdding] = useState<SchedEvent | null>(null);
  if (!store.ready) return <p className={store.error ? 'error' : 'hint'}>{store.error || 'Loading\u2026'}</p>;

  const sorted = [...events].sort(byTime);
  const canBe = (e: SchedEvent) => coaches.filter((c) => !cant.some((x) => x.event === e.id && x.who === c) && !away.some((a) => a.who === c && isOut(a, e)));
  const found = events.length ? checks(sorted, away, settings.usedHours) : [];
  const nobody = sorted.filter((e) => (e.kind === 'open' || e.kind === 'practice') && e.date >= today && !e.lead && !canBe(e).length);
  const inWeek = sorted.filter((e) => weekOf(e.date) === week);
  const outWeek = away.filter((a) => a.from <= plusDays(week, 6) && a.to >= week);

  return (
    <div className="planner">
      {store.error && <p className="error" role="alert">{store.error}</p>}
      <Allowed events={sorted} settings={settings} today={today} onUsed={(usedHours) => save([{ id: 'settings', kind: 'settings', data: { ...settings, usedHours } }])} />
      <DaysOut store={store} />

      {!events.length ? <Builder store={store} today={today} first /> : (
        <>
          <div className="week-nav">
            <button className="btn" aria-label="Week before" disabled={week <= weekOf(SEASON_START)} onClick={() => { setWeek(plusDays(week, -7)); setOpen(null); }}>&lsaquo;</button>
            <strong>{fmt(week, { month: 'short', day: 'numeric' })} to {fmt(plusDays(week, 6), { month: 'short', day: 'numeric' })}</strong>
            <button className="btn" aria-label="Week after" disabled={week >= weekOf(STATE_END)} onClick={() => { setWeek(plusDays(week, 7)); setOpen(null); }}>&rsaquo;</button>
          </div>
          {outWeek.map((a) => <p key={a.id} className="sched-out">{awayLine(a)}</p>)}
          {!inWeek.length && <p className="hint">Nothing this week.</p>}
          {inWeek.map((e) => (
            <section key={e.id} className={`sched-item k-${e.kind}`}>
              <button className="sched-tap" aria-expanded={open === e.id} onClick={() => { setOpen(open === e.id ? null : e.id); setEdit(null); }}>
                <span className="sched-top"><strong>{fmt(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}: {e.title}</strong>{e.level !== 'All' && <span className="pill">{e.level}</span>}</span>
                <span className="hint">{[timeLine(e), e.place].filter(Boolean).join(' \u00b7 ')}</span>
                {e.kind === 'open' && <span className="rule-line">{e.groupMin ? `Teach the group ${e.groupMin} min. The rest, supervise only.` : 'Supervise only. No group teaching.'}</span>}
                {e.kind !== 'date' && <Who e={e} can={canBe(e)} all={coaches} />}
              </button>
              {open === e.id && (edit === e.id ? (
                <EventForm e={e} coaches={coaches} onSave={(x) => { void save([{ id: x.id, kind: 'event', data: x }]); setEdit(null); }} onCancel={() => setEdit(null)} onDelete={() => { void save([], [e.id]); setOpen(null); }} />
              ) : (
                <div className="event-open">
                  {(e.blocks ?? []).length > 0 ? <Blocks e={e} /> : e.plan && <p>{e.plan}</p>}
                  {e.coachNote && <p className="coach-note">{e.coachNote}</p>}
                  <div className="row">
                    {e.kind !== 'date' && me && <CantToggle e={e} me={me} cant={cant} save={save} />}
                    <button className="btn" onClick={() => setEdit(e.id)}>Edit</button>
                  </div>
                  {store.changedBy(e.id) && <p className="hint">Last change: {store.changedBy(e.id)}</p>}
                </div>
              ))}
            </section>
          ))}
          {adding ? (
            <section className="panel"><EventForm e={adding} coaches={coaches} onSave={(x) => { void save([{ id: x.id, kind: 'event', data: x }]); setWeek(weekOf(x.date)); setAdding(null); }} onCancel={() => setAdding(null)} /></section>
          ) : (
            <button className="btn big" onClick={() => {
              const d = plusDays(week, 1);
              setAdding({ id: newId(), date: d, start: '', end: '', kind: d < FIRST_PRACTICE ? 'open' : 'practice', title: d < FIRST_PRACTICE ? 'Throwing session' : 'Practice', place: settings.place, level: 'All', plan: '', coachNote: '', groupMin: 0, blocks: [], built: false, updatedAt: '' });
            }}>Add a day</button>
          )}

          {(found.length > 0 || nobody.length > 0) && (
            <section className="panel">
              <h2>To sort out</h2>
              <ul className="check-list">
                {nobody.length > 0 && <li className="fix">No coach can be there: {[...new Set(nobody.map((e) => fmt(e.date, { month: 'short', day: 'numeric' })))].join(', ')}.</li>}
                {found.map((c) => <li key={c.text} className={c.level}>{c.text}</li>)}
              </ul>
            </section>
          )}
          <Sharing store={store} today={today} getClient={getClient} />
          <Builder store={store} today={today} />
        </>
      )}
    </div>
  );
}

/** What the rules allow, in plain words, always at the top. */
function Allowed({ events, settings, today, onUsed }: { events: SchedEvent[]; settings: BuildSettings; today: string; onUsed: (n: number | null) => void }) {
  const [season, setSeason] = useState(today >= FIRST_PRACTICE);
  const planned = plannedGroupMin(events);
  const used = (settings.usedHours ?? 0) * 60;
  const left = GROUP_CAP_MIN - used - planned;
  const pct = (n: number) => Math.min(100, Math.max(0, (n / GROUP_CAP_MIN) * 100));
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <section className="panel allowed">
      <h2>What we&rsquo;re allowed</h2>
      <div className="chips">
        <button className={`chip ${!season ? 'on' : ''}`} aria-pressed={!season} onClick={() => setSeason(false)}>Now to Feb 25</button>
        <button className={`chip ${season ? 'on' : ''}`} aria-pressed={season} onClick={() => setSeason(true)}>From Feb 26</button>
      </div>
      {!season ? (
        <>
          <p className="big-line"><strong>10 hours</strong> of teaching the group, for the whole school year</p>
          <div className="hours-bar" role="img" aria-label={`${hours(used)} hours used, ${hours(planned)} planned, 10 allowed`}>
            <span className="hb-used" style={{ width: `${pct(used)}%` }} />
            <span className={`hb-plan ${left < 0 ? 'over' : ''}`} style={{ width: `${Math.min(100 - pct(used), pct(planned))}%` }} />
          </div>
          <div className="hours-row">
            <label>Used since August<input type="number" inputMode="decimal" min="0" step="0.5" value={draft ?? settings.usedHours ?? ''} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (draft !== null) { onUsed(draft === '' ? null : Math.max(0, Number(draft))); setDraft(null); } }} /></label>
            <div><strong>{hours(planned)}</strong><span>planned</span></div>
            <div className={left < 0 ? 'miss' : ''}><strong>{settings.usedHours === null ? '?' : hours(Math.abs(left))}</strong><span>{left < 0 ? 'hours over' : 'left'}</span></div>
          </div>
          <ul className="rules">
            <li className="yes"><strong>Two players at a time:</strong> coach them as much as you want.</li>
            <li className="yes"><strong>Open throwing, any number:</strong> coaches supervise only.</li>
            <li className="no">Teaching or running drills in open throwing with more than two, unless it comes out of the 10 hours.</li>
            <li className="no">Required attendance, invite-only sessions, or scrimmages against other schools.</li>
            <li className="must">Your AD OKs every session first, and it is announced to the whole school.</li>
          </ul>
        </>
      ) : (
        <>
          <p className="big-line"><strong>3 hours</strong> of practice a day, Monday to Saturday</p>
          <ul className="rules">
            <li className="yes">Full team coaching and required practice. First practice Feb 26, first game Mar 10.</li>
            <li className="no">Sunday practice.</li>
            <li className="no">Pitching three days in a row.</li>
            <li className="must">Each player needs 10 practice days before his first game, and only 6 count in a week.</li>
            <li className="must">Days school is closed need an OK from your AD and the district.</li>
            <li className="must">Varsity rest to Apr 1: 29 to 49 pitches 1 day, 50 to 70 two days, 71 to 88 three days. JV and freshman: 29 to 49 two days, 50 to 70 three days.</li>
          </ul>
        </>
      )}
      <p className="hint">IDHSAA 2026-27 rules 8-12-2 and 17, 2027 pitch count rules, and West Ada&rsquo;s 2023 athletics handbook.</p>
    </section>
  );
}

function DaysOut({ store }: { store: ScheduleStore }) {
  const { away, coaches, me, save } = store;
  const [form, setForm] = useState<Away | null>(null);
  return (
    <section className="panel">
      <h2>Days coaches are out</h2>
      {away.length > 0 && (
        <ul className="log-list">{away.map((a) => (
          <li key={a.id}><span>{awayLine(a)}</span><button className="btn ghost small" aria-label={`Remove ${awayLine(a)}`} onClick={() => void save([], [a.id])}>Remove</button></li>
        ))}</ul>
      )}
      {!form ? <button className="btn big" onClick={() => setForm({ id: newId(), who: me, from: '', to: '', freeBefore: '' })}>Add my days out</button> : (
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          void save([{ id: form.id, kind: 'away', data: { ...form, to: form.to && form.to >= form.from ? form.to : form.from } }]);
          setForm(null);
        }}>
          {coaches.length > 1 && <label>Coach<select value={form.who} onChange={(e) => setForm({ ...form, who: e.target.value })}>{coaches.map((c) => <option key={c}>{c}</option>)}</select></label>}
          <div className="two">
            <label>First day out<input type="date" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value, to: form.to || e.target.value })} required /></label>
            <label>Last day out<input type="date" min={form.from} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} required /></label>
          </div>
          <label>Free before (leave empty if out all day)<input type="time" value={form.freeBefore} onChange={(e) => setForm({ ...form, freeBefore: e.target.value })} /></label>
          <div className="row"><button className="btn primary">Save</button><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
    </section>
  );
}

function Who({ e, can, all }: { e: SchedEvent; can: string[]; all: string[] }) {
  const out = all.filter((c) => !can.includes(c));
  return (
    <span className="who">
      {e.lead && <span><strong>Runs it:</strong> {e.lead}</span>}
      {can.length > 0 && <span><strong>Can be there:</strong> {can.join(', ')}</span>}
      {out.length > 0 && <span className="who-out"><strong>Out:</strong> {out.join(', ')}</span>}
    </span>
  );
}

function CantToggle({ e, me, cant, save }: { e: SchedEvent; me: string; cant: Cant[]; save: ScheduleStore['save'] }) {
  const id = `c|${e.id}|${me}`.slice(0, 120);
  const no = cant.some((c) => c.event === e.id && c.who === me);
  return <button className="btn" aria-pressed={no} onClick={() => void (no ? save([], [id]) : save([{ id, kind: 'cant', data: { event: e.id, who: me } }]))}>{no ? 'I can make it' : 'I can\u2019t make it'}</button>;
}

const MODE: Record<Block['mode'], string> = { teach: 'Teach the group', open: 'Supervise only', team: '' };

function Blocks({ e }: { e: SchedEvent }) {
  let t = minutesOf(e.start);
  return (
    <ol className="blocks">
      {(e.blocks ?? []).map((b, i) => {
        const at = t === null ? '' : timeLine({ start: addMinutes('00:00', t), end: '', kind: 'open' });
        if (t !== null) t += b.min;
        return (
          <li key={i} className={`m-${b.mode}`}>
            <span className="block-when">{at || `${b.min} min`}{at && <small>{b.min} min</small>}</span>
            <span><strong>{b.title}</strong>{MODE[b.mode] && <span className="pill">{MODE[b.mode]}</span>}<br />{b.detail}</span>
          </li>
        );
      })}
    </ol>
  );
}

function EventForm({ e, coaches, onSave, onCancel, onDelete }: { e: SchedEvent; coaches: string[]; onSave: (e: SchedEvent) => void; onCancel: () => void; onDelete?: () => void }) {
  const [f, setF] = useState<SchedEvent>({ ...e, blocks: e.blocks ?? [] });
  const [sure, setSure] = useState(false);
  const set = (p: Partial<SchedEvent>) => setF({ ...f, ...p });
  const blocks = f.blocks ?? [];
  const offseason = f.kind === 'open' && f.date < FIRST_PRACTICE;
  const setBlock = (i: number, p: Partial<Block>) => set({ blocks: blocks.map((b, j) => (j === i ? { ...b, ...p } : b)) });
  const total = blocks.reduce((n, b) => n + (b.min || 0), 0);
  return (
    <form className="stack event-form" onSubmit={(ev) => {
      ev.preventDefault();
      const kept = blocks.filter((b) => b.title.trim()).map((b) => ({ ...b, mode: offseason ? (b.mode === 'teach' ? 'teach' : 'open') : 'team' } as Block));
      // The plan line on players' phones follows the throwing piece.
      const main = kept.find((b) => b.title === 'Throwing' || b.title === 'Mound work' || b.title === 'Light day');
      onSave({ ...f, title: f.title.trim(), blocks: kept, plan: main ? main.detail : f.plan, groupMin: offseason ? teachMinutes(kept) : 0, end: f.start && total ? addMinutes(f.start, total) : f.end, built: false, updatedAt: new Date().toISOString() });
    }}>
      <label>What<input value={f.title} onChange={(x) => set({ title: x.target.value })} required maxLength={80} /></label>
      <div className="two">
        <label>Date<input type="date" value={f.date} onChange={(x) => set({ date: x.target.value })} required /></label>
        <label>Start<input type="time" value={f.start} onChange={(x) => set({ start: x.target.value })} /></label>
        <label>Kind<select value={f.kind} onChange={(x) => set({ kind: x.target.value as SchedKind })}>{(Object.keys(KIND_LABEL) as SchedKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label>Team<select value={f.level} onChange={(x) => set({ level: x.target.value as SchedLevel })}>{['All', 'Varsity', 'JV', 'Freshman'].map((k) => <option key={k}>{k}</option>)}</select></label>
        <label>Place<input value={f.place} onChange={(x) => set({ place: x.target.value })} maxLength={80} /></label>
        <label>Who runs it<select value={f.lead ?? ''} onChange={(x) => set({ lead: x.target.value })}><option value="">Not picked</option>{coaches.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      {(f.kind === 'open' || f.kind === 'practice') && (
        <fieldset className="block-edit">
          <legend>The plan{total ? `, ${total} minutes` : ''}</legend>
          {blocks.map((b, i) => (
            <div key={i} className="block-row">
              <input type="number" inputMode="numeric" min="1" max="180" aria-label={`Part ${i + 1} minutes`} value={b.min || ''} onChange={(x) => setBlock(i, { min: Number(x.target.value) })} />
              <input aria-label={`Part ${i + 1} name`} value={b.title} onChange={(x) => setBlock(i, { title: x.target.value })} maxLength={60} />
              <button type="button" className="btn ghost small" aria-label={`Remove part ${i + 1}`} onClick={() => set({ blocks: blocks.filter((_, j) => j !== i) })}>&times;</button>
              <textarea rows={2} aria-label={`Part ${i + 1} details`} value={b.detail} onChange={(x) => setBlock(i, { detail: x.target.value })} maxLength={400} />
              {offseason && <label className="toggle"><input type="checkbox" checked={b.mode === 'teach'} onChange={(x) => setBlock(i, { mode: x.target.checked ? 'teach' : 'open' })} /> We teach the group (uses the 10 hours)</label>}
            </div>
          ))}
          <button type="button" className="btn small" onClick={() => set({ blocks: [...blocks, { min: 15, title: '', detail: '', mode: offseason ? 'open' : 'team' }] })}>Add a part</button>
        </fieldset>
      )}
      <label>Note for coaches only<textarea rows={2} value={f.coachNote} onChange={(x) => set({ coachNote: x.target.value })} maxLength={600} /></label>
      <div className="row">
        <button className="btn primary">Save</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        {onDelete && <button type="button" className="btn ghost danger-text" onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? 'Tap again to delete' : 'Delete'}</button>}
      </div>
    </form>
  );
}

function Sharing({ store, today, getClient }: { store: ScheduleStore; today: string; getClient: () => Promise<SupabaseClient> }) {
  const { settings, save, events, away } = store;
  const [msg, setMsg] = useState('');
  async function text() {
    const t = asText(forSharing(events, away), today);
    try {
      if (typeof navigator.share === 'function') await navigator.share({ text: t });
      else { await navigator.clipboard.writeText(t); setMsg('Copied.'); }
    } catch { /* share sheet closed */ }
  }
  return (
    <section className="panel">
      <h2>Players&rsquo; phones</h2>
      <p className="hint">{settings.live ? 'Players see this schedule, and changes show up on their own.' : 'Only coaches see this now.'} Coach notes and who is teaching stay with coaches.</p>
      <div className="row">
        <button className={`btn ${settings.live ? '' : 'primary'}`} onClick={async () => {
          const live = !settings.live;
          await save([{ id: 'settings', kind: 'settings', data: { ...settings, live } }]);
          if (!live) await getClient().then((sb) => hideFromPlayers(sb)).catch(() => setMsg('That didn\u2019t go through. Try again.'));
        }}>{settings.live ? 'Hide from players' : 'Show to players'}</button>
        <button className="btn" onClick={text}>Send as text</button>
      </div>
      {msg && <p className="ok" role="status">{msg}</p>}
    </section>
  );
}

function Builder({ store, today, first }: { store: ScheduleStore; today: string; first?: boolean }) {
  const { events, away, save } = store;
  const [s, setS] = useState(store.settings);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<BuildSettings>) => setS({ ...s, ...p });
  const go = async () => {
    setBusy(true);
    const next = { ...s, usedHours: store.settings.usedHours, live: store.settings.live };
    const { put, drop } = buildChanges(events, away, next, today);
    await save([{ id: 'settings', kind: 'settings', data: next }, ...put.map((e) => ({ id: e.id, kind: 'event' as const, data: e }))], drop);
    setBusy(false);
  };
  return (
    <details className="panel block" open={first}>
      <summary><h2>{first ? 'Build the schedule' : 'Practice times'}</h2><span className="hint">January 2 to state, with Meridian&rsquo;s posted games and a plan for every practice</span></summary>
      <div className="two">
        <label>Wednesday session 1<input type="time" value={s.wedStart1} onChange={(e) => set({ wedStart1: e.target.value })} /></label>
        <label>Wednesday session 2<input type="time" value={s.wedStart2} onChange={(e) => set({ wedStart2: e.target.value })} /></label>
        <label>Saturday<input type="time" value={s.satStart} onChange={(e) => set({ satStart: e.target.value })} /></label>
        <label>Weekdays from Feb 26<input type="time" value={s.weekdayStart} onChange={(e) => set({ weekdayStart: e.target.value })} /></label>
        <label>Offseason session, minutes<input type="number" inputMode="numeric" min="45" max="180" value={s.openMin || ''} onChange={(e) => set({ openMin: Number(e.target.value) })} /></label>
        <label>Season practice, minutes<input type="number" inputMode="numeric" min="75" max="180" value={s.practiceMin || ''} onChange={(e) => set({ practiceMin: Number(e.target.value) })} /></label>
        <label>Group teaching a day, minutes<input type="number" inputMode="numeric" min="0" max="120" value={s.groupMin} onChange={(e) => set({ groupMin: Number(e.target.value) })} /></label>
        <label>Practice place<input value={s.place} onChange={(e) => set({ place: e.target.value })} /></label>
      </div>
      <p className="hint">{first ? `${OWNER_NAME}\u2019s days out shape the plan, so add those first. Times can wait.` : 'Days any coach added or changed stay as they are.'}</p>
      <button className="btn primary big" disabled={busy} onClick={go}>{busy ? 'Building\u2026' : first ? 'Build the schedule' : 'Build again with these times'}</button>
    </details>
  );
}
