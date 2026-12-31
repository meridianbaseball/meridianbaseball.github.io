// A test page before any video is built in: does a slow-mo clip picked on this iPhone still have all its frames, and can the
// phone cut and shrink one itself? The clip stays on the phone.
import { useEffect, useState } from 'react';
import { clipInfo, verdict, type ClipInfo } from '../lib/clipInfo';

const SAY = {
  full: ['Full slow-mo came through', 'This is what we need for video in the app.'],
  half: ['Half slow-mo came through', 'It was filmed or sent at 120. Check Settings > Camera > Record Slo-mo is set to 240.'],
  lost: ['Slow-mo did not come through', 'The phone sent a regular-speed copy. Try the same clip again from Files: in Photos tap Share, then Save to Files, then pick it here with Choose Files.'],
} as const;

/** Can this phone re-save a shorter, smaller clip by itself? */
async function canShrink(): Promise<boolean> {
  const E = (globalThis as { VideoEncoder?: { isConfigSupported(c: object): Promise<{ supported?: boolean }> } }).VideoEncoder;
  if (!E) return false;
  try { return !!(await E.isConfigSupported({ codec: 'avc1.4d0028', width: 1280, height: 720, bitrate: 12_000_000, framerate: 240 })).supported; } catch { return false; }
}

type Pick = { name: string; info: ClipInfo | null };
const mb = (b: number) => `${Math.max(0.1, Math.round(b / 1e5) / 10)} MB`;

export function SlowMoCheck() {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [shrink, setShrink] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void canShrink().then(setShrink); }, []);
  return (
    <div>
      <header className="page-head"><h1>Slow-mo check</h1></header>
      <section className="panel">
        <p>Film one short clip with the iPhone Camera set to Slo-mo, anything that moves. Then pick it here. It stays on your phone.</p>
        <label className="btn primary big">
          {busy ? 'Reading\u2026' : picks.length ? 'Pick another clip' : 'Pick a slow-mo clip'}
          <input type="file" accept="video/*" hidden disabled={busy} onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setBusy(true);
            const info = await clipInfo(f).catch(() => null);
            setPicks((p) => [{ name: f.name, info }, ...p]);
            setBusy(false);
          }} />
        </label>
      </section>
      {picks.map(({ name, info }, i) => {
        const v = info && verdict(info.fps);
        return (
          <section key={picks.length - i} className={`panel ${v === 'full' ? '' : 'hold'}`} aria-label={`Clip ${picks.length - i}`}>
            <p className="big-line">{v ? SAY[v][0] : 'Couldn\u2019t read that clip'}</p>
            <p>{v ? SAY[v][1] : 'Try another one from the iPhone Camera.'}</p>
            {info && <p className="hint">{info.fps} frames a second, {info.frames} frames, {info.seconds} seconds, {info.width} x {info.height}, {mb(info.bytes)}, {info.codec}. {name}</p>}
            <p className="hint">{shrink === null ? '' : shrink ? 'This phone can trim and shrink clips itself.' : 'This phone can\u2019t shrink clips itself.'}</p>
          </section>
        );
      })}
    </div>
  );
}
