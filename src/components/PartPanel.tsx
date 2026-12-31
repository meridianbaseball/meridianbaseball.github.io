// Hitting, fielding and mental on a player's card: one thing and a cue in each, for coaches to set and the player to see.
import type { PartId, Parts, Working } from '../types';
import { PARTS, type CardTab } from '../lib/parts';
import { WorkingLines, WorkingOn } from './WorkingOn';

const HINT: Record<PartId, string> = {
  hit: 'He sees this in his app once he has a login. Leave injuries out of it.',
  field: 'He sees this in his app once he has a login. Leave injuries out of it.',
  mind: 'Situations and game sense. He sees this in his app once he has a login. Keep team signs and anything personal out of it.',
};

export function PartTabs({ tabs, value, onChange }: { tabs: Array<[CardTab, string]>; value: CardTab; onChange: (t: CardTab) => void }) {
  return (
    <div className="part-tabs" role="tablist" aria-label="Parts of his card">
      {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={id === value} className={id === value ? 'on' : ''} onClick={() => onChange(id)}>{label}</button>)}
    </div>
  );
}

export function PartPanel({ part, value, today, onSave }: { part: PartId; value: Working | null | undefined; today: string; onSave: (w: Working) => Promise<void> }) {
  return <WorkingOn value={value} today={today} onSave={onSave} history plain={{ hint: HINT[part] }} />;
}

/** In his own app: only the parts a coach has filled in. */
export function MyParts({ parts, empty, skip }: { parts: Parts | null | undefined; empty?: boolean; skip?: PartId | false }) {
  const set = PARTS.filter((p) => p.id !== skip && parts?.[p.id]?.what);
  if (!set.length) return empty ? <p className="empty hint">What your coaches want you to work on shows up here.</p> : null;
  return <>{set.map((p) => <section key={p.id} className="panel working" aria-label={p.label}><WorkingLines title={p.label} what={parts![p.id]!.what} cue={parts![p.id]!.cue} /></section>)}</>;
}
