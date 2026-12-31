// The whole program on one screen for coaches: the regular plan, and what a sore arm changes.
import { PlanGuide } from '../components/TrackPanel';
import { SorePlanBoard } from '../components/PlanEditor';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

export function FocusPage() {
  return (
    <div>
      <header className="page-head"><h1>The plan</h1></header>
      <section className="panel" aria-label="Regular plan"><h2>Regular plan</h2><p className="hint">Every pitcher, unless his arm is sore.</p><PlanGuide /></section>
      <SorePlanBoard getClient={playerAppOn() ? ensureCoach : null} />
    </div>
  );
}
