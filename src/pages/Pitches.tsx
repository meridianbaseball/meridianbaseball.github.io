// The pitch library for coaches: every grip and video, with a link to switch any video. Players see the same library in their app.
import { useEffect, useState } from 'react';
import { HalfCard, PitchLibrary } from '../components/PitchBook';
import { loadReviews, saveReview } from '../lib/gripReviews';
import type { Reviews } from '../lib/grips';
import { HALF_VIDEO, videoId } from '../lib/pitches';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { useMoves, type Moves } from '../plan/moves';
import { DEFAULT_VIDEOS, VideoContext, saveVideo, youtubeId } from '../plan/videos';

export function PitchesPage() {
  const on = playerAppOn();
  const m = useMoves(on ? ensureCoach : null);
  const [reviews, setReviews] = useState<Reviews | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!on) return;
    let live = true;
    ensureCoach().then(loadReviews).then((r) => { if (live) setReviews(r); }, (e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [on]);
  return (
    <VideoContext.Provider value={m.videos}>
      <div>
        <header className="page-head"><h1>Pitches</h1></header>
        <HalfCard more={on && <SwitchVideo id={HALF_VIDEO} name="Tom House, cut the ball in half" m={m} />} />
        {error && <p className="error" role="alert">Can&rsquo;t check grips right now. {error}</p>}
        <PitchLibrary reviews={reviews ?? {}} check={reviews ? { onReview: async (r) => { await saveReview(await ensureCoach(), r); setReviews((x) => ({ ...x, [r.pitch_id]: r })); } } : undefined} extra={(p) => (on ? <SwitchVideo id={videoId(p.id)} name={p.name} m={m} /> : null)} />
        <Sources />
      </div>
    </VideoContext.Provider>
  );
}

function SwitchVideo({ id, name, m }: { id: string; name: string; m: Moves }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  if (!open) return <p><button className="btn small ghost" aria-label={`Switch video: ${name}`} onClick={() => { setUrl(m.videos[id] ?? DEFAULT_VIDEOS[id] ?? ''); setMsg(''); setOpen(true); }}>Switch video</button></p>;
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      const u = url.trim();
      if (u && !youtubeId(u)) { setMsg('Paste a link from youtube.com or youtu.be.'); return; }
      try { await saveVideo(await ensureCoach(), id, u && u !== DEFAULT_VIDEOS[id] ? u : null); await m.reload(); setOpen(false); } catch (err) { setMsg((err as Error).message); }
    }}>
      <label>YouTube link<input inputMode="url" autoCapitalize="none" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      <a className="btn" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`how to throw ${name} baseball grip`)}`}>Find on YouTube</a>
      <p className="hint">Leave the link blank for the original video.</p>
      {msg && <p className="error" role="alert">{msg}</p>}
      <div className="row"><button className="btn primary">Save</button><button type="button" className="btn ghost" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}

const A = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
/** For coaches only: what is measured, what is coaching, and what nobody has tested. */
function Sources() {
  return (
    <details className="panel fold">
      <summary><span className="fold-title">What the research says</span><span className="fold-value">Coaches</span></summary>
      <div className="fold-body">
        <p><strong>Cutting the ball in half is coaching.</strong> It and the eighth-of-an-inch number are <A href="https://teammstrd.com/pitch-grips-and-pre-sets-developing-a-young-pitchers-arsenal/">Tom House&rsquo;s</A>. We found no test of either. He leaves out the splitter and forkball. We leave it out for the circle changeup, palmball, Vulcan, splinker and knuckleball too, because of how they&rsquo;re held.</p>
        <p><strong>The 3D grips</strong> are fitted to a true-size ball and an average hand from the steps on each card. The hand angles are Tom House&rsquo;s. They are teaching pictures, not scans of a pitcher.</p>
        <p><strong>Spin goals</strong> are the middle half of MLB pitchers in 2026, from <A href="https://baseballsavant.mlb.com/leaderboard/spin-direction-pitches">Baseball Savant</A>, divided by how hard each one throws that pitch, then scaled to your pitcher&rsquo;s speed. We found no good high school numbers. College averages are close for fastballs and sliders and lower for curveballs, about 1,900 at 68 mph.</p>
        <p><strong>The closest study</strong> filmed <A href="https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10729979/">14 college pitchers</A> throwing four-seams. A lower, steadier middle finger just before release went with a more consistent release. Side-to-side finger position showed no link, and the thumb wasn&rsquo;t measured.</p>
        <p><strong>Pairings come from the big leagues.</strong> In <A href="https://sabr.org/journal/article/using-clustering-to-find-pitch-subtypes-and-effective-pairings/">2016 and 2017 MLB data</A> the best pairs went with about 1.6 more points of swinging strikes, a small edge, and sinkers did well with curveballs. <A href="https://blogs.fangraphs.com/changeups-are-weird/">FanGraphs</A> ties changeup misses mostly to the speed gap. The <A href="https://www.baseballprospectus.com/news/article/111875/best-of-bp-2026-a-crash-course-on-fastball-movement/">arm slot patterns</A> are tendencies with plenty of exceptions. Nobody has tested these pairings on high school hitters, so treat each one as something to try.</p>
        <p><strong>What big leaguers do now.</strong> We counted every pitch of the 2025 and 2026 MLB regular seasons, about 1.4 million, from the <A href="https://baseballsavant.mlb.com/statcast_search">Baseball Savant</A> download. In 2026, sinkers were strikes most often (68% of pitches) and splitters got the most misses (35% of swings) and chases (36% of pitches off the plate). Sinker and sweeper show up together about 20% more than chance. Low arm slots throw more sweepers, high slots more curveballs and sliders.</p>
        <p><strong>The speed gap is the number we can measure.</strong> With the same fastball speed, a changeup or slider 1 mph slower went with about 1 more miss per 100 swings in both seasons. A slow pitch after a different slow pitch got about 2.5 more misses per 100 swings than one after a fastball. This is our own count. It shows patterns, not causes.</p>
        <p><strong>Hand size isn&rsquo;t used.</strong> We found no study that tested which pitches fit which hand. In <A href="https://pubmed.ncbi.nlm.nih.gov/33900265/">90 professional pitchers</A> hand length had no link to spin rate.</p>
        <p><strong>Breaking balls and arms.</strong> In <A href="https://pubmed.ncbi.nlm.nih.gov/41137446/">31 high school pitchers</A> the fastball put the most load on the elbow, more than curveballs, sliders or changeups. <A href="https://www.mlb.com/pitch-smart/pitching-guidelines/ages-15-18">Pitch Smart</A> says to start breaking pitches after a consistent fastball and changeup. We found no high school study of the cutter; the warning is Tom House&rsquo;s.</p>
      </div>
    </details>
  );
}
