import { navigate } from '../components/common';

// Everything that is not used every day, one tap away from the bottom bar.
const ITEMS: Array<[string, string, string]> = [
  ['/daily', 'Daily work', 'Who is doing his arm care and how often, and how arms feel after'],
  ['/teams', 'Varsity, JV and freshman', 'Each team\u2019s games, practices and players'],
  ['/schedule', 'Schedule', 'Games, team practice, pitchers and groups, all in one place for coaches and players'],
  ['/attendance', 'Attendance', 'Take roll in a few taps, and see who keeps coming'],
  ['/groups', 'Groups', 'Hitting groups and pitching groups: how many, and who is in each'],
  ['/coaches', 'Coaches', 'Add a coach or send a sign-in link'],
  ['/focus', 'The plan', 'The regular plan, and what a 3, 4 or 5 does. Change it here, or give a pitcher his own'],
  ['/program', 'Throwing program', 'What each pitcher throws this week, and where a late starter begins'],
  ['/videos', 'Exercise videos', 'Add, rename or delete an exercise, or switch its video; every player sees it'],
  ['/pitches', 'Pitches', 'Every grip with a video, and cutting the ball in half; every pitcher sees it'],
  ['/signs', 'Signs', 'Add each sign with a video, pictures or words and a memory aid; players study and get tested'],
  ['/savvy', 'Baseball Savvy', 'The knowledge test: who has passed, who is practicing, and the questions'],
  ['/slow-mo', 'Slow-mo check', 'See if a slow-mo clip from your iPhone comes through at full speed'],
  ['/tests', 'Test day', 'Jumps, med ball, chin-ups, height and weight every 6 to 8 weeks, with how to measure'],
  ['/lifts', 'Lifts', 'Squat, hex bar and bench: where each pitcher is and his goal'],
  ['/levels', 'Where they stand', 'Each pitcher\u2019s numbers beside high school, college and pro'],
  ['/arm-strength', 'Arm strength', 'Two rotations, grip and two-finger grip every 2 to 4 weeks, each pitcher against himself'],
  ['/train', 'Names', 'Learn faces and names'],
  ['/settings', 'Settings', 'Saving to the server and your coach login'],
];

export function More() {
  return (
    <div>
      <header className="page-head"><h1>More</h1></header>
      <div className="more-list">
        {ITEMS.map(([path, label, hint]) => (
          <button key={path} className="more-item" onClick={() => navigate(path)}>
            <strong>{label}</strong>
            <span className="hint">{hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
