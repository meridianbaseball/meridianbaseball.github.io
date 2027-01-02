// The forms behind the schedule: games one at a time or pasted, practices that repeat, and player groups.
// Each one says what the rules allow as it is filled in, and says so before saving something they don't.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type ReactNode } from 'react';
import { db } from '../db';
import { playsField } from '../lib/positions';
import { SIDES, sideOf, sideWord, teamOf, type Side } from '../lib/squads';
import type { ScheduleStore } from '../lib/scheduleStore';
import {
  FIRST_PRACTICE, addMinutes, allIds, clock, dayProblems, isGroup, kindFor, minutesOf, timeLine, turnCount, weekday, whoOf, type Block, type SchedEvent, type SchedLevel, type Who,
} from '../lib/schedule';
import { autoTitle, freeAfter, gameDays, gameEvent, makeGroups, newGames, newId, parseGames, postedMissing, practiceDays, repeatDates, ruleLine } from '../lib/groups';

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
const dayName = (d: string) => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
const LEVELS: SchedLevel[] = ['Varsity', 'JV', 'Freshman'];
const lengthOf = (e: Pick<SchedEvent, 'start' | 'end'>) => { const a = minutesOf(e.start), b = minutesOf(e.end); return a !== null && b !== null && b > a ? b - a : 0; };

/** team: on that team's own page, so the form doesn't ask which team. level: the team picked on the Schedule page, to start from. */
interface FormProps { store: ScheduleStore; today: string; startDate: string; team?: SchedLevel; level?: SchedLevel; onAdd: (rows: SchedEvent[]) => void; onCancel: () => void }

function Choose<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="label">{label}</p>
      <div className="chips">{options.map(([v, text]) => <button key={v} type="button" className={`chip ${v === value ? 'on' : ''}`} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}</div>
    </div>
  );
}

/** Rule breaks that saving these would add, day by day. */
function newProblems(store: ScheduleStore, rows: SchedEvent[]): string[] {
  const ids = new Set(rows.map((e) => e.id));
  const have = store.events.filter((e) => !ids.has(e.id));
  const found = new Map<string, string[]>();
  for (const d of [...new Set(rows.map((e) => e.date))].filter(Boolean)) {
    const before = dayProblems(store.events.filter((e) => e.date === d), store.settings.pitchers);
    for (const t of dayProblems([...have, ...rows].filter((e) => e.date === d), store.settings.pitchers)) if (!before.includes(t)) found.set(t, [...(found.get(t) ?? []), fmt(d, { month: 'short', day: 'numeric' })]);
  }
  return [...found].map(([t, ds]) => `${t}: ${ds.length > 4 ? `${ds.slice(0, 4).join(', ')} and ${ds.length - 4} more` : ds.join(', ')}.`);
}

function SaveRow({ problems, label, onCancel, disabled, children }: { problems: string[]; label: string; onCancel: () => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <>
      {problems.map((t) => <p key={t} className="error" role="alert">{t}</p>)}
      <div className="row">
        <button className={`btn ${problems.length ? '' : 'primary'}`} disabled={disabled}>{problems.length ? `${label} anyway` : label}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        {children}
      </div>
    </>
  );
}

/** Tap a name to add him or take him out. A player in another group that day shows its time, and tapping moves him here. */
function PlayerPick({ names, picked, onChange, elsewhere }: { names: string[]; picked: string[]; onChange: (p: string[]) => void; elsewhere?: Map<string, string> }) {
  return (
    <div role="group" aria-label="Players">
      <p className="label">Players{picked.length > 0 && `, ${picked.length} picked`}</p>
      {!names.length && <p className="hint">Your roster shows up here once players are on it.</p>}
      <div className="chips names">
        {names.map((n) => {
          const on = picked.includes(n);
          return <button key={n} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onChange(on ? picked.filter((x) => x !== n) : [...picked, n])}>{n}{!on && elsewhere?.has(n) && <small> {elsewhere.get(n)}</small>}</button>;
        })}
      </div>
      {elsewhere && elsewhere.size > 0 && <p className="hint">A time means he is in that group now. Tap him to move him here.</p>}
    </div>
  );
}

/** Names for the groups on one side. Hitting offers everyone, since some pitchers hit, and starts from position players. */
function useNames(settings: ScheduleStore['settings'], part?: 'hit'): { names: string[]; usual: string[] } {
  const field = useLiveQuery(async () => new Set((await db.athletes.toArray()).filter(playsField).map((a) => a.id)), []);
  if (part !== 'hit') return { names: settings.pitchers, usual: settings.pitchers };
  const ids = allIds(settings);
  const names = Object.keys(ids).sort((a, b) => a.localeCompare(b));
  return { names, usual: names.filter((n) => field?.has(ids[n])) };
}

const DAYS: Array<[number, string]> = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat']];
interface Rep { on: boolean; days: number[]; until: string }
function Repeat({ rep, date, onChange }: { rep: Rep; date: string; onChange: (r: Rep) => void }) {
  return (
    <>
      <label className="toggle"><input type="checkbox" checked={rep.on} onChange={(x) => onChange({ ...rep, on: x.target.checked, days: rep.days.length || !date ? rep.days : [weekday(date)] })} /> Repeat every week</label>
      {rep.on && (
        <>
          <div className="chips" role="group" aria-label="Repeat on">{DAYS.map(([n, d]) => <button key={n} type="button" className={`chip ${rep.days.includes(n) ? 'on' : ''}`} aria-pressed={rep.days.includes(n)} onClick={() => onChange({ ...rep, days: rep.days.includes(n) ? rep.days.filter((x) => x !== n) : [...rep.days, n] })}>{d}</button>)}</div>
          <label>Last day<input type="date" min={date} value={rep.until} onChange={(x) => onChange({ ...rep, until: x.target.value })} required /></label>
          <p className="hint">Skips days that team has a game.</p>
        </>
      )}
    </>
  );
}
const datesOf = (rep: Rep, date: string, events: SchedEvent[], level: SchedLevel) => (rep.on && rep.until && date ? repeatDates(date, rep.days, rep.until, gameDays(events, level)) : [date]);

const blank = (date: string, place: string): SchedEvent => ({ id: newId(), date, start: '', end: '', kind: 'practice', title: '', place, level: 'All', plan: '', coachNote: '', groupMin: 0, blocks: [], who: 'team', players: [], built: false, updatedAt: '' });

export function PracticeForm({ store, startDate, team, level = 'All', onAdd, onCancel }: FormProps) {
  const [e] = useState(() => ({ ...blank(startDate, store.settings.place), level: team ?? level }));
  return <section className="panel"><h2>Add a practice</h2><PracticeFields e={e} store={store} team={team} adding onSave={(rows) => onAdd(rows)} onCancel={onCancel} /></section>;
}

function PracticeFields({ e, store, team, adding, onSave, onCancel, onDelete }: { e: SchedEvent; store: ScheduleStore; team?: SchedLevel; adding?: boolean; onSave: (rows: SchedEvent[]) => void; onCancel: () => void; onDelete?: (ids: string[]) => void }) {
  const { events, settings, coaches } = store;
  const auto = autoTitle(whoOf(e), e.kind, e.part);
  const [f, setF] = useState<SchedEvent>({ ...e, who: whoOf(e), players: e.players ?? [], blocks: e.blocks ?? [], title: e.title === auto ? '' : e.title });
  const [rep, setRep] = useState<Rep>({ on: false, days: [], until: '' });
  const set = (p: Partial<SchedEvent>) => setF({ ...f, ...p });
  const who = f.who as Who;
  const players = f.players ?? [];
  const blocks = f.blocks ?? [];
  const total = blocks.reduce((n, b) => n + (b.min || 0), 0);
  const end = f.start && total ? addMinutes(f.start, total) : f.end;
  const others = events.filter((x) => x.id !== f.id && x.date === f.date && isGroup(x) && x.part === f.part);
  const elsewhere = new Map(others.flatMap((x) => (x.players ?? []).map((p) => [p, x.start ? clock(x.start).replace(' ', '\u00a0') : 'another group'] as [string, string])));
  const setBlock = (i: number, p: Partial<Block>) => set({ blocks: blocks.map((b, j) => (j === i ? { ...b, ...p } : b)) });

  const kept = blocks.filter((b) => b.title.trim());
  // The plan line on players' phones follows the throwing piece.
  const main = kept.find((b) => b.title === 'Throwing' || b.title === 'Mound work' || b.title === 'Light day');
  const days = f.date ? practiceDays({ ...f, end, plan: main ? main.detail : f.plan, built: false }, datesOf(rep, f.date, events, f.level)).map((x) => ({ ...x, blocks: kept.map((b) => ({ ...b, mode: x.kind === 'practice' ? 'team' as const : 'open' as const })) })) : [];
  // Picked here means out of any other group that day.
  const moved = who !== 'picked' ? [] : days.flatMap((x) => events.filter((o) => o.id !== x.id && o.date === x.date && isGroup(o) && o.part === f.part && (o.players ?? []).some((p) => players.includes(p))).map((o) => {
    const left = (o.players ?? []).filter((p) => !players.includes(p));
    const kind = kindFor('picked', left.length, o.date);
    return { ...o, players: left, kind, title: o.title === autoTitle('picked', o.kind, o.part) ? autoTitle('picked', kind, o.part) : o.title, built: false };
  }));
  const rows = [...days, ...moved];
  const names = [...new Set([...useNames(settings, f.part).names, ...players])];
  const badTime = !!f.start && !!end && end <= f.start;
  return (
    <form className="stack event-form" onSubmit={(ev) => { ev.preventDefault(); const at = new Date().toISOString(); onSave(rows.map((x) => ({ ...x, updatedAt: at }))); }}>
      <Choose label="Who" value={who} options={([['team', 'Whole team'], ['pitchers', 'All pitchers'], ['picked', 'Pick players']] as Array<[Who, string]>).filter(([v]) => !team || v !== 'picked')} onChange={(v) => set({ who: v })} />
      {who !== 'picked' && !team && <Choose label="Team" value={f.level} options={[['All', 'All teams'], ...LEVELS.map((l) => [l, l] as [SchedLevel, string])]} onChange={(level) => set({ level })} />}
      {who === 'picked' && <Choose label="Kind" value={f.part ?? 'pitch'} options={[['pitch', 'Pitching'], ['hit', 'Hitting']] as Array<[Side, string]>} onChange={(v) => set({ part: v === 'hit' ? 'hit' : undefined })} />}
      {who === 'picked' && <PlayerPick names={names} picked={players} onChange={(p) => set({ players: p })} elsewhere={elsewhere} />}
      <label>Date<input type="date" value={f.date} onChange={(x) => set({ date: x.target.value })} required /></label>
      <div className="two">
        <label>Start<input type="time" value={f.start} onChange={(x) => set({ start: x.target.value, end: lengthOf(f) ? addMinutes(x.target.value, lengthOf(f)) : f.end })} /></label>
        <label>End<input type="time" value={end} disabled={total > 0 && !!f.start} onChange={(x) => set({ end: x.target.value })} /></label>
        <label>Place<input value={f.place} onChange={(x) => set({ place: x.target.value })} maxLength={80} /></label>
        <label>Who runs it<select value={f.lead ?? ''} onChange={(x) => set({ lead: x.target.value })}><option value="">Not picked</option>{coaches.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      {f.date && <p className="rule-line">{ruleLine(who, players.length, f.date, who === 'picked' ? f.part : undefined)}</p>}
      {!main && <label>What we&rsquo;re doing<textarea rows={2} value={f.plan} onChange={(x) => set({ plan: x.target.value })} maxLength={400} /></label>}
      {adding && <Repeat rep={rep} date={f.date} onChange={setRep} />}
      <details className="more-rules" open={!adding && blocks.length > 0}>
        <summary>More</summary>
        <div className="stack">
          <label>Name, if you want your own<input value={f.title} onChange={(x) => set({ title: x.target.value })} maxLength={80} /></label>
          <fieldset className="block-edit">
            <legend>Minute by minute{total ? `, ${total} minutes` : ''}</legend>
            {blocks.map((b, i) => (
              <div key={i} className="block-row">
                <input type="number" inputMode="numeric" min="1" max="180" aria-label={`Part ${i + 1} minutes`} value={b.min || ''} onChange={(x) => setBlock(i, { min: Number(x.target.value) })} />
                <input aria-label={`Part ${i + 1} name`} value={b.title} onChange={(x) => setBlock(i, { title: x.target.value })} maxLength={60} />
                <button type="button" className="btn ghost small" aria-label={`Remove part ${i + 1}`} onClick={() => set({ blocks: blocks.filter((_, j) => j !== i) })}>&times;</button>
                <textarea rows={2} aria-label={`Part ${i + 1} details`} value={b.detail} onChange={(x) => setBlock(i, { detail: x.target.value })} maxLength={400} />
              </div>
            ))}
            <button type="button" className="btn small" onClick={() => set({ blocks: [...blocks, { min: 15, title: '', detail: '', mode: 'team' }] })}>Add a part</button>
          </fieldset>
          <label>Note for coaches only<textarea rows={2} value={f.coachNote} onChange={(x) => set({ coachNote: x.target.value })} maxLength={600} /></label>
        </div>
      </details>
      {badTime && <p className="error" role="alert">The end is before the start.</p>}
      <SaveRow problems={newProblems(store, rows)} label={days.length > 1 ? `Save ${days.length} practices` : 'Save'} onCancel={onCancel} disabled={badTime || (who === 'picked' && adding && !players.length)}>
        {onDelete && <DeleteButtons e={e} events={events} onDelete={onDelete} />}
      </SaveRow>
    </form>
  );
}

function DeleteButtons({ e, events, onDelete }: { e: SchedEvent; events: SchedEvent[]; onDelete: (ids: string[]) => void }) {
  const [sure, setSure] = useState<'one' | 'later' | null>(null);
  const later = e.series ? events.filter((x) => x.series === e.series && x.date >= e.date).map((x) => x.id) : [];
  return (
    <>
      <button type="button" className="btn ghost danger-text" onClick={() => (sure === 'one' ? onDelete([e.id]) : setSure('one'))}>{sure === 'one' ? 'Tap again to delete' : 'Delete'}</button>
      {later.length > 1 && <button type="button" className="btn ghost danger-text" onClick={() => (sure === 'later' ? onDelete(later) : setSure('later'))}>{sure === 'later' ? `Tap again to delete ${later.length}` : 'Delete this and later ones'}</button>}
    </>
  );
}

/** Groups on a day: the standing ones as they are, or dealt out so turns come out even. from: standing groups to start with. */
export function GroupsForm({ store, startDate, onAdd, onCancel, from }: FormProps & { from?: string }) {
  const { events, settings, coaches, squads } = store;
  const filled = Object.keys(squads).filter((k) => squads[k].some((g) => g.ids.length)).sort();
  const [side, setSide] = useState<Side>(from ? sideOf(from) : 'pitch');
  const [use, setUse] = useState<string | null>(from ?? null);
  const [together, setTogether] = useState(false);
  const part = side === 'hit' ? 'hit' as const : undefined;
  const mine = filled.filter((k) => sideOf(k) === side);
  // Standing groups come first once a coach has set some up.
  const standing = use === 'deal' ? null : mine.includes(use ?? '') ? use : mine[0] ?? null;
  const { names, usual } = useNames(settings, part);
  const ids = allIds(settings);
  const fixed = standing ? squads[standing].map((g) => ({ name: g.name, lead: g.lead, players: names.concat(settings.pitchers).filter((n, i, a) => a.indexOf(n) === i && g.ids.includes(ids[n])) })) : undefined;
  const [date, setDate] = useState(startDate);
  const early = date < FIRST_PRACTICE;
  const [f, setF] = useState<{ start: string | null; minutes: number; size: number | null; groups: number | null; place: string; lead: string; plan: string }>({ start: null, minutes: 20, size: null, groups: null, place: settings.place, lead: '', plan: '' });
  const [picked, setPicked] = useState<string[] | null>(null);
  const [rep, setRep] = useState<Rep>({ on: false, days: [], until: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  // Until a coach types one, the start follows whatever is already on that day.
  // Standing groups in season start with that day's team practice, since they are part of it.
  const during = fixed && !early ? events.filter((e) => e.date === date && e.kind === 'practice' && whoOf(e) === 'team' && e.start).map((e) => e.start).sort()[0] : undefined;
  const start = f.start ?? during ?? freeAfter(events, date);
  const size = f.size ?? (early ? 2 : 4);
  const going = picked ? names.filter((n) => picked.includes(n)) : usual;
  const groups = f.groups ?? (early ? 3 : Math.max(1, Math.ceil(going.length / Math.max(1, size))));
  const rows = date && (fixed || (size > 0 && groups > 0)) && f.minutes > 0 ? makeGroups({ part, fixed, together, dates: datesOf(rep, date, events, 'All'), start, minutes: f.minutes, groups, size, place: f.place, lead: f.lead, plan: f.plan }, events, fixed ? fixed.flatMap((g) => g.players) : going) : [];
  const first = rows.filter((e) => e.date === date);
  const left = going.length - first.reduce((n, e) => n + (e.players?.length ?? 0), 0);
  const count = turnCount(events, side === 'hit' ? [] : names);
  const most = fixed ? Math.max(0, ...fixed.map((g) => g.players.length)) : size;
  const num = (x: string) => Math.max(0, Math.floor(Number(x)));
  return (
    <section className="panel">
      <h2>Make groups</h2>
      <form className="stack" onSubmit={(ev) => { ev.preventDefault(); onAdd(rows); }}>
        <Choose label="Kind" value={side} options={SIDES.map(([v, l]) => [v, l])} onChange={(v) => { setSide(v); setUse(null); setPicked(null); }} />
        {mine.length > 0 && <Choose label="Who goes together" value={standing ?? 'deal'} options={[...mine.map((k) => [k, teamOf(k) === 'All' ? `My ${sideWord(side).toLowerCase()} groups` : `${teamOf(k)} groups`] as [string, string]), ['deal', 'Deal them out']]} onChange={setUse} />}
        <Choose label="When" value={together ? 'same' : 'turns'} options={[['turns', 'One after another'], ['same', 'All at the same time']]} onChange={(v) => setTogether(v === 'same')} />
        <div className="two">
          <label>Date<input type="date" value={date} onChange={(x) => setDate(x.target.value)} required /></label>
          <label>First group starts<input type="time" value={start} onChange={(x) => set({ start: x.target.value })} /></label>
          {!fixed && <label>Players in each<input type="number" inputMode="numeric" min="1" max="30" value={size || ''} onChange={(x) => set({ size: num(x.target.value) })} required /></label>}
          <label>Minutes each<input type="number" inputMode="numeric" min="5" max="180" value={f.minutes || ''} onChange={(x) => set({ minutes: num(x.target.value) })} required /></label>
          {!fixed && <label>How many groups<input type="number" inputMode="numeric" min="1" max="20" value={groups || ''} onChange={(x) => set({ groups: num(x.target.value) })} required /></label>}
          <label>Coach<select value={f.lead} onChange={(x) => set({ lead: x.target.value })}><option value="">Not picked</option>{coaches.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Place<input value={f.place} onChange={(x) => set({ place: x.target.value })} maxLength={80} /></label>
        </div>
        {date && <p className="rule-line">{ruleLine('picked', most, date, part)}</p>}
        <label>What we&rsquo;re doing<textarea rows={2} value={f.plan} onChange={(x) => set({ plan: x.target.value })} maxLength={400} /></label>
        {!fixed && <details className="more-rules">
          <summary>Who can come, {going.length} of {names.length}</summary>
          <div className="row"><button type="button" className="btn small" onClick={() => setPicked(names)}>Everyone</button><button type="button" className="btn small" onClick={() => setPicked([])}>Nobody</button></div>
          <PlayerPick names={names} picked={going} onChange={setPicked} />
        </details>}
        <Repeat rep={rep} date={date} onChange={setRep} />
        {!names.length && <p className="hint">{side === 'hit' ? 'Add players on the Roster tab first.' : 'Add pitchers first, under Pitchers and groups at the bottom.'}</p>}
        {names.length > 0 && !first.length && <p className="hint">Nobody is free to put in a group that day.</p>}
        {first.length > 0 && (
          <div aria-label="Groups">
            <p className="label">{dayName(date)}</p>
            <ol className="group-list">{first.map((e) => <li key={e.id}><span className="hint">{timeLine(e)}</span>{fixed && <span className="hint">{e.title}{e.lead && `, ${e.lead}`}</span>}<strong>{e.players!.join(', ')}</strong></li>)}</ol>
            <p className="hint">{fixed ? '' : left > 0 ? `${left} not in a group that day. ` : ''}{!fixed && (Math.max(...count.values(), 0) > 0 || left > 0) ? 'Whoever has been in the fewest groups goes first. ' : ''}After you save, tap Change on a group to swap players.</p>
          </div>
        )}
        <SaveRow problems={newProblems(store, rows)} label={new Set(rows.map((e) => e.date)).size > 1 ? `Save ${rows.length} groups on ${new Set(rows.map((e) => e.date)).size} days` : 'Save groups'} onCancel={onCancel} disabled={!rows.length} />
      </form>
    </section>
  );
}

export function AddGames({ store, team, level: from = 'All', onAdd, onCancel }: FormProps) {
  const first = team ?? (from === 'All' ? 'Varsity' : from);
  const posted = postedMissing(store.events).filter((g) => !team || g.level === team);
  const [how, setHow] = useState<'one' | 'paste'>('one');
  const [level, setLevel] = useState<SchedLevel>(first);
  const [text, setText] = useState('');
  const read = parseGames(text, level);
  const fresh = newGames(read.games, store.events);
  return (
    <section className="panel">
      <h2>Add games</h2>
      {posted.length > 0 && (
        <>
          <button className="btn primary big" onClick={() => onAdd(posted)}>Put in the {posted.length} posted games</button>
          <p className="hint">{LEVELS.map((l) => [posted.filter((g) => g.level === l).length, l] as const).filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(' and ')}, from Meridian&rsquo;s MaxPreps page on Dec 16. Check them against yours.</p>
        </>
      )}
      <Choose label="Add your own" value={how} options={[['one', 'One game'], ['paste', 'Paste a list']]} onChange={setHow} />
      {how === 'one' ? <GameFields store={store} team={team} first={first} onSave={(g) => onAdd([g])} onCancel={onCancel} /> : (
        <form className="stack" onSubmit={(ev) => { ev.preventDefault(); onAdd(fresh); }}>
          {!team && <Choose label="Team" value={level} options={LEVELS.map((l) => [l, l])} onChange={setLevel} />}
          <label>One game on each line: date, time, vs or @, other team<textarea rows={6} value={text} onChange={(x) => setText(x.target.value)} /></label>
          {fresh.length > 0 && <ol className="group-list">{fresh.map((g) => <li key={g.id}><span className="hint">{dayName(g.date)}, {timeLine(g)}</span><strong>{g.title}</strong></li>)}</ol>}
          {read.games.length > fresh.length && <p className="hint">{read.games.length - fresh.length} already on the schedule.</p>}
          {read.unread.length > 0 && <p className="error" role="alert">Couldn&rsquo;t read: {read.unread.join('; ')}</p>}
          <SaveRow problems={newProblems(store, fresh)} label={fresh.length > 1 ? `Save ${fresh.length} games` : 'Save'} onCancel={onCancel} disabled={!fresh.length} />
        </form>
      )}
    </section>
  );
}

function GameFields({ e, store, team, first = 'Varsity', onSave, onCancel, onDelete }: { e?: SchedEvent; store: ScheduleStore; team?: SchedLevel; first?: SchedLevel; onSave: (g: SchedEvent) => void; onCancel: () => void; onDelete?: (ids: string[]) => void }) {
  const [f, setF] = useState(() => ({
    level: (e && e.level !== 'All' ? e.level : first) as SchedLevel, opp: e ? e.title.replace(/^(vs|at) /, '') : '', home: e ? !e.title.startsWith('at ') : true, date: e?.date ?? '', start: e?.start ?? '',
    place: e && e.place !== 'Home' && e.place !== 'Away' ? e.place : '', note: e?.coachNote ?? '',
  }));
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const [id] = useState(() => e?.id ?? newId());
  const g = { ...gameEvent(f), id };
  return (
    <form className="stack event-form" onSubmit={(ev) => { ev.preventDefault(); onSave(g); }}>
      {!team && <Choose label="Team" value={f.level} options={LEVELS.map((l) => [l, l])} onChange={(level) => set({ level })} />}
      <Choose label="Where" value={f.home ? 'home' : 'away'} options={[['home', 'Home'], ['away', 'Away']]} onChange={(v) => set({ home: v === 'home' })} />
      <label>Other team<input value={f.opp} onChange={(x) => set({ opp: x.target.value })} required maxLength={60} /></label>
      <div className="two">
        <label>Date<input type="date" value={f.date} onChange={(x) => set({ date: x.target.value })} required /></label>
        <label>Start<input type="time" value={f.start} onChange={(x) => set({ start: x.target.value })} /></label>
      </div>
      <label>Field, if it is not the usual one<input value={f.place} onChange={(x) => set({ place: x.target.value })} maxLength={80} /></label>
      <label>Note for coaches only<input value={f.note} onChange={(x) => set({ note: x.target.value })} maxLength={200} /></label>
      <SaveRow problems={f.date ? newProblems(store, [g]) : []} label="Save" onCancel={onCancel}>{e && onDelete && <DeleteButtons e={e} events={store.events} onDelete={onDelete} />}</SaveRow>
    </form>
  );
}

/** The right form for whatever was tapped. */
export function EditEvent({ e, store, onSave, onCancel, onDelete }: { e: SchedEvent; store: ScheduleStore; today: string; onSave: (e: SchedEvent, also?: SchedEvent[]) => void; onCancel: () => void; onDelete: (ids: string[]) => void }) {
  const [title, setTitle] = useState(e.title);
  const [date, setDate] = useState(e.date);
  if (e.kind === 'game') return <GameFields e={e} store={store} onSave={(g) => onSave(g)} onCancel={onCancel} onDelete={onDelete} />;
  if (e.kind === 'date') return (
    <form className="stack event-form" onSubmit={(ev) => { ev.preventDefault(); onSave({ ...e, title: title.trim(), date, built: false }); }}>
      <label>What<input value={title} onChange={(x) => setTitle(x.target.value)} required maxLength={80} /></label>
      <label>Date<input type="date" value={date} onChange={(x) => setDate(x.target.value)} required /></label>
      <SaveRow problems={[]} label="Save" onCancel={onCancel}><DeleteButtons e={e} events={store.events} onDelete={onDelete} /></SaveRow>
    </form>
  );
  return <PracticeFields e={e} store={store} onSave={([x, ...also]) => onSave(x, also)} onCancel={onCancel} onDelete={onDelete} />;
}
