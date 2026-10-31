// Firebell push notifications. Registered at /sw.js in real mode only: in mock mode MSW's worker
// controls `/`, so the profile page never registers this file.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const tag = data.tag || data.incidentId;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Firebell', {
      body: data.body || '',
      icon: '/favicon.svg',
      // A later notification about the same incident replaces the earlier one, and still alerts.
      tag,
      renotify: Boolean(tag),
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only ever open this app: a push payload must not be able to send people elsewhere.
  const parsed = new URL(event.notification.data?.url || '/', self.location.origin);
  const target = parsed.origin === self.location.origin ? parsed.href : self.location.origin;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const exact = windows.find((w) => w.url === target);
      if (exact) return exact.focus();
      const sameApp = windows[0];
      if (sameApp) return sameApp.focus().then((w) => w.navigate(target));
      return self.clients.openWindow(target);
    }),
  );
});
