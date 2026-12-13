/* לוח ניהול – שירות התראות (Push). בלי מטמון, כדי לא להפריע לעדכוני האתר. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'לוח ניהול', {
    body: d.body || '', icon: './icon-192.png', badge: './icon-192.png', dir: 'rtl', lang: 'he', data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return (url.includes('#') && 'navigate' in c) ? c.focus().then(w => (w || c).navigate(url)).catch(() => c.focus()) : c.focus();   // קישור עם # (למשל האקסל החודשי) – מעבירים את החלון הפתוח לקישור
    return self.clients.openWindow(url);
  }));
});
