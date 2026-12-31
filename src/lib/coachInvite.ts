// A coach's sign-in link. The login rides after the #, which browsers never send to a server, and the page removes it on arrival.
export function coachInvite(username: string, password: string, base = window.location.href): string {
  const url = new URL('./staff.html', base.split('#')[0]).href;
  return `Meridian Baseball for coaches. Tap to open the schedule:\n${url}#join=${encodeURIComponent(username)}.${encodeURIComponent(password)}\nIf it asks: username ${username}, password ${password}`;
}
export function readInvite(hash: string): { username: string; password: string } | null {
  const m = /^#join=([^.]+)\.(.+)$/.exec(hash);
  return m ? { username: decodeURIComponent(m[1]), password: decodeURIComponent(m[2]) } : null;
}
