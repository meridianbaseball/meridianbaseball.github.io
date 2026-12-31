// Exercise videos: the coach picks one YouTube clip per exercise; every player on the team sees it.
// Links only to youtube.com or youtu.be (the server checks too). Played inside the page from youtube-nocookie.com.
import { createContext, useContext, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Videos = Record<string, string>;
const CLIP_IDS: Record<string, string> = {
  openBooks: 'rDviWORCWEw',
  hip9090: 'HUZimFZJZWU',
  shoulderStretch: 'veZWtNGOxhE',
  stretchAgain: 'veZWtNGOxhE',
  balanceReach: 'UoMSMdMKfBY',
  dynamic: 'eyTrb_hZmXM',
  rowRotate: 'dxCewM-qD5E',
  reverseThrow: 'LCQa3l7_3P0',
  forwardThrow: '13qR8K7sKh4',
  bandPunch: 'ph3tbbjhpLk',
  hammerTurns: 'sK8iCs9kIfA',
  fingertipSqueeze: 'UskDqKtrC2w',
  lightEr: 'UfAPciJFeXc',
  catchPlay: 'T5bQXpGpjYs',
  maxLongToss: 'T5bQXpGpjYs',
  easyCatch: 'QlRgO2tIJTo',
  pulldowns: 'FK_zhKOdB_s',
  rocker: 'mM_QjE7sp9g',
  walkingWindup: '6nspEsTRcLU',
  pivotPickoff: 'T_NyRNM2t2U',
  changeupCatch: '9CzbPIQfXmM',
  sideLyingEr: 'A1_3p0U96Kk',
  slowEr: 'A1_3p0U96Kk',
  proneYT: 'DC5pFL8WRT8',
  d2Diagonal: 'X6pA0qqrun4',
  scaption: '2o3MD-DfiI0',
  proneRowEr: 'ZPlHVIfQIeQ',
  elbowCurlPress: 'uA_idJVmN6k',
  forearmGrip: 'sK8iCs9kIfA',
  forearmSix: '7cTLeei52e8',
  fingers: '364S7lBXjeo',
  wallHold: 'xZKlQlkAeZA',
  rollDown: 'PJICeD39fMM',
  deadBug: 'g_BYB0R-4Ws',
  singleLegBridge: 'kZwLhgwfkwc',
  sideLyingLegLift: 'g9FtnmsIYgI',
  sidePlank: 'Np5FR3qN3Gg',
  core: 'Np5FR3qN3Gg',
  birdDog: 'KA0ekfSePrQ',
  threadNeedle: '4qLJhgvK71M',
  squeezeCarry: 'm7iiTYfRy9A',
  broadJump: 'z1IDJMMg024',
  medballRotation: 'Ag6_mULNObk',
  bodySplitSquat: 'REflwhg0jNs',
  trapBar: 'rwJNvvosInU',
  squat: '6mf0oa2GGUc',
  splitSquat: '8kvZmrlOo2M',
  chinUps: 'T78xCiw_R6g',
  pushUps: 'WDIpL0pjun0',
  singleLegRdl: 'b9bHy3ojQWA',
  oneArmRow: 'l5qelXL5nfs',
  cableChop: 'EuEuhdFYlCY',
  startRoutine: 'MeNseDHe5gc',
};
/** Built-in clips, until a coach saves his own pick for that exercise. Picked by Claude from titles and still pictures; RJ watches them. */
export const DEFAULT_VIDEOS: Videos = Object.fromEntries(Object.entries(CLIP_IDS).map(([id, v]) => [id, `https://www.youtube.com/watch?v=${v}`]));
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

/** A small mark on the exercise line, so he can see there is a clip before opening it. */
export function VideoMark({ id }: { id: string }) {
  const url = useContext(VideoContext)[id] ?? DEFAULT_VIDEOS[id];
  return url && youtubeId(url) ? <span className="vid-mark">&#9654; Video and how</span> : null;
}

export function WatchVideo({ id, label = 'Watch video' }: { id: string; label?: string }) {
  const url = useContext(VideoContext)[id] ?? DEFAULT_VIDEOS[id];
  const [open, setOpen] = useState(false);
  const vid = url ? youtubeId(url) : null;
  if (!vid) return null;
  return (
    <div className="ex-video">
      {open
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1`} title="Exercise video" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
        : <button type="button" className="btn watch" onClick={() => setOpen(true)}>&#9654; {label}</button>}
    </div>
  );
}
