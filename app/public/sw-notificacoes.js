// Ao tocar numa notificação do aparelho, abre (ou foca) o app na tela indicada.
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const rota = (evento.notification.data && evento.notification.data.rota) || '/notificacoes'
  // a rota é relativa à pasta do app (escopo do service worker), que pode ser uma subpasta
  const destino = new URL((rota.startsWith('/') ? rota : '/notificacoes').slice(1), self.registration.scope).href
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const j of janelas) {
      if (j.url.startsWith(self.registration.scope)) { await j.focus(); return j.navigate(destino) }
    }
    return self.clients.openWindow(destino)
  })())
})
