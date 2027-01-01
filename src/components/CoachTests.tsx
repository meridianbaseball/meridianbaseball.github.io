// The Mental tab on a coach's own profile: the same two tests the players take, saved to his name.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from '../lib/playerApp';
import { PlayerSavvy, SavvyPanel, useMySavvy, type SavvyStart } from './Savvy';
import { MentalPanel, PlayerSigns, useMySigns, type SignsStart } from './Signs';

/** onSetUp makes his row on the server, which a coach profile has only once it has a login. */
export function CoachTests({ getClient, localId, playerId, onSetUp }: { getClient: () => Promise<SupabaseClient>; localId?: string; playerId?: string; onSetUp?: () => Promise<unknown> }) {
  const [id, setId] = useState<string | null | undefined>(playerId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const find = useCallback(async () => {
    if (playerId) { setId(playerId); return; }
    try {
      const row = must(await (await getClient()).from('players').select('id').eq('local_id', localId!).eq('active', true).maybeSingle()) as { id: string } | null;
      setId(row?.id ?? null); setError('');
    } catch { setError('The tests didn\u2019t load. Check your connection.'); }
  }, [getClient, localId, playerId]);
  useEffect(() => { void find(); }, [find]);
  if (id) return <Tests key={id} id={id} getClient={getClient} />;
  return (
    <section className="panel" aria-label="Tests">
      <h2>Tests</h2>
      {id === null && onSetUp && <>
        <p>Take the same tests the players do. This also makes this coach a player login.</p>
        <button className="btn primary big" disabled={busy} onClick={() => { setBusy(true); setError(''); onSetUp().then(find, (e: Error) => setError(e.message)).finally(() => setBusy(false)); }}>{busy ? 'Setting up\u2026' : 'Set up the tests'}</button>
      </>}
      {id === undefined && !error && <p className="hint">Loading&hellip;</p>}
      {error && <><p className="error" role="alert">{error}</p>{id === undefined && <button className="btn" onClick={() => void find()}>Try again</button>}</>}
    </section>
  );
}

function Tests({ id, getClient }: { id: string; getClient: () => Promise<SupabaseClient> }) {
  const signs = useMySigns(getClient, id);
  const savvy = useMySavvy(getClient, id, true);
  const [open, setOpen] = useState<{ signs: SignsStart } | { savvy: SavvyStart } | null>(null);
  const back = () => setOpen(null);
  if (open && 'signs' in open) return <PlayerSigns start={open.signs} mine={signs} playerId={id} getClient={getClient} onBack={back} />;
  if (open) return <PlayerSavvy start={open.savvy} mine={savvy} playerId={id} getClient={getClient} onBack={back} />;
  return <><MentalPanel mine={signs} onOpen={(x) => setOpen({ signs: x })} /><SavvyPanel mine={savvy} onOpen={(x) => setOpen({ savvy: x })} /></>;
}
