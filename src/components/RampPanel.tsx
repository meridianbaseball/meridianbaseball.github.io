// Road to the season, the same on the coach's page and the player's phone: three lines, details on tap.
import { ROWS, bigDay, catchLine, catchNow, daysLine, type Ramp } from '../lib/ramp';

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const MARK: Record<Ramp['weeks'][number]['result'], string> = { done: '\u2713', missed: 'Missed', held: 'Repeat', now: 'Now', ahead: '' };

const MOST = Math.max(...ROWS.map(bigDay));

/** This week in one line, the same words everywhere. No speed limit (RJ, Dec 31): his top speeds so far were thrown at about 80%. */
export function thisWeek(r: Ramp, today: string): React.ReactNode {
  const c = catchNow(r, today);
  if (c) return <>This week: <strong>{catchLine(c).replace(/^C/, 'c')}</strong></>;
  return <>{r.state === 'not-started' || (r.own && today < r.own.pensFrom) ? 'First bullpen' : 'This week'}: <strong>{daysLine(r.row)}</strong>, at <strong>{r.row.effort}</strong></>;
}

export function RampPanel({ r, today, you = false }: { r: Ramp; today: string; you?: boolean }) {
  // On his own phone a slower build is just his build: no "behind", no "missed", nothing about games he won't pitch.
  const slower = you && r.behind > 0 && r.state !== 'stopped' && r.state !== 'full';
  const why = !slower ? r.why : r.state === 'catch' ? `Catch first, then your first bullpen: ${fmt(r.own!.pensFrom)} or the next bullpen day after it.` : 'You build one step at a time from where your arm is. Your first outing starts shorter and grows from there.';
  const mark = (x: keyof typeof MARK) => (you && x === 'missed' ? MARK.held : MARK[x]);
  const current = catchNow(r, today);
  return (
    <section className={`panel ramp ramp-${slower ? 'on-track' : r.state}`} aria-label="Road to the season">
      <div className="ramp-top">
        <span className="ramp-head">{slower && r.state !== 'catch' ? 'Building up' : r.headline}</span>
        {r.state !== 'stopped' && !slower && <span className="ramp-goal">100%: {fmt(r.fullOn)}</span>}
      </div>
      {r.state === 'stopped' ? <p className="ramp-line">{r.why}</p> : <p className="ramp-line">{thisWeek(r, today)}</p>}
      <details className="ramp-more">
        <summary>Road to the season</summary>
        {r.state !== 'stopped' && <p>{why}</p>}
        {r.behind === 0 && <p className="hint">Game ready {fmt(r.gameReadyOn)}.</p>}
        {!!r.own?.catchWeeks.length && <>
          <p className="road-title">Catch first</p>
          <ol className="road-weeks road-catch">
            {r.own.catchWeeks.map((w) => <li key={w.start} className={w === current ? 'w-now' : ''}><span className="road-date">{fmt(w.start)}</span><span>{w === current && <b>Now. </b>}{catchLine(w)}.</span></li>)}
          </ol>
        </>}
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
