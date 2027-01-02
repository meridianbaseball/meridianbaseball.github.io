// Coach view: every coach signs in with his own login and sees the whole team's player logs, arm check-ins,
// bullpens and what each pitcher is working on, from the server. The pitching coach's phone stays the place for charting and the roster.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { callAccounts, client, must, parentOkLine, setCoachNote, setPlayerTrack, setTrainerProgram, usernameToEmail, type BullpenSummary, type RemoteCheckin, type RemotePlayer } from '../lib/playerApp';
import { logs, shift, throwLabel, throwingDays, type ArmCareLog, type ThrowLog } from '../lib/logs';
import { boiseDay } from '../plan/PlanPage';
import { Brand } from '../components/Brand';
import { FirstGame } from '../components/FirstGame';
import { firstGame } from '../lib/schedule';
import { CoachStaff } from '../components/CoachStaff';
import { CoachNoteBox } from '../components/CoachNote';
import { PlanBoard } from '../components/PlanEditor';
import { OwnPlanEditor } from '../components/OwnPlan';
import { useTopOn } from '../components/common';
import { SchedulePlanner } from '../components/SchedulePlanner';
import { CoachGameday } from '../components/Gameday';
import { useScheduleStore } from '../lib/scheduleStore';
import { coachInvite, readInvite } from '../lib/coachInvite';
import { shownOr } from '../lib/armScale';
import { StartBox } from '../components/StartPicker';
import { thisWeek } from '../components/RampPanel';
import { programFromServer } from '../lib/program';
import { WorkingOn } from '../components/WorkingOn';
import { fieldLabel, isPitcher, playsField } from '../lib/positions';
import { PARTS, setPlayerPart, tabsFor, type CardTab } from '../lib/parts';
import { SignsCoach, SignsForPlayer } from '../components/SignsCoach';
import { AttendanceCoach } from '../components/Attendance';
import { DailyWork, PlayerWork } from '../components/DailyWork';
import { CoachTests } from '../components/CoachTests';
import { SavvyCoach, SavvyForPlayer } from '../components/SavvyCoach';
import { PartPanel, PartTabs } from '../components/PartPanel';
import { setPlayerWorking } from '../lib/working';
import { MyPitches, Pairings } from '../components/PitchBook';
import { setPlayerArsenal } from '../lib/pitches';

const sb = () => client('staff');
const staffClient = async () => sb();
const api = () => logs(sb());

interface Me { user_id: string; name: string; username: string | null; is_owner: boolean }
interface Team {
  players: RemotePlayer[];
  checkins: RemoteCheckin[];
  throws: ThrowLog[];
  care: ArmCareLog[];
  pens: Array<{ player_id: string; day: string; summary: BullpenSummary }>;
}

export function CoachPage() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const invite = readInvite(window.location.hash);
      if (invite) {
        window.history.replaceState(null, '', window.location.pathname);
        const { error: err } = await sb().auth.signInWithPassword({ email: usernameToEmail(invite.username), password: invite.password });
        if (err) setError('That link didn\u2019t work. Sign in below, or ask for a new one.');
      }
      const { data } = await sb().auth.getSession();
      if (!data.session) { setMe(null); return; }
      const row = must(await sb().from('coaches').select('user_id, name, username, is_owner').eq('user_id', data.session.user.id).maybeSingle()) as Me | null;
      if (!row) { await sb().auth.signOut(); setError('That login is not a coach login.'); setMe(null); return; }
      setMe(row);
    } catch (e) { setError((e as Error).message); setMe(null); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <div className="app coach-wide">
      <Brand who="Coaches" />
      {error && <p className="error">{error}</p>}
      {me === undefined && <p className="hint">Loading&hellip;</p>}
      {me === null && <CoachSignIn onDone={async () => { setError(''); await refresh(); }} />}
      {me && <CoachHome me={me} onSignOut={async () => { await sb().auth.signOut(); await refresh(); }} />}
      <footer className="hint plan-foot">Coaches only. Arm and health details are for coaches and that player only, never for rankings.</footer>
    </div>
  );
}

function CoachSignIn({ onDone }: { onDone: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="stack signin" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError('');
      const { error: err } = await sb().auth.signInWithPassword({ email: usernameToEmail(name), password: pw });
      setBusy(false);
      if (err) setError('That username and password don\u2019t match.');
      else await onDone();
    }}>
      <h1>Coach sign in</h1>
      <label>Username<input autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" autoCapitalize="none" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? 'Signing in\u2026' : 'Sign in'}</button>
      <p className="hint">The pitching coach gives each coach a login.</p>
    </form>
  );
}

async function loadTeam(today: string): Promise<Team> {
  const players = (must(await sb().from('players').select('id, local_id, first_name, last_name, username, arm_permission, parent_ok_name, parent_ok_at, parent_ok_by, profile_at, coach_note, coach_note_at, focus, track, working_on, arsenal, arm_hold, trainer_program, trainer_note, game_plan, positions, parts, staff, active').eq('active', true).order('first_name')) as RemotePlayer[])
    .map((p) => ({ ...p, focus: p.focus ?? [], trainer_program: p.trainer_program ?? [], trainer_note: p.trainer_note ?? '' }));
  const ids = players.map((p) => p.id);
  const from = shift(today, -42);
  const [checkins, throws, care, pens] = await Promise.all([
    ids.length ? must(await sb().from('player_checkins').select('*').in('player_id', ids).gte('day', from).order('created_at')) as RemoteCheckin[] : [],
    api().throws(ids, from),
    api().armCare(ids, from),
    ids.length ? must(await sb().from('player_bullpens').select('player_id, day, summary').in('player_id', ids).gte('day', from).order('day', { ascending: false })) as Team['pens'] : [],
  ]);
  return { players, checkins, throws, care, pens };
}

const placeIn = (p: RemotePlayer, t: Team, today: string) => programFromServer(p, { pens: t.pens.filter((x) => x.player_id === p.id), throws: t.throws.filter((x) => x.player_id === p.id), checkins: t.checkins.filter((x) => x.player_id === p.id) }, today);

/** Plain rules, no score: what a coach should look at first. */
export function flagsFor(p: RemotePlayer, t: Pick<Team, 'checkins'>, today: string): Array<{ kind: 'stop' | 'watch'; text: string }> {
  const out: Array<{ kind: 'stop' | 'watch'; text: string }> = [];
  const mine = t.checkins.filter((c) => c.player_id === p.id);
  const recent = mine.filter((c) => c.day >= shift(today, -2));
  if (recent.some((c) => c.flag === 'pain')) out.push({ kind: 'stop', text: 'Pain reported' });
  else if (recent.some((c) => c.flag === 'restriction')) out.push({ kind: 'stop', text: 'Restriction' });
  const nums = mine.filter((c) => typeof c.arm_scale === 'number');
  const latest = nums.at(-1);
  if (latest && latest.day >= shift(today, -2)) {
    const earlier = nums.filter((c) => c.day < latest.day).map((c) => c.arm_scale as number).sort((a, b) => a - b);
    if (earlier.length >= 3) {
      const m = Math.floor(earlier.length / 2);
      const usual = earlier.length % 2 ? earlier[m] : (earlier[m - 1] + earlier[m]) / 2;
      if ((latest.arm_scale as number)  >= usual + 2 && (latest.arm_scale as number) >= 3) out.push({ kind: 'watch', text: `Arm ${shownOr(latest.arm_scale)}, usual ${shownOr(usual)}` });
    }
  }
  if (p.arm_permission && !mine.some((c) => c.day >= shift(today, -2))) out.push({ kind: 'watch', text: 'No check-in in 3 days' });
  if (p.trainer_program.length) out.push({ kind: 'watch', text: 'Trainer\u2019s program' });
  return out;
}

function CoachHome({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const today = boiseDay();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<'team' | 'schedule' | 'gameday' | 'plan' | 'signs' | 'staff'>('schedule');
  const [mental, setMental] = useState<'savvy' | 'signs'>('savvy');
  const [side, setSide] = useState<'pitch' | 'field' | 'work'>('pitch');
  const sched = useScheduleStore(staffClient);
  useTopOn(tab, open, side);
  const load = useCallback(async () => {
    try { setTeam(await loadTeam(today)); setError(''); } catch (e) { setError((e as Error).message); }
  }, [today]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 30000); return () => clearInterval(t); }, [load]);

  const player = team?.players.find((p) => p.id === open) ?? null;
  return (
    <>
      <header className="page-head">
        <h1>{player ? `${player.first_name} ${player.last_name}` : tab === 'schedule' ? 'Schedule' : tab === 'staff' ? 'Coaches' : tab === 'gameday' ? 'Gameday' : tab === 'signs' ? 'Mental' : tab === 'plan' ? 'The plan' : 'Players'}</h1>
        {player ? <button className="btn ghost" onClick={() => setOpen(null)}>All players</button> : <button className="btn ghost" onClick={onSignOut}>Sign out</button>}
      </header>
      {error && <p className="error">{error}</p>}
      {!team && !error && <p className="hint">Loading&hellip;</p>}
      {team && !player && tab === 'team' && (
        <>
          <div className="seg" role="group" aria-label="Who">
            <button className={`seg-b ${side === 'pitch' ? 'on' : ''}`} aria-pressed={side === 'pitch'} onClick={() => setSide('pitch')}>Pitchers</button>
            <button className={`seg-b ${side === 'field' ? 'on' : ''}`} aria-pressed={side === 'field'} onClick={() => setSide('field')}>Position players</button>
            <button className={`seg-b ${side === 'work' ? 'on' : ''}`} aria-pressed={side === 'work'} onClick={() => setSide('work')}>Daily work</button>
          </div>
          {side === 'work' ? <DailyWork getClient={staffClient} today={today} onOpen={(p) => setOpen(p.id)} /> : side === 'pitch' ? <TeamTable team={team} today={today} onOpen={setOpen} /> : <FieldTable players={team.players} onOpen={setOpen} />}
        </>
      )}
      {team && player && <PlayerCard key={player.id} first={side === 'field' ? 'field' : 'pitch'} p={player} team={team} today={today} onChange={load} />}
      {!player && tab === 'schedule' && <FirstGame game={firstGame(sched.events)} today={today} />}
      {!player && tab === 'schedule' && <AttendanceCoach events={sched.events} ids={sched.settings.ids} today={today} getClient={staffClient} />}
      {!player && tab === 'schedule' && <SchedulePlanner store={sched} today={today} getClient={staffClient} />}
      {!player && tab === 'gameday' && <CoachGameday events={sched.events} today={today} getClient={staffClient} />}
      {!player && tab === 'plan' && <PlanBoard getClient={staffClient} />}
      {!player && tab === 'signs' && (
        <>
          <div className="seg" role="group" aria-label="Which">
            <button className={`seg-b ${mental === 'savvy' ? 'on' : ''}`} aria-pressed={mental === 'savvy'} onClick={() => setMental('savvy')}>Baseball Savvy</button>
            <button className={`seg-b ${mental === 'signs' ? 'on' : ''}`} aria-pressed={mental === 'signs'} onClick={() => setMental('signs')}>Signs</button>
          </div>
          {mental === 'savvy' ? <SavvyCoach getClient={staffClient} /> : <SignsCoach getClient={staffClient} />}
        </>
      )}
      {!player && tab === 'staff' && <Staff me={me} />}
      {!player && (
        <nav className="tabs" aria-label="Sections">
          <a href="#schedule" className={tab === 'schedule' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('schedule'); }}>Schedule</a>
          <a href="#team" className={tab === 'team' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('team'); }}>Players</a>
          <a href="#gameday" className={tab === 'gameday' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('gameday'); }}>Gameday</a>
          <a href="#plan" className={tab === 'plan' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('plan'); }}>Plan</a>
          <a href="#signs" className={tab === 'signs' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('signs'); }}>Mental</a>
          <a href="#staff" className={tab === 'staff' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('staff'); }}>Coaches</a>
        </nav>
      )}
    </>
  );
}

function TeamTable({ team, today, onOpen }: { team: Team; today: string; onOpen: (id: string) => void }) {
  const rows = useMemo(() => team.players.filter((p) => !p.staff && isPitcher(p)).map((p) => {
    const flags = [...flagsFor(p, team, today), ...(placeIn(p, team, today).ask ? [{ kind: 'watch' as const, text: 'Where does he start?' }] : [])];
    const last = team.checkins.filter((c) => c.player_id === p.id).at(-1);
    const t = team.throws.filter((x) => x.player_id === p.id);
    const care = team.care.filter((c) => c.player_id === p.id && c.day >= shift(today, -6) && c.done !== 'none');
    const pen = team.pens.find((x) => x.player_id === p.id);
    const order = flags.some((f) => f.kind === 'stop') ? 0 : flags.length ? 1 : 2;
    return { p, flags, last, throwDays: throwingDays(t, today), care: care.length, pen, order };
  }).sort((a, b) => a.order - b.order || a.p.first_name.localeCompare(b.p.first_name)), [team, today]);

  const coaches = team.players.filter((p) => p.staff);
  const coachList = coaches.length > 0 && (
    <section className="panel">
      <h2>Coaches</h2>
      <p className="hint">Coach profiles, kept out of the pitcher list.</p>
      <ul className="log-list">{coaches.map((p) => <li key={p.id}><a href={`#p-${p.id}`} onClick={(e) => { e.preventDefault(); onOpen(p.id); }}>{p.first_name} {p.last_name}</a></li>)}</ul>
    </section>
  );
  if (!rows.length) return <>{coachList}<p className="hint">No pitchers have logins yet. The pitching coach gives them out from each pitcher&rsquo;s page on his phone.</p></>;
  return (
    <>
      <p className="hint">Last 7 days. Tap a pitcher for everything he logged.</p>
      <table className="staff-table">
        <thead><tr><th>Pitcher</th><th>Working on</th><th>Arm soreness</th><th>Throwing days</th><th>Arm care days</th><th>Last bullpen</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.p.id} className="go" onClick={() => onOpen(r.p.id)}>
              <td><a href={`#p-${r.p.id}`} onClick={(e) => { e.preventDefault(); onOpen(r.p.id); }}><strong>{r.p.first_name} {r.p.last_name}</strong></a><div>{r.flags.map((f) => <span key={f.text} className={`flag ${f.kind}`}>{f.text}</span>)}</div></td>
              <td>{r.p.working_on?.what || <span className="hint">Not set</span>}</td>
              <td>{!r.p.arm_permission ? <span className="hint">Locked</span> : r.last ? <>{r.last.flag ? (r.last.flag === 'pain' ? 'Pain' : 'Restriction') : shownOr(r.last.arm_scale)} <span className="hint">{r.last.day.slice(5)}</span></> : <span className="hint">None</span>}</td>
              <td>{r.throwDays} of 7</td>
              <td>{r.care} of 7</td>
              <td>{r.pen ? <>{r.pen.summary.thrown} <span className="hint">{r.pen.day.slice(5)}</span></> : <span className="hint">None</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {coachList}
    </>
  );
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}% (${n} of ${d})` : '\u2014');

/** Position players with a login, and what each is working on. */
function FieldTable({ players, onOpen }: { players: RemotePlayer[]; onOpen: (id: string) => void }) {
  const rows = players.filter((p) => !p.staff && playsField(p));
  if (!rows.length) return <p className="hint">No position players have logins yet. The pitching coach gives them out from each player&rsquo;s page on his phone.</p>;
  return (
    <>
      <p className="hint">Tap a player to set what he is working on.</p>
      <table className="staff-table">
        <thead><tr><th>Player</th><th>Position</th>{PARTS.map((x) => <th key={x.id}>{x.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="go" onClick={() => onOpen(p.id)}>
              <td><a href={`#p-${p.id}`} onClick={(e) => { e.preventDefault(); onOpen(p.id); }}><strong>{p.first_name} {p.last_name}</strong></a></td>
              <td>{fieldLabel(p)}{isPitcher(p) && ', P'}</td>
              {PARTS.map((x) => <td key={x.id}>{p.parts?.[x.id]?.what || <span className="hint">Not set</span>}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** His card: a tab for each part. Pitching is the page the pitching coaches have always had. */
function PlayerCard({ p, team, today, onChange, first }: { p: RemotePlayer; team: Team; today: string; onChange: () => Promise<void>; first: 'pitch' | 'field' }) {
  const tabs = tabsFor(p);
  const [tab, setTab] = useState<CardTab>(() => (first === 'field' ? tabs.find(([id]) => id !== 'pitch')! : tabs[0])[0]);
  const now = tabs.some(([id]) => id === tab) ? tab : tabs[0][0];
  return (
    <>
      <PartTabs tabs={tabs} value={now} onChange={setTab} />
      {now === 'pitch' ? <PlayerDetail p={p} team={team} today={today} onChange={onChange} />
        : <PartPanel key={now} part={now} value={p.parts?.[now]} today={today} onSave={async (w) => { await setPlayerPart(sb(), p.id, now, w); await onChange(); }} />}
      {now === 'mind' && p.staff && <CoachTests getClient={staffClient} playerId={p.id} />}
      {now === 'mind' && !p.staff && <SignsForPlayer getClient={staffClient} playerId={p.id} />}
      {now === 'mind' && !p.staff && <SavvyForPlayer getClient={staffClient} playerId={p.id} />}
      {now !== 'pitch' && !isPitcher(p) && <section className="panel"><h2>Note to him</h2><CoachNoteBox key={p.id + (p.coach_note_at ?? '')} note={p.coach_note ?? ''} at={p.coach_note_at} onSave={async (t) => { await setCoachNote(sb(), p.id, t); await onChange(); }} /></section>}
    </>
  );
}

function PlayerDetail({ p, team, today, onChange }: { p: RemotePlayer; team: Team; today: string; onChange: () => Promise<void> }) {
  const checkins = team.checkins.filter((c) => c.player_id === p.id).slice().reverse();
  const throws = team.throws.filter((t) => t.player_id === p.id);
  const care = team.care.filter((c) => c.player_id === p.id);
  const pens = team.pens.filter((x) => x.player_id === p.id).slice(0, 6);
  const flags = flagsFor(p, team, today);
  const place = placeIn(p, team, today);
  const [saveError, setSaveError] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    setPhoto(null);
    sb().from('players').select('photo').eq('id', p.id).maybeSingle().then(({ data }) => setPhoto((data as { photo: string | null } | null)?.photo ?? null), () => undefined);
  }, [p.id, p.profile_at]);
  return (
    <>
      {photo && <img className="my-photo staff-photo" src={photo} alt={`${p.first_name} ${p.last_name}`} />}
      {flags.length > 0 && <p>{flags.map((f) => <span key={f.text} className={`flag ${f.kind}`}>{f.text}</span>)}</p>}
      <WorkingOn key={p.id} value={p.working_on} today={today} onSave={async (w) => { await setPlayerWorking(sb(), p.id, w); await onChange(); }} history />
      <section className="panel" aria-label="Where he starts">
        {!place.ask && <><h2>Throwing program</h2><p>{place.road.state === 'stopped' ? place.road.headline : thisWeek(place.road, today)}</p></>}
        <StartBox track={p.track} r={place.road} recent={place.recent} ask={place.ask} today={today} onSave={(t) => { setSaveError(''); setPlayerTrack(sb(), p.id, t).then(onChange, () => setSaveError('That didn\u2019t save. Check your connection and try again.')); }} />
        {saveError && <p className="error" role="alert">{saveError}</p>}
      </section>
      <MyPitches value={p.arsenal} coach onSave={async (x) => { await setPlayerArsenal(sb(), p.id, x); await onChange(); }} />
      <details className="panel fold"><summary><span className="fold-title">What pairs well</span></summary><div className="fold-body"><Pairings value={p.arsenal} coach pens={team.pens.filter((x) => x.player_id === p.id).map((x) => x.summary)} onSave={async (x) => { await setPlayerArsenal(sb(), p.id, x); await onChange(); }} /></div></details>
      {!p.working_on && p.focus.length > 0 && <p><strong>Focus:</strong> {p.focus.join('; ')}</p>}
      <section className="panel"><h2>Note to him</h2><CoachNoteBox key={p.id + (p.coach_note_at ?? '')} note={p.coach_note ?? ''} at={p.coach_note_at} onSave={async (t) => { await setCoachNote(sb(), p.id, t); await onChange(); }} /></section>
      <section className="panel"><h2>Athletic trainer</h2><OwnPlanEditor key={p.id + p.trainer_program.join('|') + p.trainer_note} lines={p.trainer_program} note={p.trainer_note} onSave={async (l, n) => { await setTrainerProgram(sb(), p.id, l, n); await onChange(); }} /></section>

      <section className="panel">
        <h2>Arm check-ins</h2>
        {!p.staff && <p className="hint">Parent OK: {parentOkLine(p)}.</p>}
        {!p.arm_permission ? <p className="hint">Locked until a parent OKs it in his app or the pitching coach records it.</p>
          : checkins.length === 0 ? <p className="hint">None in the last 6 weeks.</p> : (
            <table className="staff-table"><thead><tr><th>Day</th><th>Soreness (1 none, 5 worst)</th><th>Where</th></tr></thead><tbody>
              {checkins.slice(0, 21).map((c) => <tr key={c.id}><td>{c.day}</td><td>{c.flag === 'pain' ? <span className="flag stop">Pain</span> : c.flag === 'restriction' ? <span className="flag stop">Restriction</span> : shownOr(c.arm_scale)}</td><td>{c.areas.join(', ')}</td></tr>)}
            </tbody></table>
          )}
      </section>

      <section className="panel">
        <h2>Throwing log</h2>
        <p className="hint">{throwingDays(throws, today)} throwing days in the last 7, {throwingDays(throws, today, 28)} in the last 28. Logged by him.</p>
        {throws.length === 0 ? <p className="hint">Nothing logged yet.</p> : (
          <table className="staff-table"><thead><tr><th>Day</th><th>What</th><th>Throws</th><th>Minutes</th><th>Effort</th></tr></thead><tbody>
            {throws.slice(0, 30).map((t) => <tr key={t.id}><td>{t.day}</td><td>{throwLabel(t.kind)}</td><td>{t.throws ?? ''}</td><td>{t.minutes ?? ''}</td><td>{t.effort ? `${t.effort}%` : ''}</td></tr>)}
          </tbody></table>
        )}
      </section>

      <section className="panel">
        <h2>Arm care</h2>
        <PlayerWork p={{ care, checkins, throws, hold: p.arm_hold }} today={today} />
      </section>

      <section className="panel">
        <h2>Bullpens</h2>
        {pens.length === 0 ? <p className="hint">None charted in the last 6 weeks.</p> : (
          <table className="staff-table"><thead><tr><th>Day</th><th>Pitches</th><th>On target</th><th>In zone</th><th>Top mph</th></tr></thead><tbody>
            {pens.map((x) => <tr key={x.day}><td>{x.day}</td><td>{x.summary.thrown}</td><td>{pct(x.summary.targets, x.summary.scored)}</td><td>{pct(x.summary.zone, x.summary.scored)}</td><td>{x.summary.highMph ?? ''}</td></tr>)}
          </tbody></table>
        )}
      </section>
    </>
  );
}

function Staff({ me }: { me: Me }) {
  const client = useCallback(async () => sb(), []);
  return <CoachStaff client={client} isOwner={me.is_owner} />;
}
