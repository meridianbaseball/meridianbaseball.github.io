import { SavvyCoach } from '../components/SavvyCoach';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function SavvyPage() {
  return (
    <div>
      <header className="page-head"><h1>Baseball Savvy</h1></header>
      {playerAppOn() ? <SavvyCoach getClient={ensureCoach} /> : <p>Turn on automatic saving in Settings first. It sets up your coach login.</p>}
    </div>
  );
}
