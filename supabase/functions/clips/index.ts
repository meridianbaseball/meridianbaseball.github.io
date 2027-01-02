// Slow-mo video: signs short-lived links to private storage (Cloudflare R2). The storage keys never leave the server.
// What a caller may reach is decided by the player_clips rules, by asking with his own login, never by the service key.
// upload: a coach gets a link to send one clip. links: a coach or the player himself gets links to watch.
// remove / remove_player: a coach deletes a clip, or every clip of one player, video first and then the row.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AwsClient } from 'npm:aws4fetch@1.0.20';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const HOUR = 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const env = (k: string) => Deno.env.get(k) ?? '';
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth) return json({ error: 'Sign in again.' }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  // R2_ENDPOINT is the S3 address Cloudflare shows with the key: https://<account>.r2.cloudflarestorage.com
  const store = env('R2_ENDPOINT').trim().match(/^https:\/\/[a-z0-9.]+\.r2\.cloudflarestorage\.com/)?.[0];
  if (!store || !env('R2_KEY_ID') || !env('R2_SECRET')) return json({ error: 'Video storage isn\u2019t set up yet.' }, 503);

  const me = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const r2 = new AwsClient({ accessKeyId: env('R2_KEY_ID').trim(), secretAccessKey: env('R2_SECRET').trim(), service: 's3', region: 'auto' });
  const at = (c: { id: string; player_id: string }) => `${store}/pitching-video/${c.player_id}/${c.id}`;
  const link = async (c: { id: string; player_id: string }, method: 'GET' | 'PUT') =>
    (await r2.sign(`${at(c)}?X-Amz-Expires=${HOUR}`, { method, aws: { signQuery: true } })).url;
  const drop = async (c: { id: string; player_id: string }) => {
    const res = await r2.fetch(at(c), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new Error(`storage ${res.status}`);
  };

  try {
    const { data: team } = await me.rpc('coach_team');
    const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(String).filter((x) => UUID.test(x)).slice(0, 50);
    if (body.action === 'links') {
      if (!ids.length) return json({ links: {} });
      const { data, error } = await me.from('player_clips').select('id, player_id').in('id', ids).eq('ready', true);
      if (error) throw error;
      return json({ links: Object.fromEntries(await Promise.all((data ?? []).map(async (c) => [c.id, await link(c, 'GET')]))) });
    }
    if (!team) return json({ error: 'Only a coach can do that.' }, 403);
    if (body.action === 'upload') {
      const { data, error } = await me.from('player_clips').select('id, player_id').in('id', ids).eq('ready', false).maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Clip not found.' }, 404);
      return json({ url: await link(data, 'PUT') });
    }
    if (body.action === 'remove' || body.action === 'remove_player') {
      const q = me.from('player_clips').select('id, player_id');
      const { data, error } = await (body.action === 'remove' ? q.in('id', ids) : q.eq('player_id', String(body.player_id)));
      if (error) throw error;
      for (const c of data ?? []) {
        await drop(c);
        const gone = await admin.from('player_clips').delete().eq('id', c.id);
        if (gone.error) throw gone.error;
      }
      return json({ removed: (data ?? []).length });
    }
    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    console.error('clips', body.action, (e as Error).message);
    return json({ error: 'That didn\u2019t work. Try again.' }, 500);
  }
});
