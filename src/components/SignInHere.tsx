import { useState } from 'react';
import { playerAppOn } from '../lib/playerApp';

/** The coach sign-in page, coming back to the screen he was on. */
export const signInLink = (back: string) => `./staff.html#${back}`;

/** A browser with no coach login shows nothing of the team's, or an old copy, so it says so and sends him to sign in. */
export function SignInHere({ back, players = 0 }: { back: string; players?: number }) {
  const [on] = useState(playerAppOn);
  if (on) return null;
  return (
    <section className="panel stack" aria-label="Sign in">
      <p><strong>You&rsquo;re not signed in here.</strong> {players ? 'This roster is only what was saved in this browser, so it may be old.' : 'Sign in to see your roster, schedule and attendance.'}</p>
      <a className="btn primary big" href={signInLink(back)}>Sign in</a>
      <p className="hint">Your login is on your phone under More, Settings, Your coach login.</p>
    </section>
  );
}
