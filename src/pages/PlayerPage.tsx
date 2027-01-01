// One player's card: his name, then a tab for each part. Pitching is the full pitcher page; the other parts hold one thing and a cue.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, displayName } from '../db';
import { Photo, navigate } from '../components/common';
import { Holds } from '../components/Holds';
import { PartPanel, PartTabs } from '../components/PartPanel';
import { PlayerAppPanel } from '../components/PlayerApp';
import { boiseDate } from '../lib/bullpen';
import { gradeFromGradYear, GRADES } from '../lib/grade';
import { CoachTests } from '../components/CoachTests';
import { ensureCoach, giveLogin, playerAppOn } from '../lib/playerApp';
import { SignsForPlayer } from '../components/SignsCoach';
import { SavvyForPlayer } from '../components/SavvyCoach';
import { savePart, tabsFor, type CardTab } from '../lib/parts';
import { fieldLabel, isPitcher, playsField } from '../lib/positions';
import { PitcherPage } from './PitcherPage';

const HAND: Record<string, string> = { R: 'Right', L: 'Left', S: 'Both' };

export function PlayerPage({ id }: { id: string }) {
  const a = useLiveQuery(async () => (await db.athletes.get(id)) ?? null, [id]);
  const [pick, setPick] = useState<CardTab | null>(null);
  if (a === undefined) return <p className="hint">Loading.</p>;
  if (a === null) return <p className="empty">Player not found. <a href="#/roster">Back to roster</a></p>;
  const tabs = tabsFor(a);
  // Opened from the position player list, a two-way player starts on his hitting.
  const start = !a.staff && localStorage.getItem('roster-side') === 'field' ? tabs.find(([t]) => t !== 'pitch')![0] : tabs[0][0];
  const tab = tabs.some(([t]) => t === pick) ? pick! : start;
  const grade = gradeFromGradYear(a.gradYear);
  const gradeLabel = GRADES.find(([n]) => n === grade)?.[1];
  const hands = tab === 'pitch' ? (HAND[a.throws] ?? '') : [a.bats && `Bats ${HAND[a.bats].toLowerCase()}`, a.throws && `throws ${HAND[a.throws].toLowerCase()}`].filter(Boolean).join(', ');
  return (
    <div>
      <header className="page-head">
        <button className="btn ghost" onClick={() => navigate('/roster')}>Roster</button>
        <button className="btn" onClick={() => navigate(`/athlete/${encodeURIComponent(id)}/edit`)}>Edit</button>
      </header>
      <div className="row pitcher-head">
        <Photo athlete={a} size={64} />
        <div>
          <h1>{displayName(a)}</h1>
          <p className="hint">{[a.staff || !playsField(a) ? '' : [isPitcher(a) && 'P', fieldLabel(a)].filter(Boolean).join(', '), gradeLabel, a.level !== gradeLabel ? a.level : '', hands, a.jersey ? `#${a.jersey}` : ''].filter(Boolean).join(' \u00b7 ')}</p>
        </div>
      </div>
      {a.staff && <p className="tag">Coach profile: kept out of the roster, rankings and depth chart</p>}
      <PartTabs tabs={tabs} value={tab} onChange={setPick} />
      {tab === 'pitch' ? <PitcherPage id={id} /> : (
        <>
          <Holds athleteId={id} />
          <PartPanel key={tab} part={tab} value={a.parts?.[tab]} today={boiseDate()} onSave={(w) => savePart(db, id, tab, w)} />
          {tab === 'mind' && playerAppOn() && a.staff && <CoachTests getClient={ensureCoach} localId={id} onSetUp={() => giveLogin(a)} />}
          {tab === 'mind' && playerAppOn() && !a.staff && <SignsForPlayer getClient={ensureCoach} localId={id} />}
          {tab === 'mind' && playerAppOn() && !a.staff && <SavvyForPlayer getClient={ensureCoach} localId={id} />}
          {!isPitcher(a) && <PlayerAppPanel athlete={a} />}
        </>
      )}
    </div>
  );
}
