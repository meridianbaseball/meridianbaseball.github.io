// More > Daily work: who did what, from the players' own check-offs.
import { DailyWork } from '../components/DailyWork';
import { navigate } from '../components/common';
import { boiseDate } from '../lib/bullpen';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function DailyPage() {
  return (
    <div>
      <header className="page-head"><button className="btn ghost" onClick={() => navigate('/more')}>More</button><h1>Daily work</h1></header>
      {playerAppOn() ? <DailyWork getClient={ensureCoach} today={boiseDate()} onOpen={(p) => navigate(`/athlete/${encodeURIComponent(p.local_id)}`)} /> : <p className="hint">Sign in under <a href="#/settings">Settings</a>, Saved to the server, to see this.</p>}
    </div>
  );
}
