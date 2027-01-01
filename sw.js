// 離線快取。修改任何檔案後，請把 VERSION 加一，使用者下次開啟就會更新。
const VERSION = 'erfeng-v4';
const CORE = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/main.js', './js/data.js', './js/terrain.js', './js/structures.js', './js/people.js', './js/tour.js', './js/audio.js', './js/learn.js', './js/lake.js', './js/basin.js', './js/cycle.js',
  './vendor/three.module.min.js', './vendor/OrbitControls.js', './vendor/BufferGeometryUtils.js', './vendor/gsap.min.js', './vendor/tone.js',
  './data/geo.json', './data/near.bin', './data/far.bin', './data/near.jpg', './data/far.jpg', './data/gravel.png', './data/macro.json', './data/macro.bin', './data/macro.jpg',
  './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('erfeng-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit;
    try { return await fetch(r); } catch { return r.mode === 'navigate' ? c.match('./index.html') : Response.error(); }
  }));
});
