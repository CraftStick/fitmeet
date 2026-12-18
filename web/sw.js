// Service worker: оболочка приложения в кэше + Web Push.
const CACHE = 'fitmeet-shell-v30';
const SHELL = ['/', '/styles.css', '/js/app.js', '/js/api.js', '/js/phone.js', '/js/ui.js', '/js/i18n.js', '/js/state.js', '/js/geo.js', '/js/sports.js', '/js/cover.js', '/js/charts.js', '/js/screens/goal.js', '/js/slots.js', '/js/flow.js', '/js/screens/chat.js', '/js/screens/home.js', '/js/screens/match.js', '/js/screens/homeparts.js', '/js/screens/homework.js', '/js/screens/wallet.js', '/js/notif_texts.js', '/js/screens/athlete.js', '/js/screens/requests.js', '/js/screens/profile.js', '/js/screens/admin.js', '/manifest.webmanifest', '/icons/icon.svg', '/icons/court.svg', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Сеть в приоритете (чтобы обновления доходили сразу), кэш на случай офлайна. API не кэшируем.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match('/'))));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'FitMeet', { body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: d.data || d }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const rid = e.notification.data && e.notification.data.request_id;
  const target = rid ? `/#/request/${rid}` : '/#/notifications';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if ('focus' in c) { c.navigate(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
