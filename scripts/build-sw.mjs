import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const assets = ['/index.html', '/dashboard/index.html', ...(await readdir('dist/assets')).sort().map(file => '/assets/' + file)]
const hash = createHash('sha256')
for (const asset of assets) hash.update(await readFile('dist' + asset))
const version = hash.digest('hex').slice(0, 16)

await writeFile('dist/sw.js', `
const cacheName = 'crowdlab-shell-${version}';
const assets = ${JSON.stringify(assets)};

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('crowdlab-shell-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;

  if (event.request.mode === 'navigate') {
    const shell = url.pathname === '/dashboard' || url.pathname.startsWith('/dashboard/')
      ? '/dashboard/index.html'
      : '/index.html';
    event.respondWith(fetch(event.request).catch(() =>
      caches.open(cacheName).then(cache => cache.match(shell))));
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache =>
      cache.match(url.pathname).then(hit => hit || fetch(event.request))));
  }
});
`)
