/** The top of his day: how many days in a row, and how much of today is done. Counts only, no score. */
export function DayTop({ streak, done, total }: { streak: number; done?: number; total?: number }) {
  const r = 24; const c = 2 * Math.PI * r;
  const ring = typeof done === 'number' && !!total;
  if (!ring && streak < 1) return null;
  return (
    <section className="panel day-top" aria-label="Today's progress">
      <div>
        <p className="day-streak"><strong>{streak}</strong> day streak</p>
        <p className="hint">{ring && done === total ? 'All done today.' : 'Check in every day to keep it. Rest days count.'}</p>
      </div>
      {ring && (
        <div className="day-ring" role="img" aria-label={`${done} of ${total} done today`}>
          <svg viewBox="0 0 60 60" width="64" height="64" aria-hidden="true">
            <circle cx="30" cy="30" r={r} className="ring-bg" />
            {done > 0 && <circle cx="30" cy="30" r={r} className="ring-on" strokeDasharray={`${(done / total) * c} ${c}`} transform="rotate(-90 30 30)" />}
          </svg>
          <span aria-hidden="true">{done}/{total}</span>
        </div>
      )}
    </section>
  );
}
