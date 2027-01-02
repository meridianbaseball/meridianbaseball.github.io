// Exercise videos: the coach picks one YouTube clip per exercise; every player on the team sees it.
// Links only to youtube.com or youtu.be (the server checks too). Played inside the page from youtube-nocookie.com.
import { createContext, useContext, useState } from 'react';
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
  elbowBands: 'shorts/oHNQtbozomY',
  fingertipHold: '82pfghznmmo',
  pushUpPlus: 'shorts/vttuFrrxIh8',
  barHang: 'jfHDdwvxiKM',
  sleeperStretch: 'ZqCu5qnlc1E',
  rocker: 'mM_QjE7sp9g',
  walkingWindup: 'shorts/x0AJaedcHqU',
  pivotPickoff: 'T_NyRNM2t2U',
  sideLyingEr: 'A1_3p0U96Kk',
  proneYT: 'p5M9EINFTDI',
  singleLegBridge: 'kZwLhgwfkwc',
  medballRotation: 'Ag6_mULNObk',
  bodySplitSquat: 'REflwhg0jNs',
  squat: 'shorts/iZTxa8NJH2g',
  hexBar: 'Vu4oXIRzx7w',
  bench: 'shorts/0cXAp6WhSj4',
  startRoutine: 'MeNseDHe5gc',
  // The pitch library (lib/pitches.ts).
  'pitch-half': '4pCH0ghe20I',
  'pitch-fourSeam': 'YQkUrg4obaA',
  'pitch-twoSeam': '9SWtzHA7cuU',
  'pitch-sinker': 'YnweswvmL1c',
  'pitch-oneSeam': 'Xb0KRfc4g6k',
  'pitch-cutter': 'jlkqclvn6zg',
  'pitch-circle': 'ucZk9xJ0-aM',
  'pitch-threeFinger': '3JL-rMQLyNE',
  'pitch-kick': 'nXHXvtLelR4',
  'pitch-vulcan': 'XQhWPN87b3c',
  'pitch-palmball': '_6WV7ois3Rw',
  'pitch-splitter': 'oOpVU4H1cu8',
  'pitch-forkball': 'dw_K1VGsWtc',
  'pitch-curve': 'vg3W-kJYTi0',
  'pitch-curve126': 'FhT4dNhEsmM',
  'pitch-knuckleCurve': 'aAif9SROmJE',
  'pitch-slurve': 'y11hgeDTZa8',
  'pitch-slider': 'XwJ4oV6jBnM',
  'pitch-gyro': '2JCx_3hF0ko',
  'pitch-sweeper': 'P3GT7HbfIjs',
  'pitch-deathBall': 'THd6Ch2VMks',
  'pitch-splinker': 'shorts/OI8VtXRCDpA',
  'pitch-knuckleball': 'acvpOeJDUH4',
  'pitch-screwball': 'oCEP3Yhegzk',
  'pitch-eephus': 'S-SMdTQ0vag',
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

const secs = (t: string | null): number => { const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t ?? ''); return m ? +(m[1] ?? 0) * 3600 + +(m[2] ?? 0) * 60 + +(m[3] ?? 0) : 0; };
/** The part of a longer video that shows this move: ?t=95&end=120 plays 1:35 to 2:00. */
export function clipOf(url: string): string {
  try {
    const q = new URL(url.trim()).searchParams;
    const [from, to] = [secs(q.get('t') ?? q.get('start')), secs(q.get('end'))];
    return `${from ? `&start=${from}` : ''}${to > from ? `&end=${to}` : ''}`;
  } catch { return ''; }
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

/** One picture per move: with a video there is no moving drawing. */
export function useHasVideo(): (id: string) => boolean {
  const own = useContext(VideoContext);
  return (id) => !!youtubeId(own[id] ?? DEFAULT_VIDEOS[id] ?? '');
}

/** A small mark on the exercise line, so he can see there is a clip before opening it. */
export function VideoMark({ id, label = 'Video and how' }: { id: string; label?: string }) {
  const url = useContext(VideoContext)[id] ?? DEFAULT_VIDEOS[id];
  return url && youtubeId(url) ? <span className="vid-mark">{label}</span> : null;
}

export function WatchVideo({ id, label = 'Watch video' }: { id: string; label?: string }) {
  const url = useContext(VideoContext)[id] ?? DEFAULT_VIDEOS[id];
  const [open, setOpen] = useState(false);
  const vid = url ? youtubeId(url) : null;
  if (!vid) return null;
  return (
    <div className={`ex-video ${/\/shorts\//.test(url!) ? 'tall' : ''}`}>
      {open
        ? <iframe src={`https://www.youtube-nocookie.com/embed/${vid}?rel=0&playsinline=1${clipOf(url!)}`} title="Exercise video" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
        : <button type="button" className="btn watch" onClick={() => setOpen(true)}>&#9654; {label}</button>}
    </div>
  );
}
