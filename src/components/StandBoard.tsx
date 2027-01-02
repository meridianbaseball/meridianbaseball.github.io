// Where he stands: his latest numbers beside high school, college and pro. The same board on his phone and on the coach's page.
import { useState } from 'react';
import { HOW_WORD, LEVELS, NUMBERS, standing, type LevelId, type NumberDef, type Results } from '../lib/levels';

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function LevelChips({ level, onPick }: { level: LevelId; onPick: (l: LevelId) => void }) {
  return (
    <div className="chips" role="group" aria-label="Compare with">
      {LEVELS.map((l) => <button key={l.id} className={`chip ${level === l.id ? 'on' : ''}`} aria-pressed={level === l.id} onClick={() => onPick(l.id)}>{l.label}</button>)}
    </div>
  );
}

export function LevelBar({ def, level, value }: { def: NumberDef; level: LevelId; value: number }) {
  const l = def.levels[level];
  const at = (v: number) => `${Math.max(0, Math.min(100, ((v - def.lo) / (def.hi - def.lo)) * 100))}%`;
  return (
    <div className="level-bar" role="img" aria-label={`${value} ${def.unit}. Middle ${l.p50}, mark ${l.mark}.`}>
      <div className="lift-bar"><div className="lift-fill" style={{ width: at(value) }} /></div>
      <i style={{ left: at(l.p50) }} /><i className="mark" style={{ left: at(l.mark) }} />
    </div>
  );
}

export function LevelSource() {
  return (
    <details className="lift-log">
      <summary>Where the levels come from</summary>
      <p>Tread Athletics, a company that trains pitchers, from its sampling of over 400 high school, college and pro athletes. It is their data, not a study.</p>
      <p><strong>Middle</strong> is the halfway athlete at that level. <strong>Mark</strong> is what Tread suggests for its hardest throwers: low 90s in high school, low to mid 90s in college, mid 90s and up in pro ball. Reaching a mark doesn&rsquo;t promise a velocity.</p>
      <p>Test day and radar numbers are measured. Lifts are entered by hand at 5 clean reps, and a set of 3 or 4 is worked out to 5. Bench isn&rsquo;t compared because Tread&rsquo;s number is for dumbbells.</p>
    </details>
  );
}

export function StandBoard({ results, you }: { results: Results; /** His own phone. */ you?: boolean }) {
  const [level, setLevel] = useState<LevelId>('hs');
  const have = NUMBERS.filter((d) => results[d.id]);
  const missing = NUMBERS.filter((d) => !results[d.id]);
  return (
    <div className="stand">
      {have.length > 0 && <LevelChips level={level} onPick={setLevel} />}
      {!have.length && <p className="hint">{you ? 'Your numbers show here after your first test day or your first lift.' : 'His numbers show here after his first test day or his first lift.'}</p>}
      {have.map((d) => {
        const r = results[d.id]!;
        const s = standing(d, level, r.value);
        const l = d.levels[level];
        return (
          <section key={d.id} className="panel lift" aria-label={d.label}>
            <div className="row"><h3 className="grow">{d.label}</h3><span className="tag">{s.place}</span></div>
            <dl className="lift-nums">
              <div><dt>Now</dt><dd>{r.value}<span> {d.unit}</span></dd></div>
              <div><dt>Middle</dt><dd>{l.p50}<span> {d.unit}</span></dd></div>
              <div><dt>Mark</dt><dd>{l.mark}<span> {d.unit}</span></dd></div>
            </dl>
            <LevelBar def={d} level={level} value={r.value} />
            <p className="hint">{s.next && <><strong>{s.next}</strong> </>}{HOW_WORD[r.how]}, {short(r.day)}.</p>
          </section>
        );
      })}
      {have.length > 0 && missing.length > 0 && <p className="hint">No number yet: {missing.map((d) => d.label.split(',')[0].toLowerCase()).join(', ')}.</p>}
      <LevelSource />
    </div>
  );
}
