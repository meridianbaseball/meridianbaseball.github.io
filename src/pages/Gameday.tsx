import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Gameday } from '../components/Gameday';
import { db } from '../db';
import { boiseDate } from '../lib/bullpen';
import { useCoachEvents } from '../lib/coachSchedule';
import { onTrainerProgram, phoneTeamArms } from '../lib/gamedayServer';
import { useGameday } from '../lib/gamedayStore';
import { ensureCoach, playerAppOn } from '../lib/playerApp';

/** The pitching coach's phone: arms come from its own records, counts and lineups from the ones all coaches share. */
export function GamedayPage() {
  return (
    <div>
      <header className="page-head"><h1>Gameday</h1></header>
      {playerAppOn() ? <Here /> : <section className="panel"><p>Turn on the coach login once, so every coach sees the same counts and lineup. It is under More, Settings.</p></section>}
    </div>
  );
}

const KEY = 'gameday.trainer';
function Here() {
  const today = boiseDate();
  const store = useGameday(ensureCoach);
  const events = useCoachEvents();
  const [trainer, setTrainer] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { return new Set(); } });
  useEffect(() => {
    let live = true;
    void ensureCoach().then(onTrainerProgram).then((s) => { localStorage.setItem(KEY, JSON.stringify([...s])); if (live) setTrainer(s); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const team = useLiveQuery(() => phoneTeamArms(db, today, trainer), [today, trainer]);
  return team ? <Gameday team={team} store={store} events={events} today={today} /> : null;
}
