// Exercise videos: the coach picks one YouTube clip per exercise; every player on the team sees it.
// Links only to youtube.com or youtu.be (the server checks too). Played inside the page from youtube-nocookie.com.
import { createContext, useContext, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Videos = Record<string, string>;
/** 'shorts/' marks an upright clip, so the player opens upright too. */
const CLIP_IDS: Record<string, string> = {
  openBooks: 'rDviWORCWEw',
  hip9090: 'HUZimFZJZWU',
  shoulderStretch: 'veZWtNGOxhE',
  balanceReach: 'UoMSMdMKfBY',
  jog: 'Gcq4Iz1lYUE',
  swoops: '04TVhNwg_ZY',
  karaoke: 'shorts/aD0g6eN4rMM',
  skaters: 'WM4ex0Hm5Yw',
  hipTurns: 'b9pI1Y_RXWQ',
  firmFrontLeg: 'shorts/SWXtlcsslB4',
  buildUps: 'duFAlBczopY',
  squeezeCarry: 'km5_2EiiaLU',
  bandITY: 'shorts/zRyNvsfS6R0',
  bandChestFly: 'shorts/mz8CW7SyP9M',
  reverseThrowBall: 'vQhRkZ1iAVQ',
  reverseThrow: 'LCQa3l7_3P0',
  forwardThrow: 'shorts/mz8CW7SyP9M',
  hammerTurns: 'sK8iCs9kIfA',
  turnOverCurls: 'S7W55YN6J1g',
  wristCurls: 'shorts/rlDrkmZt7lU',
  sleeperStretch: 'ZqCu5qnlc1E',
  catchPlay: 'T5bQXpGpjYs',
  maxLongToss: 'shorts/ER-BL8IlUww',
  easyCatch: 'shorts/Mb5UUghPT9o',
  pulldowns: 'P0XrQSlnu1A',
  rocker: 'mM_QjE7sp9g',
  walkingWindup: 'shorts/x0AJaedcHqU',
  pivotPickoff: 'T_NyRNM2t2U',
  changeupCatch: 'shorts/BbaxqwS7cKo',
  sideLyingEr: 'A1_3p0U96Kk',
  proneYT: 'p5M9EINFTDI',
  singleLegBridge: 'kZwLhgwfkwc',
  medballRotation: 'Ag6_mULNObk',
  bodySplitSquat: 'REflwhg0jNs',
  movingTarget: 'ZKpq4mrQ5_s',
  penVelo: 'h8aHWkbofAY',
  penCommand: 'h8aHWkbofAY',
  penArsenal: 'h8aHWkbofAY',
  penArm: 'h8aHWkbofAY',
  squat: 'shorts/iZTxa8NJH2g',
  hexBar: 'Vu4oXIRzx7w',
  bench: 'shorts/0cXAp6WhSj4',
  startRoutine: 'MeNseDHe5gc',
};
/** Built-in clips, until a coach saves his own pick for that exercise. Picked by Claude from titles and still pictures; RJ watches them. */
export const DEFAULT_VIDEOS: Videos = Object.fromEntries(Object.entries(CLIP_IDS).map(([id, v]) => [id, v.startsWith('shorts/') ? `https://www.youtube.com/${v}` : `https://www.youtube.com/watch?v=${v}`]));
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

/** One picture per move: with a video there is no moving drawing. */
export function useHasVideo(): (id: string) => boolean {
  const own = useContext(VideoContext);
  return (id) => !!youtubeId(own[id] ?? DEFAULT_VIDEOS[id] ?? '');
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
    <div className={`ex-video ${/\/shorts\//.test(url!) ? 'tall' : ''}`}>
      {open
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1`} title="Exercise video" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
        : <button type="button" className="btn watch" onClick={() => setOpen(true)}>&#9654; {label}</button>}
    </div>
  );
}
