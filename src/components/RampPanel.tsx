// Road to the season, the same on the coach's page and the player's phone: three lines, details on tap.
import { ROWS, bigDay, capMph, daysLine, type Ramp } from '../lib/ramp';

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const MARK: Record<Ramp['weeks'][number]['result'], string> = { done: '\u2713', missed: 'Missed', held: 'Repeat', now: 'Now', ahead: '' };

const MOST = Math.max(...ROWS.map(bigDay));

export function RampPanel({ r, topFb, you = false }: { r: Ramp; topFb: number | null; you?: boolean }) {
  // On his own phone a slower build is just his build: no "behind", no "missed".
  const slower = you && r.state === 'behind';
  const why = slower ? 'You build one step at a time from where your arm is. Your first outing starts shorter and grows from there.' : r.why;
  const cap = capMph(topFb, r.row);
  const mark = (x: keyof typeof MARK) => (you && x === 'missed' ? MARK.held : MARK[x]);
  return (
    <section className={`panel ramp ramp-${slower ? 'on-track' : r.state}`} aria-label="Road to the season">
      <div className="ramp-top">
        <span className="ramp-head">{slower ? 'Building up' : r.headline}</span>
        {r.state !== 'stopped' && !slower && <span className="ramp-goal">100%: {fmt(r.fullOn)}</span>}
      </div>
      {r.state === 'stopped'
        ? <p className="ramp-line">{r.why}</p>
        : <p className="ramp-line">{r.state === 'not-started' ? 'First bullpen' : 'This week'}: <strong>{daysLine(r.row)}</strong>, at <strong>{r.row.effort}</strong>{cap ? <>, cap <strong>{cap} mph</strong></> : null}</p>}
      <details className="ramp-more">
        <summary>Road to the season</summary>
        {r.state !== 'stopped' && <p>{why}</p>}
        <p className="hint">{!slower && <>Game ready {fmt(r.gameReadyOn)}. </>}{cap ? ` Cap = ${r.row.pct}% of ${you ? 'your' : 'his'} top fastball (${topFb} mph).` : ''}</p>
        <p className="road-title">Most pitches in one day</p>
        <ol className="road-weeks">
          {r.weeks.map((w) => {
            const row = ROWS[w.row];
            const n = bigDay(row);
            return (
              <li key={w.week} className={`w-${w.result}`}>
                <span className="road-date">{fmt(w.start)}</span>
                <span className="road-bar" aria-hidden="true"><i style={{ width: `${(n / MOST) * 100}%` }} /></span>
                <strong className="road-n">{n}</strong>
                <span className="road-more">{mark(w.result) && <b>{mark(w.result)}{w.result === 'done' ? ' ' : '. '}</b>}{daysLine(row)}. {row.effort[0].toUpperCase() + row.effort.slice(1)}.<span className="hint">{row.focus}</span></span>
              </li>
            );
          })}
        </ol>
        <p className="hint">Up one step each week with a bullpen and no pain. {you ? 'Any other week repeats, and nothing is ever rushed or made up.' : 'A missed or sore week repeats. Missed pitches are never made up.'}</p>
      </details>
    </section>
  );
}
