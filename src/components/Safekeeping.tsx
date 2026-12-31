import { useEffect, useState } from 'react';
import { db } from '../db';
import { exportAll, saveBackupFile } from '../lib/backup';
import { rebuildFromServer, teamKeyFromText, type RebuildResult } from '../lib/sync';
import { cloudOn, lastSaved, onCloudChange, pendingCount, photosOn, setPhotos, startRestore, syncCloud, turnOn } from '../lib/cloud';
import { coachLogin, coachSignIn, ensureCoach } from '../lib/playerApp';

const WEEK = 7 * 24 * 3600 * 1000;

/** Saves a backup through the share sheet (Save to Files, iCloud Drive, or email it to yourself). */
export async function backupNow(): Promise<boolean> {
  const json = await exportAll(db);
  const ok = await saveBackupFile(json, `meridian-baseball-backup-${new Date().toISOString().slice(0, 10)}.json`);
  if (ok) localStorage.setItem('lastBackup', new Date().toISOString());
  return ok;
}

export function backupDue(players: number): boolean {
  if (players === 0 || cloudOn()) return false;
  const last = localStorage.getItem('lastBackup');
  return !last || Date.now() - new Date(last).getTime() > WEEK;
}

/** On the roster: a weekly nudge to save a backup that leaves the phone. */
export function BackupNudge({ players }: { players: number }) {
  const [due, setDue] = useState(() => backupDue(players));
  const [busy, setBusy] = useState(false);
  if (!due || !backupDue(players)) return null;
  return (
    <div className="panel nudge" role="status">
      <p><strong>Save a backup.</strong> Your roster lives only on this phone. Deleting the app icon erases it.</p>
      <p className="hint">Tap Back up now, then Save to Files (iCloud Drive) or email it to yourself.</p>
      <button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); try { if (await backupNow()) setDue(false); } finally { setBusy(false); } }}>Back up now</button>
    </div>
  );
}

/** Settings: bring back names and helper-charted bullpens from the helper link. Only adds. */
export function RebuildPanel() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RebuildResult | null>(null);
  const [error, setError] = useState('');
  const key = teamKeyFromText(text);
  return (
    <section className="panel" id="rebuild">
      <h2>Lost your roster?</h2>
      <p className="hint">Paste the helper link you sent your helpers. This brings back the names your helpers saw (first name and last initial) and every bullpen a helper charted. It only adds: nothing on this phone is replaced or removed. Photos, full names and bullpens charted on this phone can&rsquo;t come back this way.</p>
      <textarea aria-label="Helper link" rows={3} value={text} onChange={(e) => { setText(e.target.value); setResult(null); setError(''); }} />
      {text.trim() && !key && <p className="error" role="alert">That doesn&rsquo;t look like a helper link.</p>}
      <button className="btn primary" disabled={!key || busy} onClick={async () => {
        setBusy(true); setError('');
        try { setResult(await rebuildFromServer(db, key!)); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      }}>{busy ? 'Rebuilding\u2026' : 'Rebuild'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <p role="status">
          Added {result.pitchersAdded} pitchers and {result.bullpensAdded} bullpens ({result.pitches} pitches).
          {result.pitchersKept + result.bullpensKept > 0 && ` Already here and left alone: ${result.pitchersKept} pitchers, ${result.bullpensKept} bullpens.`}
          {result.relinked && ' Helper sync is reconnected to your team.'}
          {' '}Add photos and full last names on each pitcher&rsquo;s page, then save a backup.
        </p>
      )}
    </section>
  );
}

/** Settings: automatic saving to the server, and getting everything back on a new phone by signing in. */
export function CloudPanel() {
  const [, bump] = useState(0);
  useEffect(() => onCloudChange(() => bump((n) => n + 1)), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showLogin, setShowLogin] = useState(false);
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const on = cloudOn();
  const login = coachLogin();
  const saved = lastSaved();
  const waiting = pendingCount();

  async function run(fn: () => Promise<string>) {
    setBusy(true); setMsg('');
    try { setMsg(await fn()); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="panel" id="cloud">
      <h2>Saved to the server</h2>
      {on ? (
        <>
          <p>On. Every change on this phone saves to the server by itself, and works without signal until you&rsquo;re back online. On a new phone, sign in with your coach login and it all comes back.</p>
          <p className="hint">{waiting ? `${waiting} changes waiting to save.` : saved ? `Everything saved, last ${new Date(saved).toLocaleString()}.` : 'First save in progress.'}</p>
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => run(async () => { const r = await syncCloud(db, await ensureCoach()); return `Saved ${r.sent}, brought in ${r.received}.`; })}>Save now</button>
            {login && <button className="btn ghost" onClick={() => setShowLogin(!showLogin)}>{showLogin ? 'Hide coach login' : 'Your coach login'}</button>}
          </div>
          {showLogin && login && <p className="private-box">Username: <strong>{login.username}</strong><br />Password: <strong>{login.password}</strong><br />Keep this somewhere safe. It&rsquo;s how you get everything back on a new phone.</p>}
          <label className="check"><input type="checkbox" checked={photosOn()} onChange={(e) => void setPhotos(db, e.target.checked)} /> Save photos and name recordings too</label>
        </>
      ) : (
        <>
          <p className="hint">Saves your roster, photos, bullpens, check-ins, notes and settings to the server by itself, so a new phone or a deleted app icon only needs your coach login. Only your team&rsquo;s coach logins can see it; players never can.</p>
          <button className="btn primary" disabled={busy} onClick={() => run(async () => {
            const sb = await ensureCoach();
            await turnOn(db);
            await syncCloud(db, sb);
            setShowLogin(true);
            return 'On. Write down or screenshot your coach login below: it\u2019s how you get everything back on a new phone.';
          })}>{busy ? 'Turning on\u2026' : 'Turn on automatic saving'}</button>
          <form className="stack restore-form" onSubmit={(e) => { e.preventDefault(); void run(async () => {
            await coachSignIn(u, p);
            startRestore();
            const r = await syncCloud(db, await ensureCoach());
            return r.received ? `Welcome back. Brought back ${r.received} saved records.` : 'Signed in. Nothing was saved for this team yet.';
          }); }}>
            <p className="label">New phone, or the app was deleted? Sign in to get everything back.</p>
            <div className="two">
              <label>Coach username<input autoCapitalize="none" value={u} onChange={(e) => setU(e.target.value)} required /></label>
              <label>Coach password<input type="password" value={p} onChange={(e) => setP(e.target.value)} required /></label>
            </div>
            <button className="btn" disabled={busy}>Sign in and bring everything back</button>
          </form>
        </>
      )}
      {msg && <p className="hint" role="status">{msg}</p>}
    </section>
  );
}
