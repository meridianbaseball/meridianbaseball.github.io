// Road to the season, the same on the coach's page and the player's phone.
import { FULL_ROW, ROWS, capMph, type Ramp } from '../lib/ramp';

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const MARK: Record<Ramp['weeks'][number]['result'], string> = { done: '\u2713', missed: 'Missed', held: 'Repeat', now: 'Now', ahead: '' };

export function RampPanel({ r, topFb, you = false }: { r: Ramp; topFb: number | null; you?: boolean }) {
  const cap = capMph(topFb, r.row);
  const he = you ? 'you' : 'he';
  const pct = Math.round((Math.min(r.row.week, ROWS.length - 1) / (ROWS.length - 1)) * 100);
  return (
    <section className={`panel ramp ramp-${r.state}`} aria-label="Road to the season">
      <h2>Road to the season</h2>
      <p className="big-word">{r.headline}</p>
      <p>{r.why}</p>
      {r.state !== 'stopped' && (
        <div className="ramp-now">
          <p className="label">{r.state === 'not-started' ? 'First bullpen' : 'This week\u2019s bullpen'}</p>
          <p className="big-line"><strong>{r.row.pitches}</strong> pitches at <strong>{r.row.effort}</strong>{cap ? <> &middot; radar cap <strong>{cap} mph</strong></> : null}</p>
          <p className="hint">{r.row.focus}.{cap ? ` Cap is ${r.row.pct}% of ${you ? 'your' : 'his'} top fastball (${topFb} mph), calculated.` : r.row.pct < 100 ? ` Once ${he} has a radar reading, ${you ? 'your' : 'his'} cap shows in mph. Effort said out loud runs higher than it sounds.` : ''}</p>
        </div>
      )}
      <div className="ramp-bar" role="img" aria-label={`Row ${r.row.week + 1} of ${ROWS.length}`}>
        <div className="ramp-fill" style={{ width: `${pct}%` }} />
        <div className="ramp-tick" style={{ left: `${(FULL_ROW / (ROWS.length - 1)) * 100}%` }} />
      </div>
      <div className="ramp-dates">
        <span>Start Jan 2</span>
        <span><strong>100%:</strong> week of {fmt(r.fullOn)}{r.behind ? ` (planned ${fmt(r.fullPlanned)})` : ''}</span>
        <span><strong>Game ready:</strong> {fmt(r.gameReadyOn)}</span>
      </div>
      <details className="ramp-weeks">
        <summary>Week by week</summary>
        <table className="table">
          <tbody>
            {r.weeks.map((w) => {
              const row = ROWS[w.row];
              return (
                <tr key={w.week} className={`w-${w.result}`}>
                  <td>{fmt(w.start)}</td>
                  <td>{row.pitches} at {row.effort}</td>
                  <td><strong>{MARK[w.result]}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="hint">One step a week for each week with a bullpen and no pain. A missed or sore week repeats; two or more missed in a row also step back. Missed pitches are never made up. Weekly numbers are coaching practice, not tested values.</p>
      </details>
    </section>
  );
}
