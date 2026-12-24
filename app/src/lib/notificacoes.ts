import type { BancoLocal } from '../offline/db'
import type { Notificacao } from './types'

const ms = (x: string | null | undefined) => (x ? Date.parse(x) || 0 : 0)

export function naoLidas(lista: Notificacao[]) {
  return lista.filter((n) => !n.lida_em).length
}

/** Ordena da mais recente para a mais antiga, com as não lidas primeiro. */
export function ordenarNotificacoes(lista: Notificacao[]) {
  return [...lista].sort((a, b) => Number(!!a.lida_em) - Number(!!b.lida_em) || ms(b.criado_em) - ms(a.criado_em))
}

/** Não lidas criadas depois do último aviso dado no aparelho (as mais recentes primeiro). */
export function novasParaAvisar(lista: Notificacao[], avisadoAte: string | null) {
  const limite = ms(avisadoAte)
  return lista.filter((n) => !n.lida_em && ms(n.criado_em) > limite).sort((a, b) => ms(b.criado_em) - ms(a.criado_em))
}

export function maisRecente(lista: Notificacao[]) {
  const m = lista.reduce((x, n) => Math.max(x, ms(n.criado_em)), 0)
  return m ? new Date(m).toISOString() : null
}

/** Rótulo do grupo por dia, em pt-BR, a partir da data local do aparelho. */
export function grupoDoDia(criadoEm: string, agora = new Date()) {
  const d = new Date(criadoEm)
  const dia = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`
  if (dia(d) === dia(agora)) return 'Hoje'
  const ontem = new Date(agora); ontem.setDate(agora.getDate() - 1)
  if (dia(d) === dia(ontem)) return 'Ontem'
  return d.toLocaleDateString('pt-BR')
}

export function avisosDisponiveis() {
  return typeof window !== 'undefined' && 'Notification' in window
}

async function mostrar(titulo: string, corpo: string, tag: string, rota: string) {
  const opcoes: NotificationOptions = { body: corpo, tag, icon: import.meta.env.BASE_URL + 'brand/icone-192.png', badge: import.meta.env.BASE_URL + 'brand/icone-192.png', data: { rota } }
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined
  if (reg) await reg.showNotification(titulo, opcoes)
  else new Notification(titulo, opcoes)
}

/**
 * Depois de baixar as notificações, mostra no aparelho as que chegaram desde o último aviso.
 * Na primeira vez só marca o ponto de partida, para não despejar avisos antigos.
 */
export async function avisarNovas(db: BancoLocal, empresaId: string) {
  const chave = `avisado-${empresaId}`
  const lista = await db.notificacoes.where('empresa_id').equals(empresaId).toArray()
  const anterior = await db.meta.get(chave)
  const recente = maisRecente(lista)
  if (recente && (!anterior || ms(recente) > ms(String(anterior.valor)))) await db.meta.put({ chave, valor: recente })
  if (!anterior) return
  if (!avisosDisponiveis() || Notification.permission !== 'granted') return
  const novas = novasParaAvisar(lista, String(anterior.valor))
  try {
    for (const n of novas.slice(0, 3)) await mostrar(n.titulo, n.texto ?? '', n.id, n.rota ?? '/notificacoes')
    if (novas.length > 3) await mostrar(`Mais ${novas.length - 3} notificações`, 'Abra o app para ver todas', 'resumo', '/notificacoes')
  } catch { /* o navegador pode recusar avisos em segundo plano */ }
}
