import { useEffect, useState } from 'react';
import { db } from '../db';
import { importAll } from '../lib/backup';
import { CloudPanel, backupNow } from '../components/Safekeeping';
import { cloudOn, onCloudChange } from '../lib/cloud';
import { isOwner } from '../lib/me';

/** The server holds everything, so this page is: is it saved, your login, and one optional copy you keep yourself. */
export function Settings() {
  const [, bump] = useState(0);
  useEffect(() => onCloudChange(() => bump((n) => n + 1)), []);
  const [message, setMessage] = useState('');
  const [restoreFile, setRestoreFile] = useState<File | null>(null);

  async function backup() {
    setMessage((await backupNow()) ? 'Copy saved.' : 'No copy saved yet.');
  }

  async function restore() {
    if (!restoreFile) return;
    try {
      const r = await importAll(db, await restoreFile.text());
      setMessage(`Restored ${r.athletes} players.`);
      setRestoreFile(null);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  const on = cloudOn();
  const last = localStorage.getItem('lastBackup');

  return (
    <div>
      <header className="page-head"><h1>Settings</h1></header>

      <CloudPanel />

      {isOwner() && <details className="panel fold">
        <summary><span className="fold-title">Keep your own copy</span><span className="fold-value">{last ? new Date(last).toLocaleDateString() : 'Optional'}</span></summary>
        <div className="fold-body">
          <p className="hint">{on ? 'The server saves deletions too, so a copy from before is how you undo a big mistake. ' : ''}It includes photos, arm check-ins and your coach login, so keep it private.</p>
          <div className="row">
            <button className="btn" onClick={backup}>Save a copy</button>
            <label className="btn ghost">Restore from a copy<input type="file" accept="application/json,.json" hidden onChange={(e) => setRestoreFile(e.target.files?.[0] ?? null)} /></label>
          </div>
          {restoreFile && (
            <div className="row">
              <span>Replace everything on this phone{on ? ' and on the server' : ''} with {restoreFile.name}?</span>
              <button className="btn danger" onClick={restore}>Replace</button>
              <button className="btn ghost" onClick={() => setRestoreFile(null)}>Cancel</button>
            </div>
          )}
        </div>
      </details>}

      <p className="hint">App version {typeof __BUILD__ === 'string' ? __BUILD__ : 'development'} (UTC)</p>

      {message && <p className="toast" role="status">{message}</p>}
    </div>
  );
}
