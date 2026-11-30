const V = 'bg-v5', FILES = ['./', 'index.html', 'band.js', 'pianoeng.js', 'drumnote.js', 'jsqr.js', 'drums.js', 'insts.js', 'insts_gtr.js', 'insts_gtr2.js', 'extra.js', 'grooves.js', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET') return; e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request))); });
