// Service worker do Distribuidor: mostra o aviso que o servidor manda, mesmo com o site fechado.
self.addEventListener('push', function (e) {
  let d = {};
  try { d = e.data.json(); } catch (err) { d = { titulo: 'Distribuidor de Leads', corpo: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Distribuidor de Leads', {
    body: d.corpo || '', tag: d.tag || undefined, icon: '/logo-revenda-mais.png', data: { url: '/distribuidor#/distribuir?aba=fila' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/distribuidor';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (abertas) {
    for (const c of abertas) if (c.url.indexOf('/distribuidor') !== -1 || new URL(c.url).pathname === '/') return c.focus();
    return self.clients.openWindow(url);
  }));
});
