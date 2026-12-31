import { useCallback, useEffect, useMemo, useState } from 'react';
import { client, player, type BullpenSummary, type RemoteCheckin, type RemotePlayer } from '../lib/playerApp';
import { logs } from '../lib/logs';
import { DAILY_TITLE, dailySix, AREAS, DAYS, FEELS, PLAN_STATUS, feelFromCheckIn, planFor, type DayKind, type Feel, type Plan } from './plans';
import { addDays, carryFromYesterday, daysFromGamePlan, FIRST_PRACTICE, freshGamePlan, planForRole, schedule, snapRoad, snapToThrowDay, withCarry, type GamePlanDays, type Role } from './cycle';
import { LogToday, MyDrills, TrainerTick, useTicks } from './PlayerLogs';
import { VideoContext, useVideos } from './videos';
import { ArmScale } from '../components/ArmScale';
import { shown, shownOr } from '../lib/armScale';
import { armState, armStateOn, feelOf, sorePlan, soreWord, stateFromFeel, type ArmState, type Entry, type Hold } from '../lib/soreness';
import { armFirstDays, dayWord, withTrack, type FocusToday, type Step } from '../lib/track';
import type { Track } from '../types';
import { RAMP_START, penLine, ramp, rowOn, type Ramp } from '../lib/ramp';
import { RampPanel } from '../components/RampPanel';

const playerClient = () => Promise.resolve(client('player'));
import { ExerciseItems, StepList } from './StepList';
import { DayTop } from './DayTop';
import { StartDay } from './StartDay';
import { dayStreak } from '../lib/streak';
import { Brand } from '../components/Brand';
import { useTopOn } from '../components/common';
import { shrinkPhoto } from './photo';
import { NextUp, TeamSchedule, useTeamSchedule } from '../components/ScheduleList';
import type { SharedSchedule } from '../lib/schedule';

/** Today's date in Boise, the same calendar the coach's phone uses. */
export function boiseDay(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

// The player app. Signed in: two-tap arm check-in, today's plan and focus, and his own bullpens.
export function PlanPage() {
  const [me, setMe] = useState<RemotePlayer | null | undefined>(undefined);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setMe(await player.me());
    } catch (e) {
      setError(navigator.onLine ? (e as Error).message : 'No connection. Try again when you have signal.');
      setMe(null);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const [later, setLater] = useState(() => localStorage.getItem(LATER) === boiseDay());
  const askParent = me && !me.arm_permission && !later;
  const [profileLater, setProfileLater] = useState(() => localStorage.getItem(PROFILE_LATER) === boiseDay());
  const askProfile = me && me.arm_permission && !me.profile_at && !profileLater;
  const videos = useVideos(me ? playerClient : null);

  return (
    <VideoContext.Provider value={videos}>
    <div className="app plan">
      <Brand who={me ? me.first_name : undefined} />
      {error && <p className="error">{error}</p>}
      {me === undefined && <p className="hint">Loading&hellip;</p>}
      {me && askParent && <ParentOk me={me} onDone={refresh} onLater={() => { localStorage.setItem(LATER, boiseDay()); setLater(true); }} />}
      {me && askProfile && <MyProfile me={me} onDone={refresh} onLater={() => { localStorage.setItem(PROFILE_LATER, boiseDay()); setProfileLater(true); }} />}
      {me && !askParent && !askProfile && <PlayerHome me={me} onParentOk={() => { localStorage.removeItem(LATER); setLater(false); }} onProfile={() => { localStorage.removeItem(PROFILE_LATER); setProfileLater(false); }} onSignOut={async () => { await player.signOut(); await refresh(); }} />}
      {me === null && <SignIn onDone={refresh} />}
    </div>
    </VideoContext.Provider>
  );
}

const LATER = 'parentOk.later';
const PROFILE_LATER = 'profile.later';

/** Right after the parent OK: he checks how his name is spelled and adds one clear photo of his face, for his coaches. */
function MyProfile({ me, onDone, onLater }: { me: RemotePlayer; onDone: () => Promise<void>; onLater: () => void }) {
  const [first, setFirst] = useState(me.first_name);
  const [last, setLast] = useState(me.last_name);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="stack signin my-profile" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await player.setProfile(first, last, photo);
        await onDone();
      } catch (err) {
        setError((err as Error).message);
        setBusy(false);
      }
    }}>
      <h1>Your name and photo</h1>
      <p className="hint">So your coaches know you. Only they see it.</p>
      <label>First name<input autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={40} /></label>
      <label>Last name<input autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} required maxLength={40} /></label>
      {photo && <img className="my-photo" src={photo} alt="Your photo" />}
      <label className="btn big photo-pick">
        {photo ? 'Take another' : 'Take your photo'}
        <input type="file" accept="image/*" capture="user" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try { setPhoto(await shrinkPhoto(f)); setError(''); } catch { setError('That photo didn\u2019t work. Try another.'); }
        }} />
      </label>
      <p className="hint">Just your face, looking at the camera, in good light. No hat or sunglasses.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy || !photo}>{busy ? 'Saving\u2026' : 'Save'}</button>
      <button type="button" className="btn ghost" onClick={onLater}>Later</button>
    </form>
  );
}

/** Coach Rouse's note to parents, as he approved it, with the reply line turned into the form below it. */
export const PARENT_NOTE = [
  'Hi, this is Coach Rouse, Meridian pitching coach. I\u2019m excited to share something new for this season: every one of our pitchers is getting his own individual development plan. No two arms are the same, so no two plans will be either. Each pitcher will have throwing, arm care and drills built around him, with one goal: keep his arm healthy and help him become the best pitcher he can be.',
  'To make that work, your son will use our team app to log his throwing and arm care and tell us how his arm feels each day. That lets us know exactly when he is ready for more and when he needs a lighter day. Only the coaches see what he logs.',
];
export const PARENT_SAVED_LINE = 'His name, photo and notes are saved for the coaches.';

/** First sign-in: a parent reads the note, types their name and taps Agree. Saved with the date; turns on his arm check-in. */
function ParentOk({ me, onDone, onLater }: { me: RemotePlayer; onDone: () => Promise<void>; onLater: () => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="stack signin parent-ok" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await player.parentOk(name);
        await onDone();
      } catch (err) {
        setError((err as Error).message);
        setBusy(false);
      }
    }}>
      <h1>For a parent</h1>
      {PARENT_NOTE.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
      <p className="hint">{PARENT_SAVED_LINE}</p>
      <label>Parent&rsquo;s name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? 'Saving\u2026' : `Agree for ${me.first_name}`}</button>
      <button type="button" className="btn ghost" onClick={onLater}>Later</button>
    </form>
  );
}

function SignIn({ onDone }: { onDone: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="stack signin" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await player.signIn(name, pw);
        await onDone();
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
    }}>
      <h1>Sign in</h1>
      <label>Username<input autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" autoCapitalize="none" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? 'Signing in\u2026' : 'Sign in'}</button>
      <p className="hint">Your coach gives you your login.</p>
    </form>
  );
}

function PlayerHome({ me, onSignOut, onParentOk, onProfile }: { me: RemotePlayer; onSignOut: () => void; onParentOk: () => void; onProfile: () => void }) {
  const [tab, setTab] = useState<'today' | 'schedule' | 'drills' | 'bullpens'>('today');
  const sched = useTeamSchedule('player');
  useTopOn(tab);
  return (
    <>
      <header className="page-head">
        <h1>{tab === 'today' ? 'Today' : tab === 'schedule' ? 'Schedule' : tab === 'drills' ? 'My drills' : 'My bullpens'}</h1>
        <button className="btn ghost" onClick={onSignOut}>Sign out</button>
      </header>
      {tab === 'today' ? <Today me={me} sched={sched.data} onOpenSchedule={() => setTab('schedule')} onParentOk={onParentOk} onProfile={onProfile} /> : tab === 'schedule' ? <TeamSchedule {...sched} today={boiseDay()} /> : tab === 'drills' ? <MyDrills me={me} /> : <Bullpens me={me} />}
      <nav className="tabs" aria-label="Sections">
        <a href="#today" className={tab === 'today' ? 'on' : ''} aria-current={tab === 'today' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setTab('today'); }}>Today</a>
        <a href="#schedule" className={tab === 'schedule' ? 'on' : ''} aria-current={tab === 'schedule' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setTab('schedule'); }}>Schedule</a>
        <a href="#drills" className={tab === 'drills' ? 'on' : ''} aria-current={tab === 'drills' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setTab('drills'); }}>Drills</a>
        <a href="#bullpens" className={tab === 'bullpens' ? 'on' : ''} aria-current={tab === 'bullpens' ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setTab('bullpens'); }}>Bullpens</a>
      </nav>
    </>
  );
}

function Today({ me, sched, onOpenSchedule, onParentOk, onProfile }: { me: RemotePlayer; sched: SharedSchedule | null; onOpenSchedule: () => void; onParentOk: () => void; onProfile: () => void }) {
  const day = boiseDay();
  const [todays, setTodays] = useState<RemoteCheckin[] | null>(me.arm_permission ? null : []);
  const [again, setAgain] = useState(false);
  const load = useCallback(async () => {
    if (!me.arm_permission) return;
    setTodays(await player.checkins(me.id, day).catch(() => []));
  }, [me.id, me.arm_permission, day]);
  useEffect(() => { void load(); }, [load]);

  const last = todays?.filter((c) => c.day === day).at(-1);
  const feel = last ? feelFromCheckIn(last.arm_scale, last.flag) : null;
  const [askedFeel, setAskedFeel] = useState<Feel | null>(null);
  const [lastBullpen, setLastBullpen] = useState<string | null>(null);
  const [road, setRoad] = useState<{ r: Ramp; topFb: number | null } | null>(null);
  const [past, setPast] = useState<Entry[] | null>(null);
  const [kept, setKept] = useState<Set<string>>(new Set());
  const from = addDays(day, -14) < RAMP_START ? addDays(day, -14) : RAMP_START;
  useEffect(() => {
    let live = true;
    void (async () => {
      const [b, t, c, care] = await Promise.all([
        player.bullpens(me.id).catch(() => [] as BullpenSummary[]),
        logs(client('player')).throws([me.id], RAMP_START).catch(() => []),
        me.arm_permission ? player.checkins(me.id, from).catch(() => [] as RemoteCheckin[]) : Promise.resolve([] as RemoteCheckin[]),
        logs(client('player')).armCare([me.id], from).catch(() => []),
      ]);
      if (!live) return;
      setKept(new Set([...c.map((x) => x.day), ...care.filter((x) => x.done !== 'none').map((x) => x.day)]));
      setPast(c.map((x) => ({ date: x.day, scale: x.arm_scale, flag: x.flag })));
      setLastBullpen(b.filter((x) => x.date <= day).map((x) => x.date).sort().at(-1) ?? null);
      const penDays = [...b.filter((x) => x.thrown > 0).map((x) => x.date), ...t.filter((x) => x.kind === 'bullpen' || x.kind === 'game').map((x) => x.day)];
      const painDays = c.filter((x) => x.flag).map((x) => x.day);
      const heldDays = c.filter((x) => (x.arm_scale ?? 0) >= 5).map((x) => x.day);
      const fb = b.flatMap((x) => x.types.filter((y) => /fastball|^fb$/i.test(y.type)).map((y) => y.highMph ?? 0));
      setRoad({ r: ramp({ armFirst: armFirstDays(me.track), today: day, penDays, painDays, heldDays, stopped: c.some((x) => x.day === day && !!x.flag) }), topFb: Math.max(0, ...fb) || null });
    })();
    return () => { live = false; };
  }, [me.id, me.arm_permission, me.track, day, from]);
  const planFeel: Feel | null = me.arm_permission ? (last && !again ? feel : null) : askedFeel;
  // With his check-ins, the last two weeks decide the day; without them, only the word he tapped.
  const hist: Entry[] | null = me.arm_permission && past ? [...past.filter((x) => x.date !== day), ...(todays ?? []).filter((c) => c.day === day).map((c) => ({ date: c.day, scale: c.arm_scale, flag: c.flag }))] : null;
  const hold = (me.arm_hold as Hold | null | undefined) ?? null;
  const keptNow = useMemo(() => (last ? new Set([...kept, day]) : kept), [kept, last, day]);
  const showPlan = planFeel !== null && (!me.arm_permission || past !== null);

  const penDays = useMemo(() => throwingDates(sched), [sched]);

  return (
    <>
      <NextUp data={sched} today={day} onOpen={onOpenSchedule} />
      {me.coach_note && (
        <section className="panel coach-note">
          <h2>From your coach</h2>
          <p className="big-line">{me.coach_note}</p>
          {me.coach_note_at && <p className="hint">{new Date(me.coach_note_at).toLocaleDateString('en-US', { timeZone: 'America/Boise', weekday: 'short', month: 'short', day: 'numeric' })}</p>}
        </section>
      )}
      {me.arm_permission && todays === null && <p className="hint">Loading&hellip;</p>}
      {me.arm_permission && todays && (!last || again) && (
        <CheckIn lastScale={null} onSave={async (c) => { await player.checkIn({ player_id: me.id, day, ...c }); setAgain(false); await load(); }} />
      )}
      {last && !again && (
        <p className="hint checked">
          Arm today: <strong>{last.flag === 'pain' ? 'Pain' : last.flag === 'restriction' ? 'Restriction' : shownOr(last.arm_scale)}</strong>
          {last.areas.length > 0 && ` (${last.areas.join(', ')})`}. Your coach can see it.{' '}
          <button className="btn ghost" onClick={() => setAgain(true)}>Change</button>
        </p>
      )}

      {me.arm_permission && !me.profile_at && (
        <p className="hint">Add your photo for your coaches. <button className="btn ghost" onClick={onProfile}>Add photo</button></p>
      )}
      {!me.arm_permission && (
        <p className="hint">A parent&rsquo;s OK turns on your arm check-in. <button className="btn ghost" onClick={onParentOk}>Parent OK</button></p>
      )}
      {!me.arm_permission && !askedFeel && (
        <section aria-labelledby="q-feel">
          <h2 id="q-feel">How does your arm feel today?</h2>
          <div className="stack">
            {FEELS.map((f) => (
              <button key={f.id} className={`btn big choose feel-${f.id}`} onClick={() => setAskedFeel(f.id)}>
                <span className="pick-label">{f.label}</span>
                <span className="pick-hint">{f.hint}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {showPlan && (planFeel === 'pain' || me.trainer_program.length > 0) && <DayTop streak={dayStreak(keptNow, day)} />}
      {showPlan && planFeel === 'pain' && <PlanView plan={planFor('pain', null)!} feel="pain" day={null} onReset={() => setAskedFeel(null)} resetLabel="Change" hideReset={!!last} />}
      {showPlan && planFeel !== 'pain' && me.trainer_program.length > 0 && (
        <section className="panel trainer">
          <h2>From the athletic trainer</h2>
          {me.trainer_note && <p>{me.trainer_note}</p>}
          <ol className="ex-list">{me.trainer_program.map((x, i) => <li key={i}><strong>{x}</strong></li>)}</ol>
          <TrainerTick playerId={me.id} />
          <p className="hint">Do this in place of the regular arm care until the athletic trainer says you&rsquo;re done. If anything hurts, stop and tell them.</p>
        </section>
      )}
      {showPlan && planFeel !== 'pain' && me.trainer_program.length === 0 && <StartDay events={sched?.events ?? []} day={day} armOk={hist ? armState(hist, hold, day).stage === 'full' : planFeel === 'good'} />}
      {showPlan && planFeel !== 'pain' && me.trainer_program.length === 0 && <Cycle kept={keptNow} checkedIn={!!last && !again} hist={hist} hold={hold} track={me.track} step={road ? (d: string) => rowOn(road.r, d) : undefined} pen={road ? (d: string) => penLine(road.r, d) : undefined} feel={planFeel!} lastBullpen={lastBullpen} gamePlan={me.game_plan as GamePlanDays | null | undefined} playerId={me.id} dates={penDays} />}
      {me.focus.length > 0 && (
        <section className="panel">
          <h2>Coach&rsquo;s points</h2>
          {me.focus.length === 1 ? <p className="big-line">{me.focus[0]}</p> : <ol className="big-list">{me.focus.map((f) => <li key={f}>{f}</li>)}</ol>}
        </section>
      )}
      <LogToday me={me} />
      {road && !(hist && !canCarry(armState(hist, hold, day))) && <RampPanel r={road.r} topFb={road.topFb} you />}
    </>
  );
}

/** Offseason throwing sessions on the shared schedule, so his week shows bullpens on the days the team really throws. */
export function throwingDates(s: SharedSchedule | null): Set<string> | null {
  const d = new Set((s?.events ?? []).filter((e) => e.kind === 'open' && /bullpen/i.test(e.plan)).map((e) => e.date));
  return d.size ? d : null;
}

export function CheckIn({ lastScale, onSave }: { lastScale: number | null; onSave: (c: { arm_scale: number | null; areas: string[]; flag: '' | 'pain' | 'restriction' }) => Promise<void> }) {
  const [scale, setScale] = useState<number | null>(null);
  const [areas, setAreas] = useState<string[]>([]);
  const [flag, setFlag] = useState<'' | 'pain' | 'restriction'>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (x: string) => setAreas(areas.includes(x) ? areas.filter((y) => y !== x) : [...areas, x]);

  return (
    <section className="panel" aria-labelledby="q-arm">
      <div className="arm-q">
        <h2 id="q-arm">How sore is your arm?</h2>
        <button type="button" role="switch" className={`hurt ${flag === 'pain' ? 'on' : ''}`} aria-checked={flag === 'pain'} aria-label="Hurt" onClick={() => setFlag(flag === 'pain' ? '' : 'pain')}><span aria-hidden="true">Hurt</span><i aria-hidden="true" /></button>
      </div>
      <p className="hint">Turn on Hurt for anything sharp or numb, or if it changes how you throw.{lastScale !== null ? ` Last time: ${shown(lastScale)}.` : ''}</p>
      <ArmScale value={scale} onChange={setScale} />
      {!!scale && (
        <>
          <p className="label">Where?</p>
          <div className="chips">
            {AREAS.map((x) => <button key={x} type="button" className={`chip ${areas.includes(x) ? 'on' : ''}`} aria-pressed={areas.includes(x)} onClick={() => toggle(x)}>{x}</button>)}
          </div>
        </>
      )}
      <div className="chips">
        <button type="button" className={`chip warn-chip ${flag === 'restriction' ? 'on' : ''}`} aria-pressed={flag === 'restriction'} onClick={() => setFlag(flag === 'restriction' ? '' : 'restriction')}>A doctor or trainer limited me</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy || (scale === null && !flag)} onClick={async () => {
        setBusy(true);
        setError('');
        try {
          await onSave({ arm_scale: scale, areas: scale ? areas : [], flag });
        } catch {
          setError('That didn\u2019t save. Check your connection and try again, or tell your coach at practice.');
        } finally {
          setBusy(false);
        }
      }}>{busy ? 'Saving\u2026' : 'Save'}</button>
    </section>
  );
}

function rate(n: number, d: number): string {
  return d ? `${Math.round((n / d) * 100)}% (${n} of ${d})` : 'none called';
}

function Bullpens({ me }: { me: RemotePlayer }) {
  const [rows, setRows] = useState<BullpenSummary[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { player.bullpens(me.id).then(setRows, (e) => setError((e as Error).message)); }, [me.id]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => clearInterval(t);
  }, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="hint">Loading&hellip;</p>;
  if (!rows.length) return <p className="empty hint">Your bullpens show up here as soon as you throw one.</p>;
  const pretty = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <>
      <p className="hint">On target and in the zone count only pitches that were called. Compare yourself with yourself.</p>
      {rows.map((b) => (
        <section key={`${b.date}-${b.thrown}-${b.scored}-${b.highMph}`} className="panel pen">
          <div className="row">
            <h2 className="grow">{pretty(b.date)}{b.effort ? ` · ${b.effort}` : ''}</h2>
            {b.live && <span className="pill warn">In progress</span>}
          </div>
          <div className="pen-stats">
            <div><strong>{b.thrown}</strong><span>pitches</span></div>
            <div><strong>{rate(b.targets, b.scored)}</strong><span>on target</span></div>
            <div><strong>{rate(b.zone, b.scored)}</strong><span>in the zone</span></div>
            <div><strong>{b.highMph !== null ? `${b.highMph}` : '\u2013'}</strong><span>{b.reads ? `top mph, avg ${Math.round(b.meanMph ?? 0)} (${b.reads} on radar)` : 'no radar'}</span></div>
          </div>
          {b.types.length > 1 && (
            <ul className="type-lines">
              {b.types.map((t) => (
                <li key={t.type}><strong>{t.type}</strong>: {t.thrown} thrown, on target {rate(t.targets, t.scored)}{t.highMph !== null ? `, top ${t.highMph}` : ''}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

/** Today's piece of the plan and every day up to his next bullpen. */
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** Built so far and the road to a full game, from the coach's plan. Dates are the earliest if every step goes well. */
function RoadToGame({ gp: raw, dates }: { gp: GamePlanDays & { built?: number; target?: number; fullBy?: string | null }; dates?: Set<string> | null }) {
  if (!raw.target) return null;
  // Outing dates land on team throwing days, so the road matches the schedule.
  const road = snapRoad(raw.road, undefined, dates);
  const next = raw.next ? { ...raw.next, date: raw.road[0]?.date === raw.next.date ? road[0].date : snapToThrowDay(raw.next.date, undefined, dates) } : null;
  const gp = { ...raw, next, road, fullBy: raw.fullBy && road.length ? road[road.length - 1].date : raw.fullBy };
  const line = gp.state === 'catch-play' ? 'Catch play first, then your first 20-pitch outing.'
    : gp.state === 'holding' ? 'Next outing repeats your last one. Your coach will tell you why.'
      : gp.state === 'full' ? 'You are built up to a full game.'
        : null;
  return (
    <section className="panel road" aria-label="Road to a full game">
      <h2>Road to a full game</h2>
      <p className="big-line"><strong>{gp.built ?? 0}</strong> of {gp.target} pitches built</p>
      {line && <p>{line}</p>}
      {gp.next && <p>Next outing: <strong>{gp.next.pitches} pitches</strong>, {shortDate(gp.next.date)} at the earliest.</p>}
      {gp.road.length > 1 && (
        <ol className="road-steps">{gp.road.slice(1).map((m) => <li key={m.date}>{shortDate(m.date)}: {m.pitches}</li>)}</ol>
      )}
      {gp.fullBy && gp.state !== 'full' && <p className="hint">Full game by {shortDate(gp.fullBy)} if every step feels good. Pain or a bad check-in always comes first; missed days are never made up.</p>}
    </section>
  );
}

export function Cycle({ kept, checkedIn, hist, hold, feel, lastBullpen, gamePlan, playerId, dates, pen, track, step }: { kept?: ReadonlySet<string>; checkedIn?: boolean; hist?: Entry[] | null; hold?: Hold | null; track?: Track | null; step?: (date: string) => Step | null; pen?: (date: string) => string | null; dates?: Set<string> | null; feel: Feel; lastBullpen: string | null; gamePlan?: GamePlanDays | null; playerId: string }) {
  const today = boiseDay();
  const fromCoach = daysFromGamePlan(gamePlan, today);
  const days = fromCoach ?? schedule(today, lastBullpen, undefined, undefined, dates);
  const [pick, setPick] = useState(0);
  const yesterday = addDays(today, -1);
  const [yDone, setYDone] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (fromCoach) return;
    logs(client('player')).armCare([playerId], yesterday).then((r) => setYDone(r.find((x) => x.day === yesterday)?.done ?? null), () => setYDone(undefined));
  }, [playerId, yesterday, !!fromCoach]);
  const carry = !fromCoach && yDone !== undefined ? carryFromYesterday(schedule(yesterday, lastBullpen, undefined, 1, dates)[0].role, yDone, days[0].role, feel) : null;
  const sel = days[Math.min(pick, days.length - 1)];
  const label = (d: string, i: number) => (i === 0 ? 'Today' : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }));
  const stateOn = (d: string): ArmState => (hist ? armStateOn(hist, hold, today, d) : d === today ? stateFromFeel(feel) : stateFromFeel('good'));
  const arm = stateOn(sel.date);
  const focused = dayPlan(arm, track, sel.role, step?.(sel.date) ?? null, sel.date);
  const plan = withPen(pick === 0 && carry && canCarry(arm) ? withCarry(focused.plan, carry) : focused.plan, sel.throwing ? null : pen?.(sel.date) ?? null);
  const ticks = useTicks(playerId, days[0].role, pick === 0 ? plan.blocks.map((b) => b.title) : []);
  const doneN = ticks.done.length + (checkedIn ? 1 : 0);
  const streak = dayStreak(ticks.done.length ? new Set([...(kept ?? []), today]) : kept ?? new Set(), today);
  const title = fromCoach ? 'Until your next outing' : 'Your week';
  return (
    <>
      {today >= FIRST_PRACTICE && freshGamePlan(gamePlan, today) && <RoadToGame gp={gamePlan!} dates={dates} />}
      {pick === 0 && <DayTop streak={streak} done={doneN} total={ticks.total + (checkedIn ? 1 : 0)} />}
      <section aria-label={title}>
        <div className="cycle" role="tablist" aria-label={title}>
          {days.map((d, i) => (
            <button key={d.date} role="tab" aria-selected={i === pick} className={`cycle-day ${i === pick ? 'on' : ''} role-${d.role}`} onClick={() => setPick(i)}>
              <span className="cycle-when">{label(d.date, i)}</span>
              <span className="cycle-num">{Number(d.date.slice(8))}</span>
              <span className="cycle-what">{soreWord(stateOn(d.date), d.role) ?? dayWord(track, d.role, d.date, step?.(d.date) ?? null)}</span>
            </button>
          ))}
        </div>
        {pick > 0 && <p className="hint">If your arm feels good that day.</p>}
        {sel.throwing && arm.stage === 'full' && <p className="panel throw-line"><strong>{sel.throwing}</strong></p>}
        <PlanView plan={plan} feel={feelOf(arm)} day={null} onReset={() => setPick(0)} resetLabel="Back to today" hideReset={pick === 0} quiet ticks={pick === 0 ? ticks : undefined} checkedIn={pick === 0 && checkedIn} focus={focused.focus} note={pick === 0 && canCarry(arm) ? carry?.line : null} />
        {pick === 0 && arm.stage === 'full' && sel.role !== 'bullpen' && ticks.done.includes(DAILY_TITLE) && (
          <details className="panel second-round">
            <summary><strong>Want a second round?</strong></summary>
            <p className="hint">Do the six again tonight, at least 6 hours after the first. Skip it if your arm feels tired or sore.</p>
            <ExerciseItems items={dailySix.items} />
          </details>
        )}
      </section>
    </>
  );
}

/** A missed set can only move onto a normal or lighter day, never onto a day where the arm comes first. */
const canCarry = (s: ArmState) => s.stage === 'full' || s.stage === 'light';

/** One day of his plan: the sore-arm plan when his arm comes first, otherwise the day with his focus in it. */
export function dayPlan(arm: ArmState, track: Pick<Track, 'main' | 'second'> | null | undefined, role: Role, step: Step | null, date: string): { plan: Plan; focus: FocusToday | null } {
  const first = sorePlan(arm, role);
  return first ? { plan: first, focus: null } : withTrack(planForRole('good', role), track, role, 'good', step, date);
}

/** Arm care: by his check-in when there is one, otherwise by asking how the arm feels. */
export function PlanFlow({ fixedFeel }: { fixedFeel?: Feel }) {
  const [feel, setFeel] = useState<Feel | null>(fixedFeel ?? null);
  const [day, setDay] = useState<DayKind | null>(null);
  const plan = feel ? planFor(feel, day) : null;

  function reset() {
    if (!fixedFeel) setFeel(null);
    setDay(null);
    if (!navigator.userAgent.includes('jsdom')) window.scrollTo(0, 0);
  }

  if (!feel) return (
    <section aria-labelledby="q-feel">
      <h2 id="q-feel">How does your arm feel today?</h2>
      <div className="stack">
        {FEELS.map((f) => (
          <button key={f.id} className={`btn big choose feel-${f.id}`} onClick={() => setFeel(f.id)}>
            <span className="pick-label">{f.label}</span>
            <span className="pick-hint">{f.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );

  if (!plan) return (
    <section aria-labelledby="q-day">
      {!fixedFeel && <p className="hint">Arm: <strong>{FEELS.find((f) => f.id === feel)!.label}</strong> <button className="btn ghost" onClick={reset}>Change</button></p>}
      <h2 id="q-day">What kind of day is it?</h2>
      <div className="day-picks">
        {DAYS.map((d) => (
          <button key={d.id} className="btn big choose" onClick={() => setDay(d.id)}>
            <span className="pick-label">{d.label}</span>
            <span className="pick-hint">{d.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );

  return <PlanView plan={plan} feel={feel} day={day} onReset={reset} resetLabel={fixedFeel ? 'Pick another kind of day' : 'Start over'} hideReset={fixedFeel === 'pain'} />;
}

/** Today's bullpen, written into the Throwing step. */
export function withPen(plan: Plan, line: string | null): Plan {
  return line ? { ...plan, blocks: plan.blocks.map((b) => (b.title === 'Throwing' ? { ...b, note: `${line.replace(/^Bullpen: /, '')} If anything starts to hurt, stop and tell your coach.` } : b)) } : plan;
}

export function PlanView({ checkedIn, ticks, plan, feel, day, onReset, resetLabel, hideReset, quiet, note, focus }: { checkedIn?: boolean; ticks?: ReturnType<typeof useTicks>; focus?: FocusToday | null; plan: Plan; feel: Feel; day: DayKind | null; onReset: () => void; resetLabel: string; hideReset?: boolean; quiet?: boolean; note?: string | null }) {
  const dayLabel = day ? DAYS.find((d) => d.id === day)!.label : null;
  return (
    <section aria-live="polite">
      {!quiet && <p className="hint">{FEELS.find((f) => f.id === feel)!.label}{dayLabel && feel !== 'pain' ? ` · ${dayLabel}` : ''}</p>}
      <div className={`panel ${plan.stop ? 'hold' : ''}`}>
        {focus && !plan.stop && <p className="focus-line"><span>{focus.label}</span><strong>{focus.line}</strong></p>}
        <p className="big-word">{plan.headline}</p>
        {plan.say.length > 0 && <ul className="say">{plan.say.map((s) => <li key={s}>{s}</li>)}</ul>}
        {note && <p className="moved-line">{note}</p>}
      </div>
      {plan.next && (
        <section className="panel next-days">
          <h2>{plan.nextTitle ?? 'Tomorrow, by your number'}</h2>
          <dl>{plan.next.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </section>
      )}
      {plan.blocks.length > 0 && (
        <section className="panel">
          <StepList checkedIn={checkedIn} blocks={plan.blocks} done={ticks?.done} busy={ticks?.busy} onTick={ticks && ((t) => void ticks.tick(t))} />
          {ticks && <p className="hint">Tap a number when it’s done. Your coach sees this.</p>}
          {ticks?.error && <p className="error" role="alert">{ticks.error}</p>}
        </section>
      )}
      {PLAN_STATUS === 'draft' && !plan.stop && <p className="hint draft-line">Draft routine, still being reviewed by your coaches.</p>}
      {!hideReset && <button className="btn big" onClick={onReset}>{resetLabel}</button>}
    </section>
  );
}
