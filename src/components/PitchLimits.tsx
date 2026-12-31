import { useState } from 'react';
import { PERIOD_LABEL, REST, RULES_URL, TEAM_LABEL, TWO_DAY, dayLimit, type GameTeam, type Period } from '../lib/pitchRules';

const TEAMS: GameTeam[] = ['Varsity', 'Sub-varsity'];
const PERIODS: Period[] = ['early', 'late'];

/** The daily limit and rest chart for each level. Opens on the given dates; the other dates are one tap away. */
export function PitchLimits({ start }: { start: Period }) {
  const [period, setPeriod] = useState(start);
  return (
    <div className="pitch-limits">
      <div className="chips" role="group" aria-label="Dates">
        {PERIODS.map((p) => <button type="button" key={p} className={`chip ${p === period ? 'on' : ''}`} aria-pressed={p === period} onClick={() => setPeriod(p)}>{PERIOD_LABEL[p]}</button>)}
      </div>
      {TEAMS.map((t) => (
        <section className="panel" key={t} aria-label={TEAM_LABEL[t]}>
          <h2>{TEAM_LABEL[t]}</h2>
          <p className="limit-line"><strong>{dayLimit(t, period)}</strong> pitches a day at most</p>
          <table className="table">
            <thead><tr><th>Pitches that day</th><th>Full days of rest</th></tr></thead>
            <tbody>
              {REST[period][t].map((b) => <tr key={b.from}><td>{b.from} to {b.to}</td><td>{b.days === 0 ? 'None' : b.days}</td></tr>)}
            </tbody>
          </table>
          <p><strong>{TWO_DAY[t]}</strong> at most over two days in a row. Reaching it means 2 days of rest.</p>
        </section>
      ))}
    </div>
  );
}

/** The rules that are the same for every level and date. */
export function PitchRuleList() {
  return (
    <section className="panel">
      <h2>Every pitcher</h2>
      <ul className="limits">
        <li><strong>Three days in a row:</strong> never, no matter how few pitches.</li>
        <li><strong>Doubleheaders:</strong> the daily limit covers the whole day, not each game.</li>
        <li><strong>Finishing a batter:</strong> only the starter may, when he reaches {dayLimit('Varsity', 'late')} (varsity) or {dayLimit('Sub-varsity', 'late')} (JV and freshman) mid at-bat. The state sheet does not say this for the lower limits before April 2. Never on the two-day limit.</li>
        <li><strong>Pitching at two levels:</strong> add his pitches together and use the varsity rest chart.</li>
        <li><strong>Breaking a rule:</strong> that game is a forfeit.</li>
        <li><strong>Reporting:</strong> the home team sends counts in PitchKount by noon the next day, or before its next game if that is sooner. Not reporting suspends the coach for two games.</li>
      </ul>
      <p className="hint"><a href={RULES_URL} target="_blank" rel="noreferrer">2027 Idaho pitch count rules</a>, checked Dec 31, 2026.</p>
    </section>
  );
}
