import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { callAccounts, must } from '../lib/playerApp';
import { coachInvite } from '../lib/coachInvite';
import { coachMe } from '../lib/me';

// One place for the coaching staff: every coach can add a coach, text a fresh sign-in link and fix a name.
// Removing one (which ends their access at once) stays with the pitching coach.
interface CoachRow { user_id: string; name: string | null; username: string | null; is_owner: boolean }

async function share(text: string): Promise<boolean> {
  try {
    if (typeof navigator.share === 'function') { await navigator.share({ text }); return false; }
    await navigator.clipboard.writeText(text);
    return true;
  } catch { return false; }
}

export function CoachStaff({ client, isOwner }: { client: () => Promise<SupabaseClient>; isOwner: boolean }) {
  const [rows, setRows] = useState<CoachRow[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [link, setLink] = useState<{ name: string; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [arm, setArm] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const sb = await client();
    setRows(must(await sb.from('coaches').select('user_id, name, username, is_owner').order('created_at')) as CoachRow[]);
  }, [client]);
  useEffect(() => { load().catch((e) => setError((e as Error).message)); }, [load]);

  async function run(key: string, fn: (sb: SupabaseClient) => Promise<void>) {
    setBusy(key); setError(''); setCopied(false);
    try { await fn(await client()); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(''); }
  }
  const label = (c: CoachRow) => `${c.is_owner ? 'Pitching coach' : c.name || c.username || 'Coach'}${(coachMe() ? c.user_id === coachMe()!.user_id : c.is_owner) ? ' (you)' : ''}`;

  return (
    <section className="panel coach-staff">
      <h2>Coaching staff</h2>
      {rows === null && !error && <p className="hint">Loading&hellip;</p>}
      {rows && (
        <ul className="staff-list">
          {rows.map((c) => (
            <li key={c.user_id}>
              {editing?.id === c.user_id ? (
                <form className="row" onSubmit={(e) => { e.preventDefault(); const n = editing.name; void run(c.user_id, async (sb) => { const { error: err } = await sb.rpc('rename_coach', { coach_user: c.user_id, new_name: n }); if (err) throw new Error(err.message); setEditing(null); }); }}>
                  <input aria-label="Coach's name" value={editing.name} onChange={(e) => setEditing({ id: c.user_id, name: e.target.value })} required maxLength={40} autoFocus />
                  <button className="btn primary small" disabled={busy === c.user_id}>Save</button>
                  <button type="button" className="btn ghost small" onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <strong>{label(c)}</strong>
                  {!c.is_owner && (
                    <span className="row">
                      <button className="btn small" disabled={!!busy} onClick={() => void run(c.user_id, async (sb) => {
                        const o = await callAccounts(sb, { action: 'reset_coach_password', user_id: c.user_id });
                        setLink({ name: c.name || 'them', text: coachInvite(o.username, o.password) });
                      })}>{busy === c.user_id ? 'Making link\u2026' : 'Send link'}</button>
                      <button className="btn ghost small" onClick={() => { setArm(null); setEditing({ id: c.user_id, name: c.name ?? '' }); }}>Rename</button>
                      {isOwner && (arm === c.user_id
                        ? <button className="btn danger small" onClick={() => { setArm(null); void run(c.user_id, async (sb) => { await callAccounts(sb, { action: 'remove_coach', user_id: c.user_id }); }); }}>Tap again to remove</button>
                        : <button className="btn ghost small" onClick={() => setArm(c.user_id)}>Remove</button>)}
                    </span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {link && (
        <div className="private-box stack">
          <p>A new link for <strong>{link.name}</strong>. Any older link stops working. Text it only to them.</p>
          <button className="btn primary big" onClick={async () => setCopied(await share(link.text))}>Send {link.name} the link</button>
          {copied && <p className="ok" role="status">Copied.</p>}
          <button className="btn ghost" onClick={() => setLink(null)}>Done</button>
        </div>
      )}
      <form className="row add-coach" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); void run('add', async (sb) => {
        const o = await callAccounts(sb, { action: 'add_coach', name: n });
        setLink({ name: n, text: coachInvite(o.username, o.password) });
        setName('');
      }); }}>
        <label>New coach&rsquo;s name<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} /></label>
        <button className="btn primary" disabled={busy === 'add'}>{busy === 'add' ? 'Adding\u2026' : 'Add coach'}</button>
      </form>
      <p className="hint">{isOwner ? 'Remove ends that coach\u2019s access right away.' : 'Coach Rouse removes coaches.'}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
