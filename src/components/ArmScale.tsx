import { SCALE, SCALE_WORDS, shown, toStored } from '../lib/armScale';

/** The 1 to 5 soreness buttons. Takes and gives the saved number, so history stays on one scale. */
export function ArmScale({ value, onChange }: { value: number | null; onChange: (stored: number | null) => void }) {
  const now = value === null ? null : shown(value);
  return (
    <>
      <div className="scale" role="group" aria-label="Arm soreness, 1 none to 5 worst">
        {SCALE.map((n) => (
          <button key={n} type="button" className={`scale-n ${now === n ? 'on' : ''}`} aria-pressed={now === n} onClick={() => onChange(now === n ? null : toStored(n))}>{n}</button>
        ))}
      </div>
      {now === null ? <div className="scale-ends" aria-hidden="true"><span>1 = no soreness</span><span>5 = worst soreness</span></div> : <p className="scale-word" aria-live="polite">{SCALE_WORDS[now]}</p>}
    </>
  );
}
