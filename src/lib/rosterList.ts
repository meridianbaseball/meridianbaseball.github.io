// Adding many position players at once from a pasted list, one player per line, in whatever order the list has them.
import type { LabDB } from '../db';
import { newId } from '../db';
import type { Athlete, Hand } from '../types';
import { findDuplicate, normalize } from './names';
import { gradYearFromGrade } from './grade';
import { NOT_SET, POSITIONS, playsField, togglePosition } from './positions';

export interface ListRow { line: string; firstName: string; lastName: string; jersey: string; grade: number | null; positions: string[]; bats: Hand; throws: Hand }

const GRADE: Record<string, number> = {
  fr: 9, freshman: 9, '9th': 9, so: 10, soph: 10, sophomore: 10, '10th': 10, jr: 11, junior: 11, '11th': 11, sr: 12, senior: 12, '12th': 12,
};
const spot = (w: string): string | null => ((POSITIONS as readonly string[]).includes(w.toUpperCase()) ? w.toUpperCase() : null);

export function readLine(line: string): ListRow | null {
  const row: ListRow = { line: line.trim(), firstName: '', lastName: '', jersey: '', grade: null, positions: [], bats: '', throws: '' };
  const name: string[][] = [];
  for (const cell of line.split(/[,;\t]/)) {
    const words: string[] = [];
    for (const w of cell.trim().split(/\s+/).filter(Boolean)) {
      const bare = w.replace(/^[(#]+|[).]+$/g, '');
      const spots = bare.split(/[/-]/).map(spot);
      const hands = /^([RLS])\/([RL])$/i.exec(bare);
      if (/^\d{1,2}$/.test(bare)) row.jersey ||= bare;
      else if (GRADE[bare.toLowerCase()]) row.grade ??= GRADE[bare.toLowerCase()];
      else if (hands) { row.bats = hands[1].toUpperCase() as Hand; row.throws = hands[2].toUpperCase() as Hand; }
      else if (spots.length && spots.every(Boolean)) row.positions.push(...(spots as string[]).filter((p) => !row.positions.includes(p)));
      else if (/\p{L}/u.test(w)) words.push(w);
    }
    if (words.length) name.push(words);
  }
  if (!name.length) return null;
  // "Stone, Avery" is last name first. Tabs come from spreadsheet columns, first name first.
  const flat = name.length > 1 && line.includes(',') && !line.includes('\t') && name[0].length === 1 && name[1].length === 1 ? [name[1][0], name[0][0]] : name.flat();
  row.firstName = flat[0];
  row.lastName = flat.slice(1).join(' ');
  return row;
}

export type Planned = ListRow & { status: 'new' | 'match' | 'twice' | 'name'; match?: Athlete };

/** What saving would do with each line. Someone already on the roster gets his positions added, never a second card. */
export function planList(text: string, athletes: Athlete[]): Planned[] {
  const seen = new Set<string>();
  return text.split('\n').map(readLine).filter((r): r is ListRow => !!r).map((r) => {
    if (!r.lastName) return { ...r, status: 'name' };
    const key = `${normalize(r.firstName)}|${normalize(r.lastName)}`;
    if (seen.has(key)) return { ...r, status: 'twice' };
    seen.add(key);
    const d = findDuplicate({ firstName: r.firstName, lastName: r.lastName, birthDate: '' }, athletes.filter((a) => !a.staff));
    return d.kind === 'none' ? { ...r, status: 'new' } : { ...r, status: 'match', match: d.athlete };
  });
}

export async function saveList(db: LabDB, rows: Planned[]): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', db.athletes, async () => {
    for (const r of rows) {
      if (r.status === 'new') {
        await db.athletes.add({
          id: newId(), firstName: r.firstName, lastName: r.lastName, preferredName: '', pronunciation: '', birthDate: '', gradYear: r.grade ? gradYearFromGrade(r.grade) : null,
          level: '', jersey: r.jersey, throws: r.throws, bats: r.bats, positions: r.positions.length ? r.positions : [NOT_SET], photo: null, pronunciationAudio: null,
          faceCue: '', mnemonic: '', fictional: false, archived: false, createdAt: now, updatedAt: now,
        });
      } else if (r.status === 'match') {
        const a = await db.athletes.get(r.match!.id);
        if (!a) continue;
        // Nothing on file means pitcher, so write that down before adding a spot.
        let positions = a.positions?.length ? a.positions : ['P'];
        for (const p of r.positions) if (!positions.includes(p)) positions = togglePosition(positions, p);
        if (!r.positions.length && !playsField({ positions })) positions = [...positions, NOT_SET];
        await db.athletes.update(a.id, { positions, archived: false, jersey: a.jersey || r.jersey, gradYear: a.gradYear ?? (r.grade ? gradYearFromGrade(r.grade) : null), throws: a.throws || r.throws, bats: a.bats || r.bats, updatedAt: now });
      }
    }
  });
}
