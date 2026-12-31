// Gameday: who can pitch and how many, and who is playing where. The same screen for the pitching coach and the other coaches.
import { useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useTopOn } from './common';
import { prettyDate } from '../lib/bullpen';
import {
  FIELD, SPOT_NAME, available, defaultGame, emptyLineup, gamesFrom, lastLineup, roleOf, setSpot, thrownBy,
  type Available, type Game, type Lineup, type Man, type Spot,
} from '../lib/gameday';
import type { GdPlayer, TeamArms } from '../lib/gamedayServer';
import { useGameday, useTeamArms, type GamedayStore } from '../lib/gamedayStore';
import { clock, type SchedEvent } from '../lib/schedule';

const ROLE_ORDER = { Starter: 0, Closer: 1, Reliever: 2 };
interface Row { p: GdPlayer; a: Available; role: keyof typeof ROLE_ORDER | null; here: boolean }

export function CoachGameday({ events, today, getClient }: { events: readonly SchedEvent[]; today: string; getClient: () => Promise<SupabaseClient> }) {
  const { team, error } = useTeamArms(getClient, today);
  const store = useGameday(getClient);
  return <>{error && <p className="error">{error}</p>}{team ? <Gameday team={team} store={store} events={events} today={today} /> : !error && <p className="hint">Loading&hellip;</p>}</>;
}

export function Gameday({ team, store, events, today }: { team: TeamArms; store: GamedayStore; events: readonly SchedEvent[]; today: string }) {
  const games = useMemo(() => gamesFrom(events), [events]);
  const [key, setKey] = useState<string | null>(null);
  const [view, setView] = useState<'pitchers' | 'lineup'>('pitchers');
  const game = games.find((g) => g.key === key) ?? defaultGame(games, today);
  const lineup = store.lineups.find((l) => l.game === game?.key) ?? null;

  const rows = useMemo<Row[]>(() => !game ? [] : team.players.filter((p) => p.pitcher).map((p) => {
    const spot = roleOf(team.depth, p.id);
    const thrown = thrownBy(p.id, store.counts, team.pitches, team.other);
    return { p, role: spot?.role ?? null, here: spot?.team === game.level, a: available({ who: p.id, game, today, counts: store.counts, thrown, arm: team.arms.get(p.id)! }) };
  }), [game, team, store.counts, today]);

  if (!game) return <p className="hint">No games on the schedule yet.</p>;
  return (
    <>
      <label className="gd-game">Game
        <select value={game.key} onChange={(e) => setKey(e.target.value)}>
          {games.map((g) => <option key={g.key} value={g.key}>{g.date === today ? 'Today' : prettyDate(g.date)}{g.start ? `, ${clock(g.start)}` : ''}: {g.level} {g.title}</option>)}
        </select>
      </label>
      <div className="seg" role="group" aria-label="View">
        <button className={`seg-b ${view === 'pitchers' ? 'on' : ''}`} aria-pressed={view === 'pitchers'} onClick={() => setView('pitchers')}>Pitches left</button>
        <button className={`seg-b ${view === 'lineup' ? 'on' : ''}`} aria-pressed={view === 'lineup'} onClick={() => setView('lineup')}>Lineup</button>
      </div>
      {store.error && store.unsent > 0 && <p className="error" role="status">{store.error}</p>}
      {view === 'pitchers'
        ? <Pitchers key={game.key} rows={rows} game={game} today={today} store={store} />
        : <LineupView key={game.key} rows={rows} game={game} players={team.players} store={store} lineup={lineup} />}
    </>
  );
}

const byLeft = (x: Row, y: Row) => y.a.left - x.a.left || x.p.name.localeCompare(y.p.name);

function Pitchers({ rows, game, today, store }: { rows: Row[]; game: Game; today: string; store: GamedayStore }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!rows.length) return <p className="hint">No pitchers on the roster yet.</p>;
  // With no depth chart for this level, everyone is listed together.
  const staff = rows.some((r) => r.here) ? rows.filter((r) => r.here || r.a.now > 0) : rows;
  const others = rows.filter((r) => !staff.includes(r));
  const list = (rs: Row[]) => <ul className="plist">{rs.map((r) => <PitcherRow key={r.p.id} r={r} open={open === r.p.id} onOpen={() => setOpen(open === r.p.id ? null : r.p.id)} game={game} today={today} store={store} />)}</ul>;
  const split = (rs: Row[], of = '') => {
    const ready = rs.filter((r) => r.a.state === 'ready').sort(byLeft);
    const ask = rs.filter((r) => r.a.state === 'ask');
    const no = rs.filter((r) => r.a.state === 'no');
    return (
      <>
        {ready.length > 0 && <section className="panel" aria-label={`Available${of}`}><h2>Available</h2>{list(ready)}</section>}
        {ask.length > 0 && <section className="panel" aria-label={`Ask him first${of}`}><h2>Ask him first</h2>{list(ask)}</section>}
        {no.length > 0 && <section className="panel" aria-label={`Not available${of}`}><h2>Not available</h2>{list(no)}</section>}
      </>
    );
  };
  return (
    <>
      {split(staff)}
      {others.length > 0 && (
        <details className="panel fold"><summary><span className="fold-title">Other pitchers</span><span className="fold-value">{others.filter((r) => r.a.state === 'ready').length} available</span></summary><div className="fold-body">{split(others, ', other pitchers')}</div></details>
      )}
      <details className="panel fold"><summary><span className="fold-title">How the number works</span></summary><div className="fold-body">
        <p>It is the smaller of two numbers. <strong>Idaho</strong> is the state limit for the day, less what he threw today, and 100 over two days (60 for JV and freshman). <strong>His arm</strong> is the most he has thrown off a mound in one day in the last 14 days, one step up, less today and yesterday. A step is 5 pitches under 35 and 10 from there.</p>
        <p>Idaho&rsquo;s rest days count game pitches. The state sheet does not say if bullpens count, so resting a big bullpen the same way is our own rule. The arm number is our rule too, not a tested one.</p>
        <p>Soreness, a hold or the athletic trainer&rsquo;s program makes him not available at any count.</p>
        <p>Only a starter can finish a batter at the daily limit. Nobody can at the two-day limit. Breaking a pitch rule forfeits the game. The home team reports counts to PitchKount by noon the next day.</p>
      </div></details>
    </>
  );
}

function PitcherRow({ r, open, onOpen, game, today, store }: { r: Row; open: boolean; onOpen: () => void; game: Game; today: string; store: GamedayStore }) {
  const { p, a } = r;
  const set = (n: number) => store.setCount({ game: game.key, date: game.date, level: game.level, who: p.id, n: Math.max(0, Math.min(150, n)) });
  return (
    <li>
      <button className="gd-row" onClick={onOpen} aria-expanded={open}>
        <span className={`gd-left ${a.state}`}>{a.state === 'ready' ? a.left : a.state === 'ask' ? '?' : '0'}</span>
        <span className="pname">
          <strong>{p.name}</strong>
          <span className="hint">{a.why}</span>
          <span className="depth-tags">
            {r.role && r.here && <span className="pill">{r.role}</span>}
            {a.now > 0 && <span className="pill ok">{a.now} thrown</span>}
            {a.noCheckIn && a.state !== 'no' && <span className="pill warn">No arm check-in yet</span>}
          </span>
        </span>
      </button>
      {open && (
        <div className="gd-more">
          {game.date > today ? <p className="hint">You can enter his pitches on game day.</p> : (
            <div className="gd-count" role="group" aria-label={`Pitches ${p.name} threw this game`}>
              <span>Thrown this game</span>
              <button className="btn" aria-label="One less" disabled={!a.now} onClick={() => set(a.now - 1)}>&minus;</button>
              <Num value={a.now} onSave={set} label={`${p.name} pitches this game`} />
              <button className="btn" aria-label="One more" onClick={() => set(a.now + 1)}>+1</button>
              <button className="btn" aria-label="Five more" onClick={() => set(a.now + 5)}>+5</button>
            </div>
          )}
          <dl className="gd-lines">
            <div><dt>Idaho leaves him</dt><dd>{a.idaho}</dd></div>
            <div><dt>His arm leaves him</dt><dd>{a.arm ?? 'No record'}</dd></div>
            {a.lines.map((l) => <div key={l.label} className="sub"><dt>{l.label}</dt><dd>{l.value}</dd></div>)}
          </dl>
          {a.state !== 'no' || a.now > 0 ? a.next.map((n) => <p key={n} className="hint">{n}</p>) : null}
        </div>
      )}
    </li>
  );
}

/** A total typed after an inning. Saves when he leaves the box, so half-typed numbers never count. */
function Num({ value, onSave, label }: { value: number; onSave: (n: number) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => { if (text !== null && text !== '' && Number(text) !== value) onSave(Number(text)); setText(null); };
  return <input inputMode="numeric" aria-label={label} value={text ?? String(value)} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 3))} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

// ---------------------------------------------------------------------------

/** Players entered only as an infielder or outfielder. */
const GROUP: Partial<Record<Where, string>> = { '1B': 'IF', '2B': 'IF', '3B': 'IF', SS: 'IF', LF: 'OF', CF: 'OF', RF: 'OF' };
type Where = Spot | 'starter' | 'closer';

function LineupView({ rows, game, players, store, lineup }: { rows: Row[]; game: Game; players: GdPlayer[]; store: GamedayStore; lineup: Lineup | null }) {
  const [picking, setPicking] = useState<Where | null>(null);
  useTopOn(picking);
  const l = lineup ?? emptyLineup(game);
  const nameOf = (m: Man | null | undefined) => (m ? (m.id && players.find((p) => p.id === m.id)?.name) || m.name : '');
  const edit = (where: Where, man: Man | null) => { store.editLineup(game.key, (now) => setSpot(now ?? emptyLineup(game), where, man)); setPicking(null); };
  const chartCloser = rows.find((r) => r.here && r.role === 'Closer');
  const closer = l.closer === undefined ? (chartCloser ? { id: chartCloser.p.id, name: chartCloser.p.name } : null) : l.closer;
  const rowOf = (m: Man | null | undefined) => (m?.id ? rows.find((r) => r.p.id === m.id) : undefined);
  const last = lineup && Object.keys(lineup.spots).some((s) => s !== 'P') ? null : lastLineup(store.lineups, game);

  if (picking) return <PickMan where={picking} rows={rows} players={players} lineup={{ ...l, closer }} lineups={store.lineups} onPick={(m) => edit(picking, m)} onCancel={() => setPicking(null)} />;

  const staff = rows.some((r) => r.here) ? rows.filter((r) => r.here) : rows;
  const pen = staff.filter((r) => r.p.id !== l.starter?.id && r.p.id !== closer?.id && r.p.id !== l.spots.P?.id);
  const up = pen.filter((r) => r.a.state === 'ready').sort((x, y) => Number(x.role === 'Starter') - Number(y.role === 'Starter') || byLeft(x, y));
  const Arm = ({ where, man }: { where: 'starter' | 'closer'; man: Man | null }) => (
    <button className="gd-arm" onClick={() => setPicking(where)} aria-label={`${SPOT_NAME[where]}: ${nameOf(man) || 'open'}`}>
      <span className="hint">{SPOT_NAME[where]}</span>
      <strong>{nameOf(man) || 'Pick'}</strong>
      <Left r={rowOf(man)} />
    </button>
  );
  return (
    <>
      {last && <button className="btn big" onClick={() => store.editLineup(game.key, (now) => ({ ...last, starter: now?.starter ?? null, ...(now && 'closer' in now && { closer: now.closer }), spots: { ...last.spots, ...now?.spots } }))}>Start from the last {game.level} lineup</button>}
      <div className="gd-field" role="group" aria-label="Positions">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M50 96 L0 42 Q50 -34 100 42 Z" className="gd-grass" /><path d="M50 88 L74 62 L50 40 L26 62 Z" className="gd-dirt" /></svg>
        {FIELD.filter((s) => s !== 'DH').map((s) => (
          <button key={s} className={`gd-spot at-${s} ${l.spots[s] ? 'on' : ''}`} onClick={() => setPicking(s)} aria-label={`${SPOT_NAME[s]}: ${nameOf(l.spots[s]) || 'open'}`}>
            <span>{s}</span>{l.spots[s] && <strong>{nameOf(l.spots[s])}</strong>}
          </button>
        ))}
      </div>
      <button className={`gd-dh ${l.spots.DH ? 'on' : ''}`} onClick={() => setPicking('DH')} aria-label={`${SPOT_NAME.DH}: ${nameOf(l.spots.DH) || 'open'}`}><span>DH</span> <strong>{nameOf(l.spots.DH) || 'Pick'}</strong></button>
      <section className="panel" aria-label="Pitching">
        <h2>Pitching</h2>
        <div className="gd-arms"><Arm where="starter" man={l.starter} /><Arm where="closer" man={closer} /></div>
        <h3 className="trend-h">Bullpen</h3>
        {up.length === 0 ? <p className="hint">Nobody else is available. Pitches left shows why.</p> : (
          <ul className="plist">{up.map((r) => (
            <li key={r.p.id} className="gd-pen">
              <span className="pname"><strong>{r.p.name}</strong>{r.role === 'Starter' && <span className="hint">Starter on the depth chart</span>}</span>
              <Left r={r} />
              <button className="btn small" aria-label={`Bring in ${r.p.name}`} onClick={() => edit('P', { id: r.p.id, name: r.p.name })}>Bring in</button>
            </li>
          ))}</ul>
        )}
      </section>
    </>
  );
}

function Left({ r }: { r: Row | undefined }) {
  if (!r) return null;
  if (r.a.state === 'ready') return <span className="pill ok">{r.a.left} left</span>;
  return r.a.state === 'ask' ? <span className="pill warn">Ask him first</span> : <span className="pill bad">Not available</span>;
}

function PickMan({ where, rows, players, lineup, lineups, onPick, onCancel }: { where: Where; rows: Row[]; players: GdPlayer[]; lineup: Lineup; lineups: readonly Lineup[]; onPick: (m: Man | null) => void; onCancel: () => void }) {
  const [typed, setTyped] = useState('');
  const mound = where === 'starter' || where === 'closer' || where === 'P';
  const current = where === 'starter' ? lineup.starter : where === 'closer' ? lineup.closer : lineup.spots[where];
  const spotOf = (id: string, name: string) => FIELD.find((s) => { const m = lineup.spots[s]; return m && (id ? m.id === id : !m.id && m.name === name); });
  // Names typed for earlier games, until those players are on the roster.
  const known = new Set(players.map((p) => p.name.toLowerCase()));
  const extra = [...new Set(lineups.flatMap((l) => Object.values(l.spots)).filter((m) => m && !m.id && !known.has(m.name.toLowerCase())).map((m) => m!.name))].sort();
  const men: Array<Man & { fits: boolean; r?: Row }> = mound
    ? rows.map((r) => ({ id: r.p.id, name: r.p.name, fits: r.here, r }))
    : [...players.map((p) => ({ id: p.id, name: p.name, fits: p.positions.includes(where) || p.positions.includes(GROUP[where] ?? '') || (where === 'DH' && p.field) })), ...extra.map((name) => ({ id: '', name, fits: true }))];
  men.sort((a, b) => Number(b.fits) - Number(a.fits) || (a.r && b.r ? Number(b.r.a.state === 'ready') - Number(a.r.a.state === 'ready') || byLeft(a.r, b.r) : 0) || a.name.localeCompare(b.name));
  const name = typed.trim().replace(/\s+/g, ' ');
  return (
    <section className="panel" aria-label={SPOT_NAME[where]}>
      <div className="page-head"><h2>{SPOT_NAME[where]}</h2><button className="btn small ghost" onClick={onCancel}>Back</button></div>
      {current && <button className="btn" onClick={() => onPick(null)}>Leave it open</button>}
      {!mound && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (name) { const p = players.find((x) => x.name.toLowerCase() === name.toLowerCase()); onPick(p ? { id: p.id, name: p.name } : { id: '', name }); } }}>
          <input aria-label="Someone not listed" placeholder="First name, last initial" maxLength={30} value={typed} onChange={(e) => setTyped(e.target.value)} />
          <button className="btn primary" disabled={!name}>Add</button>
        </form>
      )}
      <ul className="plist">{men.map((m) => {
        const at = spotOf(m.id, m.name);
        return (
          <li key={m.id || m.name}><button className="gd-pick" onClick={() => onPick({ id: m.id, name: m.name })}>
            <strong>{m.name}</strong>{!mound && at && <span className="pill">{at}</span>}{m.r && <Left r={m.r} />}
            {m.r && m.r.a.state !== 'ready' && <span className="hint">{m.r.a.why}</span>}
          </button></li>
        );
      })}</ul>
    </section>
  );
}
