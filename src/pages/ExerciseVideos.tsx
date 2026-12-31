// Pick one YouTube video per exercise. Every player on the team sees it under that exercise in his app.
import { useState } from 'react';
import { EX } from '../plan/plans';
import { ExerciseFigure } from '../plan/figures';
import { DEFAULT_VIDEOS, VideoContext, WatchVideo, saveVideo, searchUrl, useVideos, youtubeId } from '../plan/videos';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function ExerciseVideos() {
  const on = playerAppOn();
  const loaded = useVideos(on ? ensureCoach : null);
  const [mine, setMine] = useState<Record<string, string | null>>({});
  const videos = Object.fromEntries(Object.entries({ ...loaded, ...mine }).filter(([, v]) => !!v)) as Record<string, string>;
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});
  const list = Object.values(EX);
  const done = list.filter((x) => videos[x.id] ?? DEFAULT_VIDEOS[x.id]).length;

  async function save(id: string, url: string | null) {
    if (url && !youtubeId(url)) { setMsg({ ...msg, [id]: 'Paste a link from youtube.com or youtu.be.' }); return; }
    try {
      await saveVideo(await ensureCoach(), id, url);
      setMine({ ...mine, [id]: url });
      setDraft({ ...draft, [id]: '' });
      setMsg({ ...msg, [id]: url ? 'Saved. Players see it now.' : 'Removed.' });
    } catch (e) { setMsg({ ...msg, [id]: (e as Error).message }); }
  }

  return (
    <VideoContext.Provider value={videos}>
      <div>
        <header className="page-head"><h1>Exercise videos</h1></header>
        {!on ? <p>Turn on automatic saving in Settings first. It sets up your coach login.</p> : (
          <>
            <p className="hint">Pick one video per exercise. Tap Find on YouTube, open a video you like, tap Share, Copy link, then paste it here. Players see it under that exercise. {done} of {list.length} have a video.</p>
            <ul className="video-list">
              {list.map((x) => (
                <li key={x.id} className="panel">
                  <div className="row">
                    <ExerciseFigure id={x.id} size={56} />
                    <div className="grow"><strong>{x.name}</strong><div className="hint">{videos[x.id] ? 'Has a video' : DEFAULT_VIDEOS[x.id] ? 'Starter video. Paste a link to use your own.' : 'No video yet'}</div></div>
                  </div>
                  <WatchVideo id={x.id} />
                  <div className="row">
                    <a className="btn" href={searchUrl(x.name)} target="_blank" rel="noreferrer">Find on YouTube</a>
                    {videos[x.id] && <button className="btn ghost" onClick={() => save(x.id, null)}>Remove</button>}
                  </div>
                  <div className="row">
                    <label className="grow">YouTube link<input inputMode="url" value={draft[x.id] ?? ''} onChange={(e) => setDraft({ ...draft, [x.id]: e.target.value })} /></label>
                    <button className="btn primary" disabled={!(draft[x.id] ?? '').trim()} onClick={() => save(x.id, draft[x.id])}>Save</button>
                  </div>
                  {msg[x.id] && <p className="hint" role="status">{msg[x.id]}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </VideoContext.Provider>
  );
}
