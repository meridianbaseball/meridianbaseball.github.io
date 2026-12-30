// Exercise videos: the coach picks one YouTube clip per exercise; every player on the team sees it.
// Links only to youtube.com or youtu.be (the server checks too). Played inside the page from youtube-nocookie.com.
import { createContext, useContext, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Videos = Record<string, string>;
export const VideoContext = createContext<Videos>({});

export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (!/^(www\.|m\.)?(youtube\.com|youtu\.be)$/.test(u.hostname)) return null;
    if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.pathname === '/watch') return u.searchParams.get('v');
    const m = /^\/(shorts|embed|live)\/([\w-]{6,})/.exec(u.pathname);
    return m ? m[2] : null;
  } catch { return null; }
}

export function searchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name.replace(/\(.*\)/, '').trim()} exercise baseball pitchers`)}`;
}

export async function loadVideos(sb: SupabaseClient): Promise<Videos> {
  const { data, error } = await sb.from('exercise_videos').select('exercise_id, url');
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [(r as { exercise_id: string }).exercise_id, (r as { url: string }).url]));
}

export async function saveVideo(sb: SupabaseClient, exerciseId: string, url: string | null): Promise<void> {
  const team = await sb.rpc('coach_team');
  if (team.error) throw new Error(team.error.message);
  const res = url
    ? await sb.from('exercise_videos').upsert({ team_id: team.data, exercise_id: exerciseId, url: url.trim(), updated_at: new Date().toISOString() })
    : await sb.from('exercise_videos').delete().eq('exercise_id', exerciseId);
  if (res.error) throw new Error(/check/i.test(res.error.message) ? 'Paste a youtube.com or youtu.be link.' : res.error.message);
}

/** Loads the team's videos once with whichever client this page signs in with. */
export function useVideos(getClient: (() => Promise<SupabaseClient>) | null): Videos {
  const [v, setV] = useState<Videos>(() => { try { return JSON.parse(localStorage.getItem('exercise.videos') ?? '{}'); } catch { return {}; } });
  useEffect(() => {
    if (!getClient) return;
    let live = true;
    getClient().then(loadVideos).then((x) => { if (live) { setV(x); localStorage.setItem('exercise.videos', JSON.stringify(x)); } }, () => undefined);
    return () => { live = false; };
  }, [getClient]);
  return v;
}

export function WatchVideo({ id }: { id: string }) {
  const url = useContext(VideoContext)[id];
  const [open, setOpen] = useState(false);
  const vid = url ? youtubeId(url) : null;
  if (!vid) return null;
  return (
    <div className="ex-video">
      {open
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1`} title="Exercise video" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
        : <button type="button" className="btn watch" onClick={() => setOpen(true)}>&#9654; Watch video</button>}
    </div>
  );
}
