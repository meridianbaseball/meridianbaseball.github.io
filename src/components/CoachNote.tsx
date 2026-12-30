import { useState } from 'react';

// A one-way note to one pitcher. It shows at the top of his app, for him and for a parent signed in with his login.
export function CoachNoteBox({ note, at, onSave }: { note: string; at: string | null | undefined; onSave: (text: string) => Promise<void> }) {
  const [text, setText] = useState(note);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const changed = text.trim() !== note.trim();
  return (
    <form className="stack coach-note-box" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setMsg('');
      try { await onSave(text.trim()); setMsg(text.trim() ? 'Sent to his app.' : 'Note removed from his app.'); } catch (err) { setMsg((err as Error).message); } finally { setBusy(false); }
    }}>
      <label>Note to him<textarea rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <p className="hint">Shows at the top of his app for him and a parent on his login. No replies. {at && note ? `Last sent ${new Date(at).toLocaleDateString('en-US', { timeZone: 'America/Boise', month: 'short', day: 'numeric' })}.` : ''}</p>
      <div className="row">
        <button className="btn primary" disabled={busy || !changed}>{busy ? 'Sending\u2026' : text.trim() ? 'Send note' : 'Remove note'}</button>
      </div>
      {msg && <p className="hint" role="status">{msg}</p>}
    </form>
  );
}
