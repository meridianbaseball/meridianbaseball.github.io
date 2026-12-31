// Road to the season, the same on the coach's page and the player's phone: three lines, details on tap.
import { FULL_ROW, ROWS, capMph, type Ramp } from '../lib/ramp';

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const MARK: Record<Ramp['weeks'][number]['result'], string> = { done: '\u2713', missed: 'Missed', held: 'Repeat', now: 'Now', ahead: '' };

export function RampPanel({ r, topFb, you = false }: { r: Ramp; topFb: number | null; you?: boolean }) {
  const cap = capMph(topFb, r.row);
  const pct = Math.round((Math.min(r.row.week, ROWS.length - 1) / (ROWS.length - 1)) * 100);
  return (
    <section className={`panel ramp ramp-${r.state}`} aria-label="Road to the season">
      <div className="ramp-top">
        <span className="ramp-head">{r.headline}</span>
        {r.state !== 'stopped' && r.state !== 'holding' && <span className="ramp-goal">100%: {fmt(r.fullOn)}</span>}
      </div>
      {r.state === 'stopped'
        ? <p className="ramp-line">{r.why}</p>
        : <p className="ramp-line">{r.state === 'not-started' ? 'First bullpen' : 'This week'}: <strong>{r.row.pitches}</strong> at <strong>{r.row.effort}</strong>{cap ? <>, cap <strong>{cap} mph</strong></> : null}</p>}
      <details className="ramp-more">
        <summary>Road to the season</summary>
        {r.state !== 'stopped' && <p>{r.why}</p>}
        <div className="ramp-bar" role="img" aria-label={`Step ${r.row.week + 1} of ${ROWS.length}`}>
          <div className="ramp-fill" style={{ width: `${pct}%` }} />
          <div className="ramp-tick" style={{ left: `${(FULL_ROW / (ROWS.length - 1)) * 100}%` }} />
        </div>
        <p className="hint">{r.state !== 'holding' && <>100% the week of {fmt(r.fullOn)}{r.behind ? ` (planned ${fmt(r.fullPlanned)})` : ''}. Game ready {fmt(r.gameReadyOn)}. </>}{cap ? ` Cap = ${r.row.pct}% of ${you ? 'your' : 'his'} top fastball (${topFb} mph).` : ''}</p>
        <table className="table">
          <tbody>
            {r.weeks.map((w) => {
              const row = ROWS[w.row];
              return <tr key={w.week} className={`w-${w.result}`}><td>{fmt(w.start)}</td><td>{row.pitches} at {row.effort}<div className="hint">{row.focus}</div></td><td><strong>{MARK[w.result]}</strong></td></tr>;
            })}
          </tbody>
        </table>
        <p className="hint">Up one step each week with a bullpen and no pain. A missed or sore week repeats. Missed pitches are never made up.</p>
      </details>
    </section>
  );
}
