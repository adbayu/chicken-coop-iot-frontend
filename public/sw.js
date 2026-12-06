/* Service worker Smart Poultry: hanya untuk notifikasi sistem. Tidak menyimpan cache halaman. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Klik notifikasi: buka (atau fokuskan) aplikasi di halaman Notifikasi.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/app/notifications';
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = tabs.find((c) => new URL(c.url).pathname.startsWith('/app'));
    if (app) {
      app.postMessage({ type: 'open-notifications' });
      return app.focus();
    }
    return self.clients.openWindow(url);
  })());
});
