// Makes the small still picture of every move from its animation: src/plan/anim/stills/<id>.webp. Run after changing moves3d.ts:
//   npx vite --port 5199 &   then   node scripts/move-stills.mjs [id ...]     (needs Playwright and Chromium)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://localhost:5199';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`${base}/plan.html`);
const out = await page.evaluate(async ({ base, only }) => {
  const P = await import(`${base}/src/plan/anim/player.ts`); const { MOVES } = await import(`${base}/src/plan/anim/moves3d.ts`);
  const r = {};
  for (const id of only.length ? only : Object.keys(MOVES)) { const c = document.createElement('canvas'); const p = P.makePlayer(id, c); p.draw(MOVES[id].still, 0, 200, 200, true); r[id] = c.toDataURL('image/webp', 0.8).split(',')[1]; p.free(); }
  return r;
}, { base, only: process.argv.slice(2) });
mkdirSync('src/plan/anim/stills', { recursive: true });
for (const [id, b] of Object.entries(out)) writeFileSync(`src/plan/anim/stills/${id}.webp`, Buffer.from(b, 'base64'));
console.log(Object.keys(out).length, 'pictures');
await browser.close();
