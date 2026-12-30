// His day streak: days in a row he checked in or ticked off part of his plan. It never counts throwing, so a sore,
// hurt or resting player keeps it by telling us the truth. Sundays are off: a missed one never breaks it.
const back = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
const sunday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0;

export function dayStreak(days: ReadonlySet<string>, today: string): number {
  let n = 0;
  // Today is still open until he checks in.
  let d = days.has(today) ? today : back(today);
  while (days.has(d) || sunday(d)) {
    if (days.has(d)) n++;
    d = back(d);
  }
  return n;
}
