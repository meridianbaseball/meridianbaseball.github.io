import { useEffect, useState } from 'react';
import { db } from './db';
import { PlayerSync } from './components/PlayerApp';
import { pullHelperCards, pushLive, pushRoster, teamKey } from './lib/sync';
import { SchedulePage } from './pages/Schedule';
import { AttendancePage } from './pages/Attendance';
import { GroupsPage } from './pages/Groups';
import { TestDayPage } from './pages/TestDay';
import { ArmStrengthPage } from './pages/ArmStrength';
import { LiftsPage } from './pages/Lifts';
import { LevelsPage } from './pages/Levels';
import { useHashRoute, useTopOn } from './components/common';
import { Brand } from './components/Brand';
import { More } from './pages/More';
import { CoachesPage } from './pages/Coaches';
import { GamedayPage } from './pages/Gameday';
import { DepthChart } from './pages/DepthChart';
import { PlayerPage } from './pages/PlayerPage';
import { AddList } from './pages/AddList';
import { TeamsPage } from './pages/Teams';
import { FocusPage } from './pages/Focus';
import { ExerciseVideos } from './pages/ExerciseVideos';
import { SignsPage } from './pages/SignsPage';
import { SavvyPage } from './pages/SavvyPage';
import { PitchesPage } from './pages/Pitches';
import { AthleteForm } from './pages/AthleteForm';
import { CardView } from './pages/CardView';
import { Chart } from './pages/Chart';
import { Lanes } from './pages/Lanes';
import { PaperEntry } from './pages/PaperEntry';
import { Helper } from './pages/Helper';
import { PrintCards } from './pages/PrintCards';
import { Progress } from './pages/Progress';
import { Program } from './pages/Program';
import { DailyPage } from './pages/Daily';
import { Roster } from './pages/Roster';
import { Settings } from './pages/Settings';
import { Trainer } from './pages/Trainer';

// Bottom bar: the daily screens. Everything else lives under More.
const TABS: Array<[string, string, string]> = [
  ['/roster', 'Roster', 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 21a8 8 0 0 1 16 0'],
  ['/chart', 'Chart', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-3a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z'],
  ['/progress', 'Stats', 'M5 20V11m7 9V5m7 15v-6'],
  ['/depth', 'Depth', 'M4 6h16M4 12h16M4 18h10'],
  ['/gameday', 'Gameday', 'M12 3 21 12 12 21 3 12ZM12 10.5v3M10.5 12h3'],
  ['/more', 'More', 'M5 12h.01M12 12h.01M19 12h.01'],
];
const MORE_PATHS = ['/more', '/daily', '/teams', '/coaches', '/focus', '/videos', '/pitches', '/signs', '/savvy', '/program', '/tests', '/lifts', '/levels', '/arm-strength', '/schedule', '/attendance', '/groups', '/train', '/settings'];

export function App() {
  const route = useHashRoute();
  useTopOn(route);
  const [path, query = ''] = route.split('?');
  const athleteMatch = /^\/athlete\/(.+)$/.exec(path);
  const param = (k: string) => new URLSearchParams(query).get(k);
  const groupMatch = /^\/practice\/group\/(.+)$/.exec(path);
  const cardMatch = /^\/practice\/card\/(.+)$/.exec(path);
  let page;
  if (groupMatch) page = <Lanes key={groupMatch[1]} groupId={decodeURIComponent(groupMatch[1])} />;
  else if (cardMatch) page = <CardView key={cardMatch[1]} id={decodeURIComponent(cardMatch[1])} />;
  else if (path === '/practice/paper') page = <PaperEntry key={query} sessionId={param('session')} />;
  else if (path === '/practice/print') page = <PrintCards groupId={param('group')} />;
  else if (path === '/practice') page = <Chart key={query} pick={null} />;
  else if (path === '/program' || path.startsWith('/readiness')) page = <Program key={query} pick={param('p')} />;
  else if (path === '/chart') page = <Chart key={query} pick={param('p')} />;
  else if (path === '/depth') page = <DepthChart />;
  else if (path === '/gameday') page = <GamedayPage />;
  else if (path === '/roster/list') page = <AddList />;
  else if (path === '/schedule') page = <SchedulePage key={query} groups={param('groups')} />;
  else if (path === '/attendance') page = <AttendancePage team={param('t')} />;
  else if (path === '/groups') page = <GroupsPage side={param('side')} team={param('t')} />;
  else if (path === '/teams') page = <TeamsPage key={param('t')} pick={param('t')} show={param('show')} />;
  else if (path === '/more') page = <More />;
  else if (path === '/daily') page = <DailyPage />;
  else if (path === '/coaches') page = <CoachesPage />;
  else if (path === '/focus') page = <FocusPage />;
  else if (path === '/videos') page = <ExerciseVideos />;
  else if (path === '/pitches') page = <PitchesPage />;
  else if (path === '/signs') page = <SignsPage />;
  else if (path === '/savvy') page = <SavvyPage />;
  else if (path === '/tests') page = <TestDayPage key={query} pick={param('p')} />;
  else if (path === '/lifts') page = <LiftsPage />;
  else if (path === '/levels') page = <LevelsPage />;
  else if (path === '/arm-strength') page = <ArmStrengthPage key={query} pick={param('p')} />;
  else if (path.startsWith('/progress')) page = <Progress />;
  else if (athleteMatch && athleteMatch[1] !== 'new' && !athleteMatch[1].endsWith('/edit')) page = <PlayerPage key={athleteMatch[1]} id={decodeURIComponent(athleteMatch[1])} />;
  else if (athleteMatch) page = <AthleteForm key={athleteMatch[1] + query} id={decodeURIComponent(athleteMatch[1].replace(/\/edit$/, ''))} staff={param('staff') === '1'} field={param('side') === 'field'} />;
  else if (route.startsWith('/train')) page = <Trainer />;
  else if (route.startsWith('/settings')) page = <Settings />;
  else page = <Roster />;

  // A helper's phone: charting only, no roster tabs.
  if (path === '/helper') {
    return (
      <div className="app helper-app">
        <Brand slim />
        <UpdateBanner />
        <main><Helper query={query} /></main>
      </div>
    );
  }

  const active = athleteMatch ? '/roster' : path.startsWith('/practice') ? '/chart' : MORE_PATHS.some((p) => path.startsWith(p)) ? '/more' : TABS.find(([p]) => path.startsWith(p))?.[0] ?? '/roster';

  return (
    <div className="app">
      {/* Charting: a thinner bar that scrolls away, so the pitcher strip can stay on top. */}
      <Brand slim={!!groupMatch || path === '/chart'} />
      <UpdateBanner />
      <HelperSync />
      <PlayerSync />
      <main>{page}</main>
      <nav className="tabs" aria-label="Sections">
        {TABS.map(([path, label, icon]) => (
          <a key={path} href={`#${path}`} className={active === path ? 'on' : ''} aria-current={active === path ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

function UpdateBanner() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener('app-update-ready', on);
    return () => window.removeEventListener('app-update-ready', on);
  }, []);
  if (!ready) return null;
  return (
    <div className="update-banner no-print" role="status">
      <span>A new version is ready. Your data stays.</span>
      <button className="btn small primary" onClick={() => window.location.reload()}>Reload</button>
    </div>
  );
}

/** On every coach's phone: pulls helper cards and sends today's cards to the helpers every few seconds while the app is open. */
function HelperSync() {
  const [on, setOn] = useState(() => !!teamKey());
  useEffect(() => {
    const enable = () => setOn(!!teamKey());
    window.addEventListener('helper-sync-on', enable);
    return () => window.removeEventListener('helper-sync-on', enable);
  }, []);
  useEffect(() => {
    if (!on) return;
    let busy = false;
    const go = () => {
      if (busy || document.visibilityState === 'hidden' || !navigator.onLine) return;
      busy = true;
      void pushRoster(db).catch(() => undefined)
        .then(() => pullHelperCards(db)).catch(() => undefined)
        .then(() => pushLive(db)).catch(() => undefined)
        .finally(() => { busy = false; });
    };
    go();
    // Every 4 seconds, so a helper and a coach splitting one pitcher see each other's pitches quickly.
    const t = setInterval(go, 4000);
    document.addEventListener('visibilitychange', go);
    window.addEventListener('online', go);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); window.removeEventListener('online', go); };
  }, [on]);
  return null;
}
