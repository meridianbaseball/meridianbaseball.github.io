import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { navigate } from '../components/common';
import { db, displayName } from '../db';
import { isPitcher, playsField } from '../lib/positions';
import type { SchedLevel } from '../lib/schedule';
import type { ScheduleStore } from '../lib/scheduleStore';
import { MAX_SQUADS, SIDES, dealRest, place, setCount, sideWord, squadKey, squadName, type Side, type Squad } from '../lib/squads';
import type { Athlete } from '../types';
import { WithSchedule } from './Schedule';

const TEAMS: Array<[SchedLevel, string]> = [['All', 'All teams together'], ['Varsity', 'Varsity'], ['JV', 'JV'], ['Freshman', 'Freshman']];
const go = (side: Side, team: string) => navigate(`/groups?side=${side}${team === 'All' ? '' : `&t=${team}`}`);

/** Standing hitting and pitching groups: how many, and who is in each. Every tap saves for all coaches. */
export function GroupsPage({ side: s, team: t }: { side: string | null; team: string | null }) {
  const side: Side = s === 'pitch' ? 'pitch' : 'hit';
  const team = TEAMS.find(([v]) => v === t)?.[0] ?? 'All';
  return (
    <div className="squads">
      <header className="page-head"><h1>Groups</h1></header>
      <div className="seg team-seg" role="group" aria-label="Which groups">
        {SIDES.map(([v, label]) => <button key={v} className={`seg-b ${side === v ? 'on' : ''}`} aria-pressed={side === v} onClick={() => go(v, team)}>{label}</button>)}
      </div>
      <label className="team-pick">Team<select value={team} onChange={(e) => go(side, e.target.value)}>{TEAMS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
      <WithSchedule>{(store) => <Editor key={squadKey(side, team)} store={store} side={side} team={team} />}</WithSchedule>
    </div>
  );
}

function Editor({ store, side, team }: { store: ScheduleStore; side: Side; team: SchedLevel }) {
  const athletes = useLiveQuery(() => db.athletes.toArray(), []);
  const [sure, setSure] = useState(false);
  if (!store.ready || !athletes) return <p className={store.error ? 'error' : 'hint'}>{store.error || 'Loading\u2026'}</p>;
  const key = squadKey(side, team);
  const groups = store.squads[key] ?? [];
  const save = (next: Squad[]) => { setSure(false); void store.save([{ id: `groups-${key}`, kind: 'groups', data: { groups: next } }]); };
  const all = athletes.filter((a) => !a.archived && !a.staff && (team === 'All' || a.level === team)).sort((a, b) => displayName(a).localeCompare(displayName(b)));
  const by = new Map(all.map((a) => [a.id, a]));
  const at = (id: string) => groups.findIndex((g) => g.ids.includes(id));
  const usual = (a: Athlete) => (side === 'hit' ? playsField(a) : isPitcher(a));
  const main = all.filter((a) => usual(a) || at(a.id) >= 0);
  const rest = all.filter((a) => !main.includes(a));
  const left = main.filter((a) => at(a.id) < 0);
  const word = sideWord(side).toLowerCase();
  const row = (a: Athlete) => (
    <li key={a.id}>
      <span>{displayName(a)}</span>
      <span className="chips roll">{groups.map((g, i) => <button key={i} type="button" className={`chip num ${at(a.id) === i ? 'on' : ''}`} aria-pressed={at(a.id) === i} aria-label={`${displayName(a)}, ${squadName(g, i)}`} onClick={() => save(place(groups, a.id, i))}>{i + 1}</button>)}</span>
    </li>
  );
  return (
    <>
      {store.error && <p className="error" role="alert">{store.error}</p>}
      <section className="panel" aria-label="How many">
        <div className="how-many">
          <strong>How many {word} groups</strong>
          <span className="stepper">
            <button className="btn" aria-label="One less group" disabled={!groups.length} onClick={() => save(setCount(groups, groups.length - 1))}>&minus;</button>
            <strong aria-live="polite">{groups.length}</strong>
            <button className="btn" aria-label="One more group" disabled={groups.length >= MAX_SQUADS} onClick={() => save(setCount(groups, groups.length + 1))}>+</button>
          </span>
        </div>
        {groups.length > 0 && (left.length > 0 || groups.some((g) => g.ids.length)) && (
          <div className="row">
            {left.length > 0 && <button className="btn primary" onClick={() => save(dealRest(groups, left.map((a) => a.id), new Set(by.keys())))}>{left.length === main.length ? 'Split everyone evenly' : `Split the other ${left.length} evenly`}</button>}
            {groups.some((g) => g.ids.length) && <button className="btn ghost" onClick={() => (sure ? save(groups.map((g) => ({ ...g, ids: [] }))) : setSure(true))}>{sure ? 'Tap again to empty them' : 'Start over'}</button>}
          </div>
        )}
      </section>
      {!all.length && <p className="hint">{team === 'All' ? 'Add players on the Roster tab first.' : `Nobody is on ${team} yet. Pick players under More, Varsity, JV and freshman.`}</p>}
      {groups.length > 0 && all.length > 0 && (
        <>
          <section className="panel" aria-label="Who is in which group">
            <h2>Tap a number to place him</h2>
            {left.length > 0 && <p className="hint">{left.length} not in a group</p>}
            {side === 'hit' && !all.some(playsField) && <p className="hint">No position players on the roster yet. Pitchers who hit are below.</p>}
            <ul className="log-list" aria-label="Players">{main.map(row)}</ul>
            {rest.length > 0 && <details className="more-rules"><summary>{side === 'hit' ? 'Add a pitcher who hits' : 'Add someone who isn\u2019t a pitcher'}</summary><ul className="log-list">{rest.map(row)}</ul></details>}
          </section>
          {groups.map((g, i) => {
            const who = g.ids.map((id) => by.get(id)).filter((a): a is Athlete => !!a);
            const edit = (p: Partial<Squad>) => save(groups.map((x, j) => (j === i ? { ...x, ...p } : x)));
            return (
              <section key={i} className="panel squad" aria-label={`Group ${i + 1}`}>
                <h2>{g.name.trim() && `${i + 1}. `}{squadName(g, i)}, {who.length} {who.length === 1 ? 'player' : 'players'}</h2>
                <p>{who.length ? who.map(displayName).join(', ') : <span className="hint">Nobody yet</span>}</p>
                <div className="two">
                  <NameField value={g.name} onSave={(name) => edit({ name })} />
                  <label>Coach<select value={g.lead} onChange={(e) => edit({ lead: e.target.value })}><option value="">Not picked</option>{[...new Set([...store.coaches, ...(g.lead ? [g.lead] : [])])].map((c) => <option key={c}>{c}</option>)}</select></label>
                </div>
              </section>
            );
          })}
          <button className="btn big" disabled={!groups.some((g) => g.ids.length)} onClick={() => navigate(`/schedule?groups=${key}`)}>Put these groups on the schedule</button>
          <p className="hint">{store.settings.live ? 'Each player sees his own group on his phone, never who else is in it.' : 'Players see their own group once you show them the schedule.'}</p>
        </>
      )}
    </>
  );
}

/** Saves when he leaves the box, not on every letter. */
function NameField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <label>Name, if you want one<input value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== value) onSave(v.trim()); }} maxLength={40} /></label>;
}
