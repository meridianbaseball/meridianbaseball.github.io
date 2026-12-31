// The whole program on one screen for coaches: tap a number to see and change what it does.
import { PlanBoard } from '../components/PlanEditor';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function FocusPage() {
  return (
    <div>
      <header className="page-head"><h1>The plan</h1></header>
      <PlanBoard getClient={playerAppOn() ? ensureCoach : null} />
    </div>
  );
}
