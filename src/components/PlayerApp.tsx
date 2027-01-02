import { sendClips } from '../lib/clipCloud';
import { syncGames } from '../lib/gamedayStore';
import { NotACoach, cloudOn, syncCloud } from '../lib/cloud';
import { SIGNED_OUT, isOwner } from '../lib/me';
import { useEffect, useState } from 'react';
import { db, displayName } from '../db';
import {
  coachLogin, coachSignIn, ensureCoach, giveLogin, listPlayers, loginMessage, newPassword, playerAppOn, playerLink,
  removeLogin, setArmPermission, setTrainerProgram, syncPlayers, type Login, type RemotePlayer,
  parentOkLine, setCoachNote, setVideoOk,
} from '../lib/playerApp';
import { CoachNoteBox } from './CoachNote';
import { isPitcher } from '../lib/positions';
import { OwnPlanEditor } from './OwnPlan';
import type { Athlete } from '../types';

/** Keeps players' check-ins, bullpens and focus points moving while the coach app is open. */
export function PlayerSync() {
  const [on, setOn] = useState(playerAppOn);
  useEffect(() => {
    const enable = () => setOn(playerAppOn());
    window.addEventListener('player-app-on', enable);
    return () => window.removeEventListener('player-app-on', enable);
  }, []);
  useEffect(() => {
    if (!on) return;
    let busy = false;
    const go = () => {
      if (busy || document.visibilityState === 'hidden' || !navigator.onLine) return;
      busy = true;
      void (async () => {
        // The team's records first. Without them this phone could send players something another coach already changed.
        if (cloudOn()) {
          try { await syncCloud(db, await ensureCoach()); } catch (e) {
            if (e instanceof NotACoach && !isOwner()) window.dispatchEvent(new Event(SIGNED_OUT));
            return;
          }
        }
        await ensureCoach().then((sb) => syncGames(db, sb)).catch(() => undefined);
        await syncPlayers(db).catch(() => undefined);
        // Not waited on: a long video upload must not hold up check-ins and pitches.
        void ensureCoach().then(sendClips).catch(() => undefined);
      })().finally(() => { busy = false; });
    };
    go();
    const t = setInterval(go, 10000);
    document.addEventListener('visibilitychange', go);
    window.addEventListener('online', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); window.removeEventListener('online', go); };
  }, [on]);
  return null;
}

async function copy(text: string): Promise<boolean> {
  try {
    if (typeof navigator.share === 'function') await navigator.share({ text });
    else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}


/** On a player's page: his login, arm check-in permission, and a fresh password when he forgets. */
export function PlayerAppPanel({ athlete }: { athlete: Athlete }) {
  const [on] = useState(playerAppOn);
  const [remote, setRemote] = useState<RemotePlayer | null | undefined>(undefined);
  const [login, setLogin] = useState<Login | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<'permission' | 'remove' | 'video' | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    try {
      setRemote((await listPlayers()).find((p) => p.local_id === athlete.id) ?? null);
    } catch (e) {
      setError((e as Error).message);
      setRemote(null);
    }
  }
  useEffect(() => { if (on) void load(); }, [on, athlete.id]);

  if (!on || athlete.fictional) return null;
  const pitcher = athlete.staff || isPitcher(athlete);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  return (
    <section className="panel">
      <h2>Player app</h2>
      {remote === undefined && <p className="hint">Loading&hellip;</p>}
      {remote === null && (
        <>
          <p className="hint">No login yet. Only his name goes to the server.</p>
          <button className="btn primary" disabled={busy} onClick={() => act(async () => { setLogin(await giveLogin(athlete)); setCopied(false); })}>{busy ? 'Making login\u2026' : 'Give login'}</button>
        </>
      )}
      {login && (
        <div className="private-box">
          <p>Username: <strong>{login.username}</strong><br />Password: <strong>{login.password}</strong></p>
          <p className="hint">Send it to him privately. The password isn&rsquo;t shown again; you can make a new one any time.</p>
          <div className="row">
            <button className="btn primary" onClick={async () => setCopied(await copy(loginMessage(athlete.preferredName || athlete.firstName, login)))}>{copied ? 'Done' : 'Send or copy'}</button>
            <button className="btn ghost" onClick={() => setLogin(null)}>Hide</button>
          </div>
        </div>
      )}
      {remote && (
        <>
          <p>Username: <strong>{remote.username}</strong></p>
          {!pitcher && <p className="hint">He sees the team schedule, your note, and what his coaches put under Hitting, Fielding and Mental.</p>}
          {pitcher && !athlete.staff && <p className="hint">
            Parent OK: <strong>{parentOkLine(remote)}</strong>.
            {' '}Arm check-ins from his phone are <strong>{remote.arm_permission ? 'on' : 'off'}</strong>
            {remote.arm_permission ? '' : ' until then, and his photo stays on this phone'}. His bullpens and focus points show on his phone either way.
          </p>}
          {pitcher && !athlete.staff && <p className="hint">Parent OK for video: <strong>{remote.video_ok_at ? remote.video_ok_name ? `${remote.video_ok_name}, in the app` : 'recorded by a coach' : 'not yet, so his clips stay on the phone that added them'}</strong>.</p>}
          <div className="row">
            {pitcher && !remote.arm_permission && confirm !== 'permission' && (athlete.staff
              ? <button className="btn" disabled={busy} onClick={() => act(() => setArmPermission(remote.id, true))}>Turn arm check-ins on</button>
              : <button className="btn" onClick={() => setConfirm('permission')}>Record a parent OK by hand</button>)}
            {confirm === 'permission' && (
              <>
                <span>His parent said OK by text or on paper.</span>
                <button className="btn primary" disabled={busy} onClick={() => act(() => setArmPermission(remote.id, true))}>Turn on</button>
                <button className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button>
              </>
            )}
            {pitcher && !athlete.staff && remote.arm_permission && (confirm === 'video'
              ? <><span>His parent said OK to video by text or on paper.</span><button className="btn primary" disabled={busy} onClick={() => act(() => setVideoOk(remote.id, true))}>Record it</button><button className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button></>
              : remote.video_ok_at
                ? <button className="btn ghost" disabled={busy} onClick={() => act(() => setVideoOk(remote.id, false))}>Take back the video OK</button>
                : <button className="btn" onClick={() => setConfirm('video')}>Record a parent OK for video</button>)}
            {pitcher && remote.arm_permission && <button className="btn ghost" disabled={busy} onClick={() => act(() => setArmPermission(remote.id, false))}>Turn arm check-ins off</button>}
            <button className="btn" disabled={busy} onClick={() => act(async () => { setLogin(await newPassword(remote.id)); setCopied(false); })}>New password</button>
          </div>
          <CoachNoteBox key={remote.id + (remote.coach_note_at ?? '')} note={remote.coach_note ?? ''} at={remote.coach_note_at} onSave={async (t) => { await setCoachNote(await ensureCoach(), remote.id, t); await load(); }} />
          {pitcher && <OwnPlanEditor key={remote.id + remote.trainer_program.join('|')} lines={remote.trainer_program} note={remote.trainer_note} onSave={async (lines, note) => { await setTrainerProgram(await ensureCoach(), remote.id, lines, note); await load(); }} />}
          {confirm === 'remove' ? (
            <div className="row">
              <span>Remove {displayName(athlete)}&rsquo;s login and everything on the server for him? This phone keeps its records.</span>
              <button className="btn danger" disabled={busy} onClick={() => act(() => removeLogin(remote.id))}>Remove</button>
              <button className="btn ghost" onClick={() => setConfirm(null)}>Keep</button>
            </div>
          ) : isOwner() && (
            <button className="btn ghost danger-text" onClick={() => setConfirm('remove')}>Remove login</button>
          )}
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
