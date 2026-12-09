// Service worker dos avisos (api/_push.js): mostra o aviso que o servidor manda, mesmo com o site fechado.
//   Lead novo e "você é o próximo": abre o Distribuidor na fila.
//   Diretriz nova (tipo 'diretriz'): abre o sistema, que mostra a diretriz numa janela (comum.js).
self.addEventListener('push', function (e) {
  let d = {};
  try { d = e.data.json(); } catch (err) { d = { titulo: 'Revenda Mais', corpo: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Distribuidor de Leads', {
    body: d.corpo || '', tag: d.tag || undefined, icon: '/logo-revenda-mais.png', renotify: !!d.tag && d.tipo === 'diretriz',
    data: { url: d.url || '/distribuidor#/distribuir?aba=fila', tipo: d.tipo || 'lead' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  const dados = e.notification.data || {};
  const url = dados.url || '/distribuidor';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (abertas) {
    if (dados.tipo === 'diretriz') {
      // O sistema já aberto: traz para a frente e mostra a diretriz; senão, abre (ao abrir, a janela aparece sozinha)
      const topo = abertas.filter(function (c) { return c.frameType !== 'nested'; });
      if (topo.length) { topo[0].postMessage({ rm: 'diretriz' }); return topo[0].focus(); }
      return self.clients.openWindow(url);
    }
    for (const c of abertas) if (c.url.indexOf('/distribuidor') !== -1 || new URL(c.url).pathname === '/') return c.focus();
    return self.clients.openWindow(url);
  }));
});
