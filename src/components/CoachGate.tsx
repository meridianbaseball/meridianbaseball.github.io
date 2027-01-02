// The door for the other coaches. Past it is the same app the pitching coach has, on the same records.
// The pitching coach's own page opens straight to the app; only a coach who was signed in and no longer is sees this there.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { db } from '../db';
import { NotACoach, cloudOn, lastSaved, pendingCount, startRestore, syncCloud, wipePhone } from '../lib/cloud';
import { readInvite } from '../lib/coachInvite';
import { SIGNED_OUT, coachMe, isOwner } from '../lib/me';
import { adoptOldSignIn, client, coachLogin, coachSignIn, rememberCoach } from '../lib/playerApp';
import { Brand } from './Brand';

type Step = { at: 'in' } | { at: 'form' } | { at: 'loading' } | { at: 'retry'; why: string } | { at: 'switch'; username: string; password: string };

/** This phone already holds the team: signed in, and everything brought in at least once. */
const ready = () => !!(coachMe() || coachLogin()) && cloudOn() && !!lastSaved();

export function CoachGate({ coachPage, children }: { coachPage: boolean; children: ReactNode }) {
  const [step, setStep] = useState<Step>(() => (ready() || !coachPage ? { at: 'in' } : { at: 'loading' }));
  const [error, setError] = useState('');

  /** Signed in: note who this is, then bring the team's records onto the phone. */
  const enter = useCallback(async () => {
    setStep({ at: 'loading' });
    try {
      const sb = client('coach');
      const me = await rememberCoach(sb);
      if (!me) {
        await sb.auth.signOut();
        await wipePhone(db);
        throw new NotACoach('That login is not a coach login.');
      }
      startRestore();
      await syncCloud(db, sb);
      window.dispatchEvent(new Event('player-app-on'));
      setStep({ at: 'in' });
    } catch (e) {
      if (e instanceof NotACoach) { setError(e.message); setStep({ at: 'form' }); } else setStep({ at: 'retry', why: navigator.onLine ? (e as Error).message : 'No signal.' });
    }
  }, []);

  const signIn = useCallback(async (username: string, password: string, wrong: string) => {
    setError('');
    const before = coachMe();
    const was = coachLogin()?.username;
    try { await coachSignIn(username, password); } catch { setError(wrong); setStep({ at: 'form' }); return; }
    // A different coach on this phone starts clean, so one coach's unsent changes never go up under another's name.
    const { data } = await client('coach').auth.getSession();
    if ((before && before.user_id !== data.session?.user.id) || (!before && was && was !== username.trim().toLowerCase())) {
      const session = localStorage.getItem('mpl-coach');
      await wipePhone(db);
      if (session) localStorage.setItem('mpl-coach', session);
      localStorage.setItem('playerApp.coachLogin', JSON.stringify({ username: username.trim().toLowerCase(), password }));
    }
    await enter();
  }, [enter]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !coachPage) return;
    started.current = true;
    void (async () => {
      const invite = readInvite(window.location.hash);
      if (invite) {
        window.history.replaceState(null, '', window.location.pathname);
        if (!ready()) return signIn(invite.username, invite.password, 'That link didn\u2019t work. Sign in below, or ask for a new one.');
        // His own link again, or a link opened on someone else's phone: never switch without asking.
        if (coachLogin()?.username !== invite.username) setStep({ at: 'switch', ...invite });
        return;
      }
      if (ready()) return;
      adoptOldSignIn();
      const { data } = await client('coach').auth.getSession();
      if (data.session) await enter(); else setStep({ at: 'form' });
    })();
  }, [coachPage, enter, signIn]);

  useEffect(() => {
    const out = () => {
      if (isOwner()) return;
      void (async () => {
        await client('coach').auth.signOut({ scope: 'local' }).catch(() => undefined);
        // Anything not sent yet stays, hidden, for when he signs back in.
        if (!pendingCount()) await wipePhone(db);
        setError('Sign in again. If your login doesn\u2019t work, ask another coach for a new link.');
        setStep({ at: 'form' });
      })();
    };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  if (step.at === 'in') return <>{children}</>;
  return (
    <div className="app">
      <Brand />
      <main>
        {step.at === 'loading' && <p className="hint" role="status">Bringing in the team&hellip;</p>}
        {step.at === 'retry' && (
          <section className="panel stack">
            <p>The team didn&rsquo;t finish loading. {step.why}</p>
            <button className="btn primary big" onClick={() => void enter()}>Try again</button>
          </section>
        )}
        {step.at === 'switch' && (
          <section className="panel stack">
            <p>This phone is already signed in as <strong>{coachMe()?.name || coachLogin()?.username}</strong>. The link is for <strong>{step.username}</strong>.</p>
            <button className="btn primary big" onClick={() => setStep({ at: 'in' })}>Stay signed in</button>
            <button className="btn ghost" disabled={pendingCount() > 0} onClick={() => void signIn(step.username, step.password, 'That link didn\u2019t work. Sign in below, or ask for a new one.')}>Switch to {step.username}</button>
            {pendingCount() > 0 && <p className="hint">Changes on this phone are still saving, so it can&rsquo;t switch yet.</p>}
          </section>
        )}
        {step.at === 'form' && <SignIn error={error} onSignIn={(u, p) => signIn(u, p, 'That username and password don\u2019t match.')} />}
      </main>
    </div>
  );
}

function SignIn({ error, onSignIn }: { error: string; onSignIn: (username: string, password: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="stack signin" onSubmit={(e) => { e.preventDefault(); setBusy(true); void onSignIn(name, pw).finally(() => setBusy(false)); }}>
      <h1>Coach sign in</h1>
      <label>Username<input autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" autoCapitalize="none" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? 'Signing in\u2026' : 'Sign in'}</button>
      <p className="hint">Any Meridian coach can send you a login.</p>
    </form>
  );
}
