import { SignsCoach } from '../components/SignsCoach';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function SignsPage() {
  return (
    <div>
      <header className="page-head"><h1>Signs</h1></header>
      {playerAppOn() ? <SignsCoach getClient={ensureCoach} /> : <p>Turn on automatic saving in Settings first. It sets up your coach login.</p>}
    </div>
  );
}
