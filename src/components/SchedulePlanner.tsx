import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hideFromPlayers, OWNER_NAME, type Cant, type ScheduleStore } from '../lib/scheduleStore';
import {
  FIRST_PRACTICE, SEASON_START, STATE_END, addMinutes, asText, awayLine, buildChanges, byTime, checks, clock, eventLabel, forSharing, giveTurns, isGroup, isOut, minutesOf, onTeam,
  timeLine, turnCount, whoOf, type Away, type BuildSettings, type SchedEvent, type SchedLevel,
} from '../lib/schedule';
import { autoTitle, newId } from '../lib/groups';
import { AddGames, EditEvent, GroupsForm, PracticeForm } from './ScheduleForms';

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });

type View = 'all' | 'game' | 'team' | 'pitchers' | 'hitters';
const VIEWS: Array<[View, string]> = [['all', 'All'], ['game', 'Games'], ['team', 'Team'], ['pitchers', 'Pitchers'], ['hitters', 'Hitters']];
const WHO_LABEL = { team: 'Whole team', pitchers: 'All pitchers', picked: 'Picked players' };
/** Pitchers go to team practice too, so their list has both. */
function inView(e: SchedEvent, v: View): boolean {
  if (v === 'all') return true;
  if (v === 'game') return e.kind === 'game';
  if (e.kind === 'game' || e.kind === 'date') return false;
  if (v === 'team') return whoOf(e) === 'team';
  return v === 'hitters' ? whoOf(e) === 'team' || e.part === 'hit' : e.part !== 'hit';
}
const span = (list: SchedEvent[]) => {
  const start = list.map((e) => e.start).filter(Boolean).sort()[0];
  const end = list.map((e) => e.end).filter(Boolean).sort().at(-1) ?? '';
  return start ? timeLine({ start, end, kind: 'practice' }) : '';
};

/** The schedule every coach edits. With a team, only that team's games and practices, and what is added goes to that team. */
export function SchedulePlanner({ store, today, getClient, team, groups: standing }: { store: ScheduleStore; today: string; getClient: () => Promise<SupabaseClient>; team?: SchedLevel; /** Standing groups to start the groups form from. */ groups?: string }) {
  const { events, away, cant, settings, coaches, me, save } = store;
  const [view, setView] = useState<View>(team ? 'game' : 'all');
  const [pick, setPick] = useState<SchedLevel>('All');
  const level = team ?? pick;
  const [month, setMonth] = useState(() => (today < SEASON_START ? SEASON_START : today > STATE_END ? STATE_END : today).slice(0, 7));
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [adding, setAdding] = useState<'game' | 'practice' | 'groups' | null>(standing ? 'groups' : null);
  if (!store.ready) return <p className={store.error ? 'error' : 'hint'}>{store.error || 'Loading\u2026'}</p>;

  const sorted = [...events].sort(byTime);
  const canBe = (e: SchedEvent) => coaches.filter((c) => !cant.some((x) => x.event === e.id && x.who === c) && !away.some((a) => a.who === c && isOut(a, e)));
  const found = events.length ? checks(sorted, away, settings.pitchers) : [];
  const nobody = sorted.filter((e) => (e.kind === 'open' || e.kind === 'practice') && e.date >= today && !e.lead && !canBe(e).length);
  const months = [...new Set([...MONTHS, ...events.map((e) => e.date.slice(0, 7))])].sort();
  // Games are few enough to read as one list. Everything else goes a month at a time.
  const shown = sorted.filter((e) => onTeam(e, level) && inView(e, view) && (view === 'game' || e.date.startsWith(month)));
  const days = [...new Set(shown.map((e) => e.date))].map((d) => ({ d, list: shown.filter((e) => e.date === d) }));
  const todo = found.length + (nobody.length ? 1 : 0);
  const put = (rows: SchedEvent[], drop: string[] = []) => void save(rows.map((e) => ({ id: e.id, kind: 'event' as const, data: e })), drop);
  const added = (rows: SchedEvent[]) => {
    if (!rows.length) return;
    put(rows);
    const first = [...rows].sort(byTime)[0];
    if (!rows.every((e) => inView(e, view))) setView('all');
    if (!rows.every((e) => onTeam(e, pick))) setPick('All');
    setMonth(first.date.slice(0, 7));
    setOpenDay(rows.length > 1 && first.kind === 'game' ? null : first.date);
    setEdit(null);
    setAdding(null);
  };
  const startDate = today.startsWith(month) ? today : month === SEASON_START.slice(0, 7) ? SEASON_START : `${month}-01`;
  const form = { store, today, startDate, team, level, onAdd: added, onCancel: () => setAdding(null) };

  return (
    <div className="planner">
      {store.error && <p className="error" role="alert">{store.error}</p>}
      {!team && (
        <label className="team-pick">Team<select value={pick} onChange={(e) => { setPick(e.target.value as SchedLevel); setOpenDay(null); setEdit(null); }}>{([['All', 'All teams'], ['Varsity', 'Varsity'], ['JV', 'JV'], ['Freshman', 'Freshman']] as const).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
      )}
      <div className="chips types" role="group" aria-label="Show">
        {VIEWS.map(([v, label]) => <button key={v} className={`chip ${v === view ? 'on' : ''}`} aria-pressed={v === view} onClick={() => { setView(v); setOpenDay(null); setEdit(null); }}>{label}</button>)}
      </div>
      <div className={`add-row ${team ? 'two-up' : ''}`}>
        {([['game', 'Add games'], ['practice', 'Add practice'], ['groups', 'Make groups']] as const).filter(([k]) => !team || k !== 'groups').map(([k, label]) => <button key={k} className={`btn ${adding === k ? 'primary' : ''}`} aria-expanded={adding === k} onClick={() => setAdding(adding === k ? null : k)}>{label}</button>)}
      </div>
      {adding === 'game' && <AddGames {...form} />}
      {adding === 'practice' && <PracticeForm {...form} />}
      {adding === 'groups' && <GroupsForm {...form} from={standing} />}

      {view !== 'game' && (
        <div className="chips month-chips" role="group" aria-label="Month">
          {months.map((m) => <button key={m} className={`chip ${m === month ? 'on' : ''}`} aria-pressed={m === month} onClick={() => { setMonth(m); setOpenDay(null); setEdit(null); }}>{fmt(`${m}-01`, { month: 'short' })}</button>)}
        </div>
      )}
      {!days.length && <p className="hint">{!events.some((e) => onTeam(e, level)) ? 'Nothing here yet. Add your games first, then your practices.' : view === 'game' ? 'No games yet.' : 'Nothing this month.'}</p>}
      {days.length > 0 && (
        <ul className="day-list">
          {days.map(({ d, list }) => {
            const groups = list.filter(isGroup);
            const rest = list.filter((e) => !isGroup(e));
            const names = [...new Set(rest.map((e) => (e.kind === 'open' ? e.title.replace(/ \d$/, '') : eventLabel(e))))];
            const need = list.filter((e) => (e.kind === 'lesson' || e.kind === 'open' || isGroup(e)) && !e.lead).length;
            const out = coaches.filter((c) => list.some((e) => e.kind !== 'date' && !canBe(e).includes(c)));
            const open = openDay === d;
            return (
              <li key={d} className={`day k-${list.some((e) => e.kind === 'game') ? 'game' : list[0].kind}`}>
                <button className="day-tap" aria-expanded={open} onClick={() => { setOpenDay(open ? null : d); setEdit(null); }}>
                  <span className="day-date">{fmt(d, view === 'game' ? { month: 'short' } : { weekday: 'short' })}<strong>{Number(d.slice(8))}</strong></span>
                  <span className="day-main">
                    {names.map((n) => {
                      const same = rest.filter((e) => (e.kind === 'open' ? e.title.replace(/ \d$/, '') : eventLabel(e)) === n);
                      return <span key={n}><strong>{n}</strong>{same.map(timeLine).filter(Boolean).map((t, i) => <span key={i} className="day-time">{t}</span>)}</span>;
                    })}
                    {groups.length > 0 && <span><strong>{groups.length === 1 ? (groups[0].players ?? []).join(', ') || 'One group' : `${groups.length} groups`}</strong><span className="day-time">{span(groups)}</span></span>}
                    {need > 0 && d >= today && <span className="needs">{need} {need === 1 ? 'spot needs' : 'spots need'} a coach</span>}
                    {out.length > 0 && <span className="who-out">Out: {out.join(', ')}</span>}
                  </span>
                </button>
                {open && rest.map((e) => (edit === e.id ? (
                  <EditEvent key={e.id} e={e} store={store} today={today} onSave={(x, also) => { put([x, ...(also ?? [])]); setEdit(null); setMonth(x.date.slice(0, 7)); setOpenDay(x.date); }} onCancel={() => setEdit(null)} onDelete={(ids) => { put([], ids); setEdit(null); }} />
                ) : (
                  <div key={e.id} className="event-open">
                    {list.length > 1 && <h3>{eventLabel(e)}{timeLine(e) && `, ${timeLine(e)}`}</h3>}
                    <p className="hint">{[e.kind !== 'game' && e.kind !== 'date' && WHO_LABEL[whoOf(e)], e.level !== 'All' && e.level, e.place].filter(Boolean).join(' \u00b7 ')}</p>
                    {e.kind === 'open' && <p className="rule-line">Coaches watch and keep it safe. No teaching and no running drills.</p>}
                    {(e.blocks ?? []).length > 0 ? <details className="more-rules"><summary>{e.kind === 'open' ? 'What players do on their own' : 'Pitchers\u2019 plan'}</summary><Blocks e={e} /></details> : e.plan && <p>{e.plan}</p>}
                    {e.kind !== 'date' && <Coming e={e} can={canBe(e)} all={coaches} />}
                    {e.coachNote && <p className="coach-note">{e.coachNote}</p>}
                    <div className="row">
                      {(e.kind === 'open' || e.kind === 'practice') && me && <Take e={e} me={me} can={canBe(e).includes(me)} save={save} />}
                      {e.kind !== 'date' && me && <CantToggle e={e} me={me} cant={cant} save={save} />}
                      <button className="btn" onClick={() => setEdit(e.id)}>Edit</button>
                    </div>
                    {store.changedBy(e.id) && <p className="hint">Last change: {store.changedBy(e.id)}</p>}
                  </div>
                )))}
                {open && groups.length > 0 && (
                  <div className="event-open">
                    <h3>Groups</h3>
                    {d < FIRST_PRACTICE && <p className="rule-line">{groups.every((e) => e.kind === 'lesson') ? 'Teach all you want. Only these players there.' : 'One or two players: teach all you want. Three or more: coaches only watch.'}</p>}
                    {groups[0].plan && groups.every((e) => e.plan === groups[0].plan) && <p>{groups[0].who ? '' : `${groups[0].title}. `}{groups[0].plan}</p>}
                    <ul className="turns">
                      {groups.map((e, i) => (edit === e.id ? (
                        <li key={e.id}><EditEvent e={e} store={store} today={today} onSave={(x, also) => { put([x, ...(also ?? [])]); setEdit(null); setMonth(x.date.slice(0, 7)); setOpenDay(x.date); }} onCancel={() => setEdit(null)} onDelete={(ids) => { put([], ids); setEdit(null); }} /></li>
                      ) : <Group key={e.id} e={e} n={i + 1} me={me} canBe={canBe(e)} save={save} onEdit={() => setEdit(e.id)} />))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!team && todo > 0 && (
        <details className="panel block">
          <summary><h2>{todo} {todo === 1 ? 'thing' : 'things'} to sort out</h2></summary>
          <ul className="check-list">
            {nobody.length > 0 && <li className="fix">No coach can be there: {[...new Set(nobody.map((e) => fmt(e.date, { month: 'short', day: 'numeric' })))].join(', ')}.</li>}
            {found.map((c) => <li key={c.text} className={c.level}>{c.text}</li>)}
          </ul>
        </details>
      )}
      {!team && <>
      {events.length > 0 && <Sharing store={store} today={today} getClient={getClient} />}
      <Allowed month={month} />
      <DaysOut store={store} />
      <Pitchers store={store} today={today} />
      <Builder store={store} today={today} first={!events.length} />
      </>}
    </div>
  );
}

const MONTHS = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05'];

/** The limits in three plain lines. Everything else is one tap away. */
function Allowed({ month }: { month: string }) {
  const season = month > FIRST_PRACTICE.slice(0, 7);
  return (
    <details className="panel block allowed">
      <summary><h2>What we&rsquo;re allowed {season ? 'in season' : 'before Feb 26'}</h2><span className="hint">{season ? 'Up to 3 hours a day, no Sundays' : 'Teach two at a time. Three or more, coaches only watch'}</span></summary>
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
          <ul className="rules">
            <li className="yes">Full team coaching and required practice. First practice Feb 26, first game Mar 10.</li>
            <li className="no">Pitching three days in a row.</li>
            <li className="must">Varsity rest to Apr 1: 29 to 49 pitches 1 day, 50 to 70 two days, 71 to 88 three days. JV and freshman: 29 to 49 two days, 50 to 70 three days.</li>
          </ul>
        )}
        <p className="hint">IDHSAA 2026-27 rules 8-12-2 and 17, 2027 pitch count rules, and West Ada&rsquo;s 2023 athletics handbook.</p>
      </details>
    </details>
  );
}

function Take({ e, me, can, save }: { e: SchedEvent; me: string; can: boolean; save: ScheduleStore['save'] }) {
  const mine = e.lead === me;
  if (e.lead && !mine) return null;
  return <button className={`btn ${mine ? '' : 'primary'}`} disabled={!mine && !can} onClick={() => void save([{ id: e.id, kind: 'event', data: { ...e, lead: mine ? '' : me, built: false } }])}>{mine ? 'Give it up' : can ? 'I\u2019ll take it' : 'You\u2019re out'}</button>;
}

const squadTitled = (e: SchedEvent) => e.title !== autoTitle('picked', e.kind, e.part) && !!e.who;

/** One group: when, who, and which coach. */
function Group({ e, n, me, canBe, save, onEdit }: { e: SchedEvent; n: number; me: string; canBe: string[]; save: ScheduleStore['save']; onEdit: () => void }) {
  const who = e.players ?? [];
  return (
    <li>
      <div className="turn-who">
        <span className="hint">{(e.part === 'hit' || squadTitled(e)) && `${e.title}, `}{e.start ? timeLine(e) : `Group ${n}`}{e.place && `, ${e.place}`}</span>
        <strong>{who.length ? who.join(', ') : 'Nobody yet'}</strong>
        <span className={e.lead ? (canBe.includes(e.lead) ? '' : 'who-out') : 'needs'}>{e.lead ? `${e.lead}${canBe.includes(e.lead) ? '' : ' is out'}` : 'Needs a coach'}</span>
      </div>
      <div className="row">
        {me && <Take e={e} me={me} can={canBe.includes(me)} save={save} />}
        <button className="btn ghost small" aria-label={`Change group ${n}`} onClick={onEdit}>Change</button>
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
      <summary><h2>Pitchers and groups</h2><span className="hint">{settings.pitchers.length ? `${settings.pitchers.length} pitchers, and how many groups each has been in` : 'Pitchers on your roster show up here'}</span></summary>
      {settings.pitchers.length > 0 && (
        <ul className="log-list">{settings.pitchers.map((p) => (
          <li key={p}><span>{p}, {count.get(p)} {count.get(p) === 1 ? 'group' : 'groups'}</span><button className="btn ghost small" aria-label={`Remove ${p}`} onClick={() => {
            const left = settings.pitchers.filter((x) => x !== p);
            const cleared = events.map((e) => (e.date >= today && e.players?.includes(p) ? { ...e, players: e.players.filter((x) => x !== p) } : e));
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
      {events.some((e) => e.kind === 'lesson' && e.built && e.date >= today) && settings.pitchers.length > 0 && <button className="btn big" onClick={() => {
        // Names a coach picked stay. The rest are dealt out again so everyone comes out even.
        const cleared = events.map((e) => (e.kind === 'lesson' && e.built && e.date >= today ? { ...e, players: [] } : e));
        void save(giveTurns(cleared, settings.pitchers, today).map(row));
      }}>Deal the two-player groups out evenly</button>}
    </details>
  );
}

function DaysOut({ store }: { store: ScheduleStore }) {
  const { away, coaches, me, save } = store;
  const [form, setForm] = useState<Away | null>(null);
  return (
    <details className="panel block">
      <summary><h2>Days coaches are out</h2><span className="hint">{away.length ? `${away.length} on the list` : 'None yet'}</span></summary>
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
    </details>
  );
}

function Coming({ e, can, all }: { e: SchedEvent; can: string[]; all: string[] }) {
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
    <details className="panel block" open={!settings.live}>
      <summary><h2>Players&rsquo; phones</h2><span className="hint">{settings.live ? 'Players see the schedule' : 'Only coaches see it now'}</span></summary>
      <p className="hint">{settings.live && 'Changes show up on their own. '}Each player sees his own group times. Names and coach notes stay with coaches.</p>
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

function Builder({ store, today, first }: { store: ScheduleStore; today: string; first: boolean }) {
  const { events, away, save } = store;
  const [s, setS] = useState(store.settings);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<BuildSettings>) => setS({ ...s, ...p });
  const go = async () => {
    setBusy(true);
    const next = { ...s, pitchers: store.settings.pitchers, live: store.settings.live, ids: store.settings.ids };
    const { put, drop } = buildChanges(events, away, next, today);
    await save([{ id: 'settings', kind: 'settings', data: next }, ...put.map((e) => ({ id: e.id, kind: 'event' as const, data: e }))], drop);
    setBusy(false);
  };
  return (
    <details className="panel block">
      <summary><h2>Fill in the season for me</h2><span className="hint">Practices from January 2 to state, two-player groups and the posted games</span></summary>
      <div className="two">
        <label>Wednesday session 1<input type="time" value={s.wedStart1} onChange={(e) => set({ wedStart1: e.target.value })} /></label>
        <label>Wednesday session 2<input type="time" value={s.wedStart2} onChange={(e) => set({ wedStart2: e.target.value })} /></label>
        <label>Saturday<input type="time" value={s.satStart} onChange={(e) => set({ satStart: e.target.value })} /></label>
        <label>Weekdays from Feb 26<input type="time" value={s.weekdayStart} onChange={(e) => set({ weekdayStart: e.target.value })} /></label>
        <label>Open throwing, minutes<input type="number" inputMode="numeric" min="45" max="180" value={s.openMin || ''} onChange={(e) => set({ openMin: Number(e.target.value) })} /></label>
        <label>Season practice, minutes<input type="number" inputMode="numeric" min="75" max="180" value={s.practiceMin || ''} onChange={(e) => set({ practiceMin: Number(e.target.value) })} /></label>
        <label>Two-player groups a day<input type="number" inputMode="numeric" min="0" max="12" value={s.lessons} onChange={(e) => set({ lessons: Number(e.target.value) })} /></label>
        <label>Each group, minutes<input type="number" inputMode="numeric" min="10" max="60" value={s.lessonMin || ''} onChange={(e) => set({ lessonMin: Number(e.target.value) })} /></label>
        <label>Practice place<input value={s.place} onChange={(e) => set({ place: e.target.value })} /></label>
      </div>
      <p className="hint">{first ? `${OWNER_NAME}\u2019s days out shape the plan, so add those first. Times can wait.` : 'Days any coach added or changed stay as they are.'}</p>
      <button className="btn primary big" disabled={busy} onClick={go}>{busy ? 'Filling in\u2026' : first ? 'Fill in the season' : 'Fill in again with these times'}</button>
    </details>
  );
}
