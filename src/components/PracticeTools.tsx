import { useState } from 'react';
import { navigate } from './common';
import { EFFORT } from './practice';
import { getSettings, saveSettings } from '../lib/bullpen';
import { ensureTeamKey, helperLink, lastPull, teamKey } from '../lib/sync';
import type { Athlete } from '../types';

type PracticeSettings = ReturnType<typeof getSettings>;

/** The pitch limit and effort every new card starts with, set once for the whole practice. */
export function PracticeSetting({ settings, onChange }: { settings: PracticeSettings; onChange: (s: PracticeSettings) => void }) {
  const setSettings = (s: PracticeSettings) => { saveSettings(s); onChange(s); };
  return (
    <section className="panel">
      <h2>This practice, for everyone</h2>
      <div className="practice-set">
        <label>
          Most pitches per pitcher
          <input inputMode="numeric" pattern="[0-9]*" value={settings.ceiling} onChange={(e) => setSettings({ ...settings, ceiling: Math.min(20, Math.max(0, Math.floor(Number(e.target.value.replace(/[^0-9]/g, '')) || 0))) })} />
        </label>
        <div className="choice-group" role="group" aria-label="Effort">
          <div className="label">Effort</div>
          <div className="chips">
            {EFFORT.map((e) => <button key={e} className={`chip ${settings.effort === e ? 'on' : ''}`} aria-pressed={settings.effort === e} onClick={() => setSettings({ ...settings, effort: settings.effort === e ? '' : e })}>{e}</button>)}
          </div>
        </div>
      </div>
      <p className="hint">Applies to each new card. Cards already started keep their number.</p>
    </section>
  );
}

/** Another coach charting on his own phone, and paper cards. */
export function HelpersAndPaper({ athletes }: { athletes: Athlete[] }) {
  const [linkMsg, setLinkMsg] = useState('');

  async function shareHelperLink() {
    let url: string;
    try {
      const key = await ensureTeamKey();
      url = helperLink(`${location.origin}${location.pathname}`, key, athletes);
      window.dispatchEvent(new Event('helper-sync-on'));
    } catch {
      setLinkMsg('Could not reach the sync server. Check the signal and try again.');
      return;
    }
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Bullpen helper', text: 'Chart bullpen pitches with this link. Tap the pitcher, then tap each call.', url });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setLinkMsg(`Copied: ${url}`);
    } catch {
      setLinkMsg(url);
    }
  }

  return (
    <details className="panel fold">
      <summary><span className="fold-title">Helpers and paper cards</span></summary>
      <div className="fold-body">
        <h3>Helpers</h3>
        <p className="hint">Another coach can chart on their own phone. Send them the helper link: they see first names and last initials only, and their pitches show up here on their own.</p>
        {teamKey() && <p className="hint">Helper sync is on{lastPull() ? `. Last checked ${new Date(lastPull()!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.</p>}
        <div className="row"><button className="btn" onClick={shareHelperLink}>Send the helper link</button></div>
        {linkMsg && <p className="hint">{linkMsg}</p>}
        <h3>Paper</h3>
        <p className="hint">Paper cards carry player codes only. Rows already saved live are not counted twice.</p>
        <div className="row">
          <button className="btn" onClick={() => navigate('/practice/print')}>Print three cards</button>
          <button className="btn" onClick={() => navigate('/practice/paper')}>Enter a paper card</button>
        </div>
      </div>
    </details>
  );
}
