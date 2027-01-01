import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, displayName } from '../db';
import { Photo, navigate } from '../components/common';
import { DEPTH_TEAMS, type DepthTeam } from '../lib/depth';
import { gradeFromGradYear, gradeLabel } from '../lib/grade';
import { fieldLabel, isPitcher, playsField } from '../lib/positions';
import { fromDepth, rosterOf, setTeam, teamPlayers } from '../lib/teams';
import type { Athlete } from '../types';
import { CoachSchedule } from './Schedule';

const go = (t: DepthTeam, show: string) => navigate(`/teams?t=${t}${show === 'players' ? '&show=players' : ''}`);

/** One page for each team: its games and practices, and who is on it. */
export function TeamsPage({ pick, show }: { pick: string | null; show: string | null }) {
  const team = DEPTH_TEAMS.find((t) => t === pick) ?? 'Varsity';
  const side = show === 'players' ? 'players' : 'schedule';
  const athletes = useLiveQuery(() => db.athletes.toArray(), []);
  if (!athletes) return null;
  return (
    <div>
      <header className="page-head"><h1>{team}</h1></header>
      <div className="depth-levels" role="group" aria-label="Teams">
        {DEPTH_TEAMS.map((t) => {
          const n = teamPlayers(athletes, t).length;
          return <button key={t} className={`depth-level ${t === team ? 'on' : ''}`} aria-pressed={t === team} onClick={() => go(t, side)}><strong>{t}</strong><span>{n} {n === 1 ? 'player' : 'players'}</span></button>;
        })}
      </div>
      <div className="seg team-seg" role="group" aria-label={team}>
        {([['schedule', 'Schedule'], ['players', 'Players']] as const).map(([v, label]) => <button key={v} className={`seg-b ${side === v ? 'on' : ''}`} aria-pressed={side === v} onClick={() => go(team, v)}>{label}</button>)}
      </div>
      {side === 'schedule' ? <CoachSchedule team={team} /> : <TeamPlayers team={team} athletes={athletes} />}
    </div>
  );
}

const about = (a: Athlete) => [a.jersey && `#${a.jersey}`, gradeLabel(a.gradYear), isPitcher(a) && 'P', playsField(a) && fieldLabel(a)].filter(Boolean).join(' \u00b7 ');

function TeamPlayers({ team, athletes }: { team: DepthTeam; athletes: Athlete[] }) {
  const chart = useLiveQuery(() => db.depth.get('main'), []);
  const [picking, setPicking] = useState(false);
  const mine = teamPlayers(athletes, team);
  const waiting = fromDepth(athletes, chart, team);
  if (picking) return <PickPlayers team={team} athletes={athletes} onDone={() => setPicking(false)} />;
  return (
    <>
      <button className={`btn big ${mine.length ? '' : 'primary'}`} onClick={() => setPicking(true)}>{mine.length ? 'Change who is on it' : 'Pick players'}</button>
      {waiting.length > 0 && (
        <section className="panel">
          <p>The depth chart has {waiting.length === 1 ? `${displayName(waiting[0])}` : `${waiting.length} pitchers`} on {team}, with no team picked yet.</p>
          {waiting.length > 1 && <p className="hint">{waiting.map(displayName).join(', ')}</p>}
          <button className="btn" onClick={() => void setTeam(db, waiting.map((a) => a.id), team)}>Put {waiting.length === 1 ? 'him' : 'them'} on {team}</button>
        </section>
      )}
      {!mine.length && <p className="hint">Nobody is on {team} yet.</p>}
      {([['Pitchers', mine.filter(isPitcher)], ['Position players', mine.filter((a) => !isPitcher(a))]] as const).map(([label, list]) => list.length > 0 && (
        <section key={label} className="panel" aria-label={label}>
          <h2>{label}, {list.length}</h2>
          {list.map((a) => (
            <button key={a.id} className="depth-who row-pick" onClick={() => navigate(`/athlete/${encodeURIComponent(a.id)}`)}>
              <Photo athlete={a} size={44} />
              <span className="depth-text"><strong>{displayName(a)}</strong><span className="hint">{about(a)}</span></span>
            </button>
          ))}
        </section>
      ))}
    </>
  );
}

/** Tap to put a player on this team or take him off. Each tap saves. */
function PickPlayers({ team, athletes, onDone }: { team: DepthTeam; athletes: Athlete[]; onDone: () => void }) {
  const all = rosterOf(athletes);
  const grades = [...new Set(all.map((a) => gradeFromGradYear(a.gradYear)))].sort((x, y) => (y ?? 0) - (x ?? 0));
  return (
    <section className="panel" aria-label={`Who is on ${team}`}>
      <h2>Who is on {team}?</h2>
      <p className="hint">{all.length ? 'Tap a name to put him on or take him off. A player on another team moves here.' : 'Add players on the Roster tab first.'}</p>
      {grades.map((g) => {
        const list = all.filter((a) => gradeFromGradYear(a.gradYear) === g);
        return (
          <div key={String(g)}>
            <p className="label">{gradeLabel(list[0].gradYear) || 'Grade not set'}</p>
            <div className="chips names">
              {list.map((a) => {
                const on = a.level === team;
                return <button key={a.id} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => void setTeam(db, [a.id], on ? '' : team)}>{displayName(a)}{!on && a.level && <>{' '}<small>{a.level}</small></>}</button>;
              })}
            </div>
          </div>
        );
      })}
      <button className="btn primary big" onClick={onDone}>Done</button>
    </section>
  );
}
