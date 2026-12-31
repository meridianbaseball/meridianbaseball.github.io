import { navigate } from '../components/common';

// Everything that is not used every day, one tap away from the bottom bar.
const ITEMS: Array<[string, string, string]> = [
  ['/schedule', 'Schedule', 'Every coach plans it together: what is allowed, practices, games and days out'],
  ['/coaches', 'Coaches', 'Add a coach, send a sign-in link, rename or remove'],
  ['/practice', 'Practice', 'Arm check-ins, holds, this practice\'s pitch limit and effort, paper and helper cards'],
  ['/practice/messages', 'Player messages', 'Drafts to send through GameChanger'],
  ['/focus', 'The plan', 'The regular plan, and what a 3, 4 or 5 does. Change it here, or give a pitcher his own'],
  ['/program', 'Throwing program', 'What each pitcher throws this week, and where a late starter begins'],
  ['/videos', 'Exercise videos', 'Pick a YouTube video for each exercise; players see it in their app'],
  ['/slow-mo', 'Slow-mo check', 'See if a slow-mo clip from your iPhone comes through at full speed'],
  ['/tests', 'Test day', 'Broad jump, med ball speed, height and weight every 6 to 8 weeks, with how to measure'],
  ['/lifts', 'Lifts', 'Squat, hex bar and bench: where each pitcher is and his goal'],
  ['/arm-strength', 'Arm strength', 'Two rotations, a raise and grip every 2 to 4 weeks, each pitcher against himself'],
  ['/train', 'Names', 'Learn faces and names'],
  ['/intake', 'Throwing history', 'Import the questionnaire'],
  ['/settings', 'Settings', 'Backup, helper sync, fictional roster'],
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
