# Meridian Baseball

Roster, photos (camera, library or a frame from a video), name pronunciation, a name-and-face trainer
with spaced review and mix-up tracking, an optional backup file. Questionnaires imported earlier still show on his edit page.

- The phone keeps a working copy (IndexedDB) and saves it to the server once a coach signs in. No face analysis.
- Developer commands (in app/): npm install, npm test (26 tests), npm run build (output in dist/).

## Decisions
- Every coach has the same app. The pitching coach opens the main address; other coaches open staff.html, which asks for their login and then shows the same screens on the same records (src/components/CoachGate.tsx, src/lib/cloud.ts). Only the pitching coach can remove a coach or a login, delete a player for good, or restore an old copy (src/lib/me.ts).
- Mobile web app installable to the Home Screen; works offline through a service worker.
- Spaced review uses the open-source FSRS scheduler (ts-fsrs), target 92% recall.
- Starting-stage proposals are fixed rules in src/lib/intake.ts. Pain or a restriction always means hold.
- Health answers are stored in a separate table.
- iPhone may clear website data that goes unused; add to Home Screen and save backups.

## Publishing
Every push to main runs the tests, builds the app and publishes it to GitHub Pages (.github/workflows/pages.yml).

## Practice: 20-pitch bullpen (database version 2)
- Chart tab: the practice-wide pitch limit and effort (under + Pitcher), missing arm-feel reminders, the helper link and paper cards. Holds and follow-ups sit on the Roster and his page; past cards open from his Bullpen history.
- One tap on T, Z, O or ? saves a pitch on the device immediately. Undo, edit by number, finish at any count, Stop & report.
- Live entry is off unless: no open hold, no questionnaire hold, nothing in today's check-in that stops throwing, an approved ceiling, and a complete check-in (or coach review of open items). Rules in src/lib/bullpen.ts, checked again inside the database write.
- Paper: three cut-apart cards per US Letter page (codes only), paper entry with merge preview by pitch number.
- Database version 2 only adds tables. Backups are version 2; version 1 backups still restore.
- The service worker is generated at build time with the full file list (vite.config.ts), so the app opens offline after one online visit.
