// Service Worker: Offline-Cache für die PWA
const CACHE = 'greece-empire-v1';
const ASSETS = ['./', './index.html', './style.css', './config.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './vendor/three.module.js', './vendor/BufferGeometryUtils.js',
  './js/main.js', './js/game.js', './js/world.js', './js/geo.js', './js/util.js', './js/models.js', './js/vehicles.js', './js/weapons.js', './js/npc.js', './js/player.js', './js/ui.js', './js/input.js', './js/audio.js', './js/missions.js', './js/secrets.js', './js/data.js', './js/net.js', './js/protect.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS).catch(() => {}))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api') || u.pathname.startsWith('/ws')) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
