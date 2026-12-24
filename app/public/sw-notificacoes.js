// Ao tocar numa notificação do aparelho, abre (ou foca) o app na tela indicada.
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const rota = (evento.notification.data && evento.notification.data.rota) || '/notificacoes'
  const destino = new URL(rota.startsWith('/') ? rota : '/notificacoes', self.location.origin).href
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const j of janelas) {
      if (new URL(j.url).origin === self.location.origin) { await j.focus(); return j.navigate(destino) }
    }
    return self.clients.openWindow(destino)
  })())
})
