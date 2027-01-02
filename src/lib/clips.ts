// Slow-mo of his last three pitches, one from each angle. A new clip waits in its own store on this phone, outside the backup, until
// clipCloud.ts has sent it. Each one points at its charted pitch, so the speed is always the one on the card.
import Dexie, { type Table } from 'dexie';
import type { Hand, PitchRecord } from '../types';
import type { ClipInfo } from './clipInfo';

export type AngleId = 'side' | 'behind' | 'front';
export interface Angle { id: AngleId; name: string; stand: string; hold: string; see: string }

/** In the order they are filmed: the two views studies of teenage pitchers use first, so a short day still gets them. */
export function angles(throws: Hand): Angle[] {
  const side = throws === 'R' ? 'Third-base side' : throws === 'L' ? 'First-base side' : 'The side his chest faces';
  return [
    { id: 'side', name: 'From the side', stand: `${side}, level with the mound, about 20 feet away.`, hold: 'Phone sideways, chest high.', see: 'Leave room in front for his stride.' },
    { id: 'front', name: 'From the front', stand: 'Behind the catcher, with the backstop or a screen in front of you.', hold: 'Phone upright, chest high.', see: 'Zoom in until he fills the picture.' },
    { id: 'behind', name: 'From behind', stand: 'About 15 feet behind the mound, in line with the plate.', hold: 'Phone upright, chest high.', see: 'Keep the plate in the picture too.' },
  ];
}
export const SHOTS = 3;

export interface Clip {
  id: string; // `${sessionId}:${angle}`, so an angle is filmed once per bullpen
  athleteId: string;
  sessionId: string;
  date: string;
  seq: number;
  angle: AngleId;
  fps: number;
  seconds: number;
  at: string;
  /** Its number on the server, picked here so a second try never makes a second clip. */
  rid: string;
  /** Why it hasn't gone up: he has no login, no parent's OK for video, or another coach already added that angle. */
  wait?: 'login' | 'ok' | 'taken';
}

class ClipDB extends Dexie {
  clips!: Table<Clip, string>;
  files!: Table<{ id: string; blob: Blob }, string>;
  constructor() {
    super('meridian-clips');
    this.version(1).stores({ clips: 'id, athleteId, sessionId', files: 'id' });
  }
}
export const clipDb = new ClipDB();

/**
 * Which of the three shots the next pitch is, 0 to 2, or null. Without a start it is the last three the card has room for;
 * a coach ending early sets the start himself.
 */
export function shotFor(nextSeq: number, left: number, start: number | null): number | null {
  const i = start === null ? SHOTS - left : nextSeq - start;
  return left > 0 && i >= 0 && i < SHOTS ? i : null;
}

/** The charted pitches the three shots belong to, in order. */
export function shotPitches(rows: PitchRecord[], left: number, start: number | null): PitchRecord[] {
  const sorted = [...rows].sort((a, b) => a.seq - b.seq);
  if (start !== null) return sorted.filter((r) => r.seq >= start && r.seq < start + SHOTS);
  if (left >= SHOTS) return [];
  // Still throwing: only the ones already thrown of the last three. Finished: the last three he threw.
  return sorted.slice(-(SHOTS - left));
}

export async function saveClip(p: PitchRecord, angle: AngleId, info: ClipInfo, blob: Blob): Promise<void> {
  const id = `${p.sessionId}:${angle}`;
  await clipDb.transaction('rw', clipDb.clips, clipDb.files, async () => {
    await clipDb.clips.put({ id, athleteId: p.athleteId, sessionId: p.sessionId, date: p.date, seq: p.seq, angle, fps: info.fps, seconds: info.seconds, at: new Date().toISOString(), rid: crypto.randomUUID() });
    await clipDb.files.put({ id, blob });
  });
}

export async function deleteClip(id: string): Promise<void> {
  await clipDb.transaction('rw', clipDb.clips, clipDb.files, async () => { await clipDb.clips.delete(id); await clipDb.files.delete(id); });
}

export async function deleteClipsOf(athleteId: string): Promise<void> {
  const ids = await clipDb.clips.where('athleteId').equals(athleteId).primaryKeys();
  for (const id of ids) await deleteClip(id);
}
