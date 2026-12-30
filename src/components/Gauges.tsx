// His four numbers at a glance, each on its own bar. Marks come from the coach's standards and this staff.
import type { Gauge } from '../lib/track';

export function Gauges({ list }: { list: Gauge[] }) {
  return (
    <section className="gauges" aria-label="Where he stands">
      {list.map((g) => (
        <div key={g.id} className="gauge" aria-label={`${g.title}: ${g.value === null ? g.note : `${g.value} ${g.unit}`}`}>
          <span className="track-kicker">{g.title}</span>
          <p className="gauge-num">{g.value ?? '\u2013'}{g.value !== null && <small> {g.unit}</small>}</p>
          <p className="gauge-note">{g.note}</p>
          <div className="gauge-body" aria-hidden="true">
            <div className={`gauge-bar g-${g.id}`} />
            {g.at !== null && <span className="gauge-him" style={{ bottom: `${g.at * 100}%` }}>Him</span>}
            {g.ticks.map((t) => <span key={t.label} className="gauge-tick" style={{ bottom: `${t.at * 100}%` }}>{t.label}</span>)}
          </div>
        </div>
      ))}
    </section>
  );
}
