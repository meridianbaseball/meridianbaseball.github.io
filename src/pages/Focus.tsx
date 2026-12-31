// The whole program on one screen for coaches: the regular plan, and what a sore arm changes.
import { useLiveQuery } from 'dexie-react-hooks';
import { PlanGuide, SoreGuide } from '../components/TrackPanel';
import { db, displayName } from '../db';
import { EXTRAS_LINE, extrasOn } from '../lib/track';

export function FocusPage() {
  const on = useLiveQuery(async () => (await db.athletes.filter((a) => !a.archived && !a.staff && extrasOn(a.track)).toArray()).sort((x, y) => x.lastName.localeCompare(y.lastName)), []);
  return (
    <div>
      <header className="page-head"><h1>The plan</h1></header>
      <section className="panel" aria-label="Regular plan"><h2>Regular plan</h2><p className="hint">Every pitcher, unless his arm is sore.</p><PlanGuide /></section>
      <SoreGuide />
      <section className="panel" aria-label="Velocity extras">
        <h2>Velocity extras</h2>
        <p>{EXTRAS_LINE}</p>
        <p className="hint">{on?.length ? <>On for {on.map((a, i) => <span key={a.id}>{i > 0 && ', '}<a href={`#/athlete/${encodeURIComponent(a.id)}`}>{displayName(a)}</a></span>)}.</> : 'Off for everyone. Turn it on from a pitcher\u2019s page.'}</p>
      </section>
    </div>
  );
}
