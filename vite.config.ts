import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');

// Writes the offline service worker with the exact list of built files, so the whole app is stored
// on the phone the first time it loads online and opens with no signal at the field afterward.
function serviceWorker(): Plugin {
  return {
    name: 'pitching-lab-sw',
    apply: 'build',
    // After everything is written, from what is really there. Vite drops some files late, and one name on this list
    // that is missing from the site stops every phone from ever getting a new version.
    writeBundle({ dir }) {
      const out = dir!;
      const files = ['./', ...readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.')).map((f) => `./${join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/')}`)];
      const source = `// Generated at build time. Version ${BUILD}.
const CACHE = ${JSON.stringify('pitching-lab-' + BUILD)};
const FILES = ${JSON.stringify([...new Set(files)])};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      // The player plan page is its own document; every other navigation opens the coach app.
      const path = new URL(req.url).pathname;
      const own = path.endsWith('/plan.html') ? await cache.match('./plan.html', { ignoreVary: true }) : path.endsWith('/staff.html') ? await cache.match('./staff.html', { ignoreVary: true }) : null;
      if (own) return own;
      const page = await cache.match('./index.html', { ignoreVary: true });
      if (page) return page;
    }
    const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    return fetch(req);
  })());
});
`;
      writeFileSync(join(out, 'sw.js'), source);
    },
  };
}

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [react(), serviceWorker()],
  // Two pages: the coach app (index.html) and the no-login player arm plan (plan.html).
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), plan: resolve(import.meta.dirname, 'plan.html'), staff: resolve(import.meta.dirname, 'staff.html') } } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 30000,
  },
});
