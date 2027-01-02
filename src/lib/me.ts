// Which coach this phone is signed in as. Every coach has the same app on the same records; the pitching coach's
// login (the owner) keeps only what erases something for everyone: removing a coach or a login, deleting a player
// for good, and restoring an old copy over the team's records.
export interface CoachMe { user_id: string; name: string; is_owner: boolean }
const KEY = 'coach.me';

export function coachMe(): CoachMe | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}
export function setCoachMe(me: CoachMe): void { localStorage.setItem(KEY, JSON.stringify(me)); }
/** The pitching coach's own phone never needed a name on it, so a phone without one is his. */
export const isOwner = (): boolean => coachMe()?.is_owner ?? true;

/** The server no longer takes this coach's login. The sign-in screen listens for it. */
export const SIGNED_OUT = 'coach-signed-out';
