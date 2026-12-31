import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hideFromPlayers, OWNER_NAME, type Cant, type ScheduleStore } from '../lib/scheduleStore';
import {
  FIRST_PRACTICE, SEASON_START, STATE_END, addMinutes, asText, awayLine, buildChanges, byTime, checks, clock, forSharing, giveTurns, isOut, minutesOf,
  timeLine, turnCount, type Away, type Block, type BuildSettings, type SchedEvent, type SchedKind, type SchedLevel,
} from '../lib/schedule';
import { PitchLimits, PitchRuleList } from './PitchLimits';
import { periodOn } from '../lib/pitchRules';
import { KIND_LABEL } from './ScheduleList';

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const newId = () => `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The schedule every coach edits. Same screen in the coach app and the coach view. */
export function SchedulePlanner({ store, today, getClient }: { store: ScheduleStore; today: string; getClient: () => Promise<SupabaseClient> }) {
  const { events, away, cant, settings, coaches, me, save } = store;
  const [month, setMonth] = useState(() => (today < SEASON_START ? SEASON_START : today > STATE_END ? STATE_END : today).slice(0, 7));
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [adding, setAdding] = useState<SchedEvent | null>(null);
  if (!store.ready) return <p className={store.error ? 'error' : 'hint'}>{store.error || 'Loading\u2026'}</p>;

  const sorted = [...events].sort(byTime);
  const canBe = (e: SchedEvent) => coaches.filter((c) => !cant.some((x) => x.event === e.id && x.who === c) && !away.some((a) => a.who === c && isOut(a, e)));
  const found = events.length ? checks(sorted, away) : [];
  const nobody = sorted.filter((e) => (e.kind === 'open' || e.kind === 'practice') && e.date >= today && !e.lead && !canBe(e).length);
  const inMonth = sorted.filter((e) => e.date.startsWith(month));
  const days = [...new Set(inMonth.map((e) => e.date))].map((d) => ({ d, list: inMonth.filter((e) => e.date === d) }));
  const todo = found.length + (nobody.length ? 1 : 0);

  return (
    <div className="planner">
      {store.error && <p className="error" role="alert">{store.error}</p>}
      <Allowed month={month} />
      <DaysOut store={store} />

      {!events.length ? <Builder store={store} today={today} first /> : (
        <>
          <div className="chips month-chips" role="group" aria-label="Month">
            {MONTHS.map((m) => <button key={m} className={`chip ${m === month ? 'on' : ''}`} aria-pressed={m === month} onClick={() => { setMonth(m); setOpenDay(null); setEdit(null); }}>{fmt(`${m}-01`, { month: 'short' })}</button>)}
          </div>
          <p className="hint">Tap a day for the full plan.</p>
          <ul className="day-list">
            {days.map(({ d, list }) => {
              const out = coaches.filter((c) => list.some((e) => e.kind !== 'date' && !canBe(e).includes(c)));
              const lessons = list.filter((e) => e.kind === 'lesson');
              const rest = list.filter((e) => e.kind !== 'lesson');
              const names = [...new Set(rest.map((e) => (e.kind === 'open' ? e.title.replace(/ \d$/, '') : e.title)))];
              const need = list.filter((e) => (e.kind === 'lesson' || e.kind === 'open') && !e.lead).length;
              return (
                <li key={d} className={`day k-${list.some((e) => e.kind === 'game') ? 'game' : list[0].kind}`}>
                  <button className="day-tap" aria-expanded={openDay === d} onClick={() => { setOpenDay(openDay === d ? null : d); setEdit(null); }}>
                    <span className="day-date">{fmt(d, { weekday: 'short' })}<strong>{Number(d.slice(8))}</strong></span>
                    <span className="day-main">
                      {rest.length > 0 && <strong>{names.join(', ')}</strong>}
                      {rest.map((e) => timeLine(e)).filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}
                      {lessons.length > 0 && <span><strong>Two at a time</strong>{lessons[0].start && `, ${clock(lessons[0].start).replace(/ [AP]M$/, '')} to ${clock(lessons[lessons.length - 1].end)}`}</span>}
                      {need > 0 && <span className="needs">{need} {need === 1 ? 'spot needs' : 'spots need'} a coach</span>}
                      {out.length > 0 && <span className="who-out">Out: {out.join(', ')}</span>}
                    </span>
                  </button>
                  {openDay === d && lessons.length > 0 && (
                    <div className="event-open">
                      <h3>Two at a time</h3>
                      <p className="rule-line">Teach all you want. Only these two players there.</p>
                      <p><strong>{lessons[0].title}.</strong> {lessons[0].plan}</p>
                      <ul className="turns">
                        {lessons.map((e, i) => (
                          <Lesson key={e.id} e={e} n={i + 1} me={me} coaches={coaches} pitchers={settings.pitchers} canBe={canBe(e)} save={save} />
                        ))}
                      </ul>
                    </div>
                  )}
                  {openDay === d && rest.map((e) => (edit === e.id ? (
                    <EventForm key={e.id} e={e} coaches={coaches} onSave={(x) => { void save([{ id: x.id, kind: 'event', data: x }]); setEdit(null); }} onCancel={() => setEdit(null)} onDelete={() => { void save([], [e.id]); setEdit(null); }} />
                  ) : (
                    <div key={e.id} className="event-open">
                      {rest.length + lessons.length > 1 && <h3>{e.title}{timeLine(e) && `, ${timeLine(e)}`}</h3>}
                      {(e.place || e.level !== 'All') && <p className="hint">{[e.level !== 'All' && e.level, e.place].filter(Boolean).join(' \u00b7 ')}</p>}
                      {e.kind === 'open' && <p className="rule-line">Coaches watch and keep it safe. No teaching and no running drills.</p>}
                      {(e.blocks ?? []).length > 0 ? (e.kind === 'open' ? <details className="more-rules"><summary>What players do on their own</summary><Blocks e={e} /></details> : <Blocks e={e} />) : e.plan && <p>{e.plan}</p>}
                      {e.kind !== 'date' && <Who e={e} can={canBe(e)} all={coaches} />}
                      {e.coachNote && <p className="coach-note">{e.coachNote}</p>}
                      <div className="row">
                        {(e.kind === 'open' || e.kind === 'practice') && me && <Take e={e} me={me} can={canBe(e).includes(me)} save={save} />}
                        {e.kind !== 'date' && me && <CantToggle e={e} me={me} cant={cant} save={save} />}
                        <button className="btn" onClick={() => setEdit(e.id)}>Edit</button>
                      </div>
                      {store.changedBy(e.id) && <p className="hint">Last change: {store.changedBy(e.id)}</p>}
                    </div>
                  )))}
                </li>
              );
            })}
          </ul>
          {!days.length && <p className="hint">Nothing this month.</p>}
          {adding ? (
            <section className="panel"><EventForm e={adding} coaches={coaches} onSave={(x) => { void save([{ id: x.id, kind: 'event', data: x }]); setMonth(x.date.slice(0, 7)); setOpenDay(x.date); setAdding(null); }} onCancel={() => setAdding(null)} /></section>
          ) : (
            <button className="btn big" onClick={() => {
              const d = today.startsWith(month) ? today : month === SEASON_START.slice(0, 7) ? SEASON_START : `${month}-01`;
              setAdding({ id: newId(), date: d, start: '', end: '', kind: d < FIRST_PRACTICE ? 'open' : 'practice', title: d < FIRST_PRACTICE ? 'Open throwing' : 'Practice', place: settings.place, level: 'All', plan: '', coachNote: '', groupMin: 0, blocks: [], built: false, updatedAt: '' });
            }}>Add a day</button>
          )}

          {todo > 0 && (
            <details className="panel block">
              <summary><h2>{todo} {todo === 1 ? 'thing' : 'things'} to sort out</h2></summary>
              <ul className="check-list">
                {nobody.length > 0 && <li className="fix">No coach can be there: {[...new Set(nobody.map((e) => fmt(e.date, { month: 'short', day: 'numeric' })))].join(', ')}.</li>}
                {found.map((c) => <li key={c.text} className={c.level}>{c.text}</li>)}
              </ul>
            </details>
          )}
          <Pitchers store={store} today={today} />
          <Sharing store={store} today={today} getClient={getClient} />
          <Builder store={store} today={today} />
        </>
      )}
    </div>
  );
}

const MONTHS = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05'];

/** The limits in three plain lines. Everything else is one tap away. */
function Allowed({ month }: { month: string }) {
  const season = month > FIRST_PRACTICE.slice(0, 7);
  return (
    <section className="panel allowed">
      <h2>What we&rsquo;re allowed {season ? 'in season' : 'before Feb 26'}</h2>
      {!season ? (
        <ul className="limits">
          <li><strong>One or two players:</strong> teach as much as you want.</li>
          <li><strong>Three or more:</strong> open throwing. Coaches only watch.</li>
          <li><strong>Team practice:</strong> not until Feb 26.</li>
        </ul>
      ) : (
        <ul className="limits">
          <li><strong>Practice:</strong> up to 3 hours a day. No Sundays.</li>
          <li><strong>Before his first game:</strong> each player needs 10 practice days. Only 6 count in a week.</li>
          <li><strong>Days school is closed:</strong> your AD and the district must OK it.</li>
        </ul>
      )}
      <details className="more-rules">
        <summary>All the rules</summary>
        {!season ? (
          <ul className="rules">
            <li className="must">Your AD OKs open throwing first, and it is announced to the whole school.</li>
            <li className="must">Coming is up to the player. Nobody can be required to come.</li>
            <li className="no">Teaching a pair while other players throw in the same place. More than two players there makes it open throwing.</li>
            <li className="no">Invite-only open throwing, or scrimmages against other schools.</li>
            <li className="yes">The state also allows 10 hours a school year of teaching skills to a bigger group. This plan uses none of it.</li>
          </ul>
        ) : (
          <>
          <ul className="rules">
            <li className="yes">Full team coaching and required practice. First practice Feb 26, first game Mar 10.</li>
          </ul>
          <h3>Pitch limits</h3>
          <PitchLimits key={month} start={periodOn(`${month}-15`)} />
          <PitchRuleList />
          </>
        )}
        <p className="hint">IDHSAA 2026-27 rules 8-12-2 and 17, 2027 pitch count rules, and West Ada&rsquo;s 2023 athletics handbook.</p>
      </details>
    </section>
  );
}

function Take({ e, me, can, save }: { e: SchedEvent; me: string; can: boolean; save: ScheduleStore['save'] }) {
  const mine = e.lead === me;
  if (e.lead && !mine) return null;
  return <button className={`btn ${mine ? '' : 'primary'}`} disabled={!mine && !can} onClick={() => void save([{ id: e.id, kind: 'event', data: { ...e, lead: mine ? '' : me, built: false } }])}>{mine ? 'Give it up' : can ? 'I\u2019ll take it' : 'You\u2019re out'}</button>;
}

/** One turn: a coach and one or two pitchers. */
function Lesson({ e, n, me, coaches, pitchers, canBe, save }: { e: SchedEvent; n: number; me: string; coaches: string[]; pitchers: string[]; canBe: string[]; save: ScheduleStore['save'] }) {
  const [f, setF] = useState<SchedEvent | null>(null);
  const who = e.players ?? [];
  if (f) {
    const pick = (i: number, v: string) => { const p = [f.players?.[0] ?? '', f.players?.[1] ?? '']; p[i] = v; setF({ ...f, players: p }); };
    const names = [...new Set([...pitchers, ...who])];
    return (
      <li>
        <form className="stack" onSubmit={(ev) => {
          ev.preventDefault();
          const long = (minutesOf(e.end) ?? 0) - (minutesOf(e.start) ?? 0);
          void save([{ id: f.id, kind: 'event', data: { ...f, players: [...new Set((f.players ?? []).filter(Boolean))], end: f.start ? addMinutes(f.start, long > 0 ? long : 20) : '', built: false } }]);
          setF(null);
        }}>
          <div className="two">
            {[0, 1].map((i) => <label key={i}>Pitcher {i + 1}<select value={f.players?.[i] ?? ''} onChange={(x) => pick(i, x.target.value)}><option value="">Open</option>{names.map((p) => <option key={p}>{p}</option>)}</select></label>)}
            <label>Coach<select value={f.lead ?? ''} onChange={(x) => setF({ ...f, lead: x.target.value })}><option value="">Not picked</option>{coaches.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Start<input type="time" value={f.start} onChange={(x) => setF({ ...f, start: x.target.value })} /></label>
          </div>
          <div className="row">
            <button className="btn primary">Save</button>
            <button type="button" className="btn ghost" onClick={() => setF(null)}>Cancel</button>
            <button type="button" className="btn ghost danger-text" onClick={() => void save([], [e.id])}>Delete</button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li>
      <div className="turn-who">
        <span className="hint">{e.start ? clock(e.start) : `Turn ${n}`}</span>
        <strong>{who.length ? who.join(' and ') : 'Open'}</strong>
        <span className={e.lead ? (canBe.includes(e.lead) ? '' : 'who-out') : 'needs'}>{e.lead ? `${e.lead}${canBe.includes(e.lead) ? '' : ' is out'}` : 'Needs a coach'}</span>
      </div>
      <div className="row">
        {me && <Take e={e} me={me} can={canBe.includes(me)} save={save} />}
        <button className="btn ghost small" aria-label={`Change turn ${n}`} onClick={() => setF(e)}>Change</button>
      </div>
    </li>
  );
}

/** Who takes turns, and how many each pitcher has. */
function Pitchers({ store, today }: { store: ScheduleStore; today: string }) {
  const { events, settings, save } = store;
  const [name, setName] = useState('');
  const count = turnCount(events, settings.pitchers);
  const keep = (pitchers: string[]) => ({ id: 'settings', kind: 'settings' as const, data: { ...settings, pitchers } });
  const row = (e: SchedEvent) => ({ id: e.id, kind: 'event' as const, data: e });
  return (
    <details className="panel block">
      <summary><h2>Whose turn it is</h2><span className="hint">{settings.pitchers.length ? `${settings.pitchers.length} pitchers take turns` : 'Add your pitchers and the app gives out turns'}</span></summary>
      {settings.pitchers.length > 0 && (
        <ul className="log-list">{settings.pitchers.map((p) => (
          <li key={p}><span>{p}, {count.get(p)} {count.get(p) === 1 ? 'turn' : 'turns'}</span><button className="btn ghost small" aria-label={`Remove ${p}`} onClick={() => {
            const left = settings.pitchers.filter((x) => x !== p);
            const cleared = events.map((e) => (e.kind === 'lesson' && e.date >= today && e.players?.includes(p) ? { ...e, players: e.players.filter((x) => x !== p) } : e));
            const next = new Map([...cleared.filter((e, i) => e !== events[i]), ...giveTurns(cleared, left, today)].map((e) => [e.id, e]));
            void save([keep(left), ...[...next.values()].map(row)]);
          }}>Remove</button></li>
        ))}</ul>
      )}
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        const add = name.split(/[,\n]/).map((x) => x.trim()).filter((x) => x && !settings.pitchers.includes(x));
        setName('');
        if (add.length) void save([keep([...settings.pitchers, ...new Set(add)])]);
      }}>
        <label>First name and last initial. Commas between names.<input value={name} onChange={(e) => setName(e.target.value)} maxLength={600} required /></label>
        <button className="btn">Add pitchers</button>
      </form>
      {settings.pitchers.length > 0 && <button className="btn primary big" onClick={() => {
        // Names a coach picked stay. The rest are dealt out again so everyone comes out even.
        const cleared = events.map((e) => (e.kind === 'lesson' && e.built && e.date >= today ? { ...e, players: [] } : e));
        void save(giveTurns(cleared, settings.pitchers, today).map(row));
      }}>Give out turns evenly</button>}
    </details>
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
            <span><strong>{b.title}</strong><br />{b.detail}</span>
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
      const kept = blocks.filter((b) => b.title.trim()).map((b) => ({ ...b, mode: offseason ? 'open' : 'team' } as Block));
      // The plan line on players' phones follows the throwing piece.
      const main = kept.find((b) => b.title === 'Throwing' || b.title === 'Mound work' || b.title === 'Light day');
      onSave({ ...f, title: f.title.trim(), blocks: kept, plan: main ? main.detail : f.plan, groupMin: 0, end: f.start && total ? addMinutes(f.start, total) : f.end, built: false, updatedAt: new Date().toISOString() });
    }}>
      <label>What<input value={f.title} onChange={(x) => set({ title: x.target.value })} required maxLength={80} /></label>
      <div className="two">
        <label>Date<input type="date" value={f.date} onChange={(x) => set({ date: x.target.value })} required /></label>
        <label>Start<input type="time" value={f.start} onChange={(x) => set({ start: x.target.value })} /></label>
        <label>Kind<select value={f.kind} onChange={(x) => set({ kind: x.target.value as SchedKind })}>{(Object.keys(KIND_LABEL) as SchedKind[]).filter((k) => k !== 'lesson').map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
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
    <details className="panel block">
      <summary><h2>Players&rsquo; phones</h2><span className="hint">{settings.live ? 'Players see the schedule' : 'Only coaches see it now'}</span></summary>
      <p className="hint">{settings.live ? 'Players see this schedule, and changes show up on their own.' : 'Only coaches see this now.'} Lessons, names and coach notes stay with coaches.</p>
      <div className="row">
        <button className={`btn ${settings.live ? '' : 'primary'}`} onClick={async () => {
          const live = !settings.live;
          await save([{ id: 'settings', kind: 'settings', data: { ...settings, live } }]);
          if (!live) await getClient().then((sb) => hideFromPlayers(sb)).catch(() => setMsg('That didn\u2019t go through. Try again.'));
        }}>{settings.live ? 'Hide from players' : 'Show to players'}</button>
        <button className="btn" onClick={text}>Send as text</button>
      </div>
      {msg && <p className="ok" role="status">{msg}</p>}
    </details>
  );
}

function Builder({ store, today, first }: { store: ScheduleStore; today: string; first?: boolean }) {
  const { events, away, save } = store;
  const [s, setS] = useState(store.settings);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<BuildSettings>) => setS({ ...s, ...p });
  const go = async () => {
    setBusy(true);
    const next = { ...s, pitchers: store.settings.pitchers, live: store.settings.live };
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
        <label>Open throwing, minutes<input type="number" inputMode="numeric" min="45" max="180" value={s.openMin || ''} onChange={(e) => set({ openMin: Number(e.target.value) })} /></label>
        <label>Season practice, minutes<input type="number" inputMode="numeric" min="75" max="180" value={s.practiceMin || ''} onChange={(e) => set({ practiceMin: Number(e.target.value) })} /></label>
        <label>Two-player turns a day<input type="number" inputMode="numeric" min="0" max="12" value={s.lessons} onChange={(e) => set({ lessons: Number(e.target.value) })} /></label>
        <label>Each turn, minutes<input type="number" inputMode="numeric" min="10" max="60" value={s.lessonMin || ''} onChange={(e) => set({ lessonMin: Number(e.target.value) })} /></label>
        <label>Practice place<input value={s.place} onChange={(e) => set({ place: e.target.value })} /></label>
      </div>
      <p className="hint">{first ? `${OWNER_NAME}\u2019s days out shape the plan, so add those first. Times can wait.` : 'Days any coach added or changed stay as they are.'}</p>
      <button className="btn primary big" disabled={busy} onClick={go}>{busy ? 'Building\u2026' : first ? 'Build the schedule' : 'Build again with these times'}</button>
    </details>
  );
}
