import { useCallback } from 'react';
import { CoachStaff } from '../components/CoachStaff';
import { ensureCoach, playerAppOn } from '../lib/playerApp';
import { isOwner } from '../lib/me';
import { navigate } from '../components/common';

// More > Coaches: the coaching staff in one place.
export function CoachesPage() {
  const client = useCallback(() => ensureCoach(), []);
  return (
    <div>
      <header className="page-head"><h1>Coaches</h1></header>
      {playerAppOn()
        ? <CoachStaff client={client} isOwner={isOwner()} />
        : (
          <section className="panel">
            <p>Turn on automatic saving in Settings first. It sets up your coach login.</p>
            <button className="btn primary" onClick={() => navigate('/settings')}>Open Settings</button>
          </section>
        )}
    </div>
  );
}
