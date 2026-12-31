import { daysUntil, firstGame, type Opener, type SchedEvent } from '../lib/schedule';

const KEY = 'first-game';

/** The coach phone keeps the opener from the shared schedule, so its countdown follows a moved game. */
export function keepFirstGame(events: Array<Pick<SchedEvent, 'kind' | 'date' | 'title'>>): void {
  if (events.some((e) => e.kind === 'game')) localStorage.setItem(KEY, JSON.stringify(firstGame(events)));
}
export function keptFirstGame(): Opener {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Opener | null;
    if (g?.date) return g;
  } catch { /* use the posted opener */ }
  return firstGame([]);
}

/** Days until the first game. Gone once that day has passed. */
export function FirstGame({ game, today }: { game: Opener; today: string }) {
  const n = daysUntil(today, game.date);
  if (n < 0) return null;
  const when = new Date(`${game.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <p className="first-game">
      {n > 0 && <strong>{n}</strong>}
      <span><b>{n === 0 ? 'First game today' : `${n === 1 ? 'day' : 'days'} until first game`}</b> <span className="hint">{when}, {game.title}</span></span>
    </p>
  );
}
